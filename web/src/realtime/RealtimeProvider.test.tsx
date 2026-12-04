import { describe, it, expect, vi, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '../auth/AuthProvider';
import { RealtimeProvider, useRealtime, useRealtimeEvent, useRealtimeRoom, useRealtimeTyping } from './RealtimeProvider';
import type { RealtimeClient } from './RealtimeClient';
import type { RealtimeEventEnvelope, RealtimeState, TypingTarget } from './events';
import { jsonResponse } from '../test/utils';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

/** A stand-in for RealtimeClient that lets a test drive its emitter. */
interface FakeClient {
  state: RealtimeState;
  connected: boolean;
  destroyed: boolean;
  joined: string[];
  left: string[];
  typed: unknown[];
  on(type: string, handler: (arg: unknown) => void): () => void;
  connect(): void;
  destroy(): void;
  join(room: string): void;
  leave(room: string): void;
  sendTyping(target: TypingTarget): boolean;
  emitEvent(env: RealtimeEventEnvelope): void;
  emitState(s: RealtimeState): void;
}

function makeFakeClient(): FakeClient {
  const listeners: Record<string, Set<(arg: unknown) => void>> = {};
  return {
    state: 'idle',
    connected: false,
    destroyed: false,
    joined: [],
    left: [],
    typed: [],
    on(type, handler) {
      (listeners[type] ??= new Set()).add(handler);
      return () => listeners[type]?.delete(handler);
    },
    connect() {
      this.connected = true;
    },
    destroy() {
      this.destroyed = true;
    },
    join(room) {
      this.joined.push(room);
    },
    leave(room) {
      this.left.push(room);
    },
    sendTyping(target) {
      if (this.state !== 'open') return false;
      this.typed.push(target);
      return true;
    },
    emitEvent(env) {
      listeners['event']?.forEach((h) => h(env));
    },
    emitState(s) {
      this.state = s;
      listeners['state']?.forEach((h) => h(s));
    },
  };
}

/** Cast a fake to the client prop's type without dragging in private members. */
const asClient = (f: FakeClient): RealtimeClient => f as unknown as RealtimeClient;

function Probe(): React.JSX.Element {
  const { state } = useRealtime();
  const [dm, setDm] = useState<string>('');
  useRealtimeEvent('dm', (env: RealtimeEventEnvelope) => setDm(String(env.event.text ?? '')));
  return (
    <div>
      <span data-testid="state">{state}</span>
      <span data-testid="dm">{dm}</span>
    </div>
  );
}

function signIn(): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/me'))
        return jsonResponse(200, {
          user: { id: 'u1', username: 'ada', displayName: 'Ada', email: 'a@b.com', emailVerified: true },
        });
      return jsonResponse(200, {});
    }),
  );
}

describe('RealtimeProvider', () => {
  it('connects when signed in and delivers events to subscribers', async () => {
    signIn();
    const fake = makeFakeClient();
    render(
      <AuthProvider>
        <RealtimeProvider client={asClient(fake)}>
          <Probe />
        </RealtimeProvider>
      </AuthProvider>,
    );

    // Once the session restores, the provider connects the socket.
    await waitFor(() => expect(fake.connected).toBe(true));

    fake.emitState('open');
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('open'));

    fake.emitEvent({ room: 'dm:u1:u2', event: { type: 'dm', text: 'hello there' } });
    await waitFor(() => expect(screen.getByTestId('dm')).toHaveTextContent('hello there'));
  });

  it('tells a tab opened later how the connection is, rather than leaving it idle until the state next changes', async () => {
    signIn();
    const fake = makeFakeClient();
    render(
      <AuthProvider>
        <RealtimeProvider client={asClient(fake)}>
          <Probe />
        </RealtimeProvider>
      </AuthProvider>,
    );
    await waitFor(() => expect(fake.connected).toBe(true));
    fake.emitState('open');
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('open'));

    // Another tab of the app says hello on the shared channel and hears the leader's state back.
    const tab = new BroadcastChannel('hevalo-realtime');
    const heard: unknown[] = [];
    tab.onmessage = (m: MessageEvent) => heard.push(m.data);
    tab.postMessage({ k: 'hello' });
    await waitFor(() => expect(heard).toContainEqual({ k: 'state', s: 'open' }));
    tab.close();
  });

  it('sends a typing ping through the socket while it is open, and says so', async () => {
    signIn();
    const fake = makeFakeClient();
    const answers: boolean[] = [];
    function TypingProbe(): React.JSX.Element {
      const sendTyping = useRealtimeTyping();
      return <button onClick={() => answers.push(sendTyping({ to: 'u2' }))}>type</button>;
    }
    render(
      <AuthProvider>
        <RealtimeProvider client={asClient(fake)}>
          <TypingProbe />
        </RealtimeProvider>
      </AuthProvider>,
    );
    await waitFor(() => expect(fake.connected).toBe(true));
    (await screen.findByText('type')).click();
    fake.emitState('open');
    (await screen.findByText('type')).click();
    expect(answers).toEqual([false, true]);
    expect(fake.typed).toEqual([{ to: 'u2' }]);
  });

  it('passes another tab’s typing ping to its socket, carrying the id alone', async () => {
    signIn();
    const fake = makeFakeClient();
    render(
      <AuthProvider>
        <RealtimeProvider client={asClient(fake)}>
          <Probe />
        </RealtimeProvider>
      </AuthProvider>,
    );
    await waitFor(() => expect(fake.connected).toBe(true));
    fake.emitState('open');
    const tab = new BroadcastChannel('hevalo-realtime');
    tab.postMessage({ k: 'typing', target: { group: 'g1', type: 'join', room: 'group:other' } });
    tab.postMessage({ k: 'typing', target: { nobody: true } });
    await waitFor(() => expect(fake.typed).toEqual([{ group: 'g1' }]));
    tab.close();
  });

  it('does not connect while signed out', () => {
    // With no tokens AuthProvider settles signed out, so the provider stays idle.
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
    const fake = makeFakeClient();
    render(
      <AuthProvider>
        <RealtimeProvider client={asClient(fake)}>
          <Probe />
        </RealtimeProvider>
      </AuthProvider>,
    );
    expect(fake.connected).toBe(false);
    expect(screen.getByTestId('state')).toHaveTextContent('idle');
  });

  it('joins a room while a subscriber is mounted and leaves it on unmount', async () => {
    signIn();
    const fake = makeFakeClient();

    function RoomProbe({ room }: { room: string | null }): React.JSX.Element {
      useRealtimeRoom(room);
      return <span data-testid="room">{room ?? 'none'}</span>;
    }
    function Harness(): React.JSX.Element {
      const [room, setRoom] = useState<string | null>('group:g1');
      return (
        <>
          <button onClick={() => setRoom(null)}>close</button>
          <RoomProbe room={room} />
        </>
      );
    }

    render(
      <AuthProvider>
        <RealtimeProvider client={asClient(fake)}>
          <Harness />
        </RealtimeProvider>
      </AuthProvider>,
    );

    // The leader connects, then the mounted subscriber's room is joined.
    await waitFor(() => expect(fake.connected).toBe(true));
    await waitFor(() => expect(fake.joined).toContain('group:g1'));

    // Unmounting the subscriber makes the leader leave the room.
    (await screen.findByText('close')).click();
    await waitFor(() => expect(fake.left).toContain('group:g1'));
  });
});
