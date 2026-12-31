import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { onLessonSound, resetLessonSounds, setMessageSounds } from '../lib/sounds';
import { RealtimeProvider } from '../realtime/RealtimeProvider';
import type { RealtimeClient } from '../realtime/RealtimeClient';
import type { RealtimeEventEnvelope } from '../realtime/events';
import { jsonResponse, renderApp } from '../test/utils';
import { DmThread } from './DmThread';
import { GroupThread } from './GroupThread';

/* A message is heard as it goes once the server has it, and as it arrives from someone else in the open conversation. */

let heard: string[] = [];
let stop = (): void => undefined;

beforeEach(() => {
  resetLessonSounds();
  heard = [];
  stop = onLessonSound((s) => heard.push(s));
});

afterEach(() => {
  stop();
  setMessageSounds(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** A realtime client whose events a test sends. */
function fakeRealtime(): { client: RealtimeClient; emit: (env: RealtimeEventEnvelope) => void } {
  const listeners = new Set<(env: RealtimeEventEnvelope) => void>();
  const fake = {
    state: 'open',
    on(type: string, handler: (arg: unknown) => void) {
      if (type !== 'event') return () => undefined;
      listeners.add(handler);
      return () => listeners.delete(handler);
    },
    connect() {},
    destroy() {},
    join() {},
    leave() {},
    sendTyping: () => false,
  };
  return { client: fake as unknown as RealtimeClient, emit: (env) => act(() => listeners.forEach((h) => h(env))) };
}

/** The API: who is signed in, and these answers by method and path, the first match winning. */
function stubApi(routes: Array<[method: string, path: RegExp, answer: (body: unknown) => Response | Promise<Response>]>): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'baran' } });
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
      for (const [m, path, answer] of routes) if (m === method && path.test(url)) return answer(body);
      return jsonResponse(200, {});
    }),
  );
}

const dm = (id: string, senderId: string, body: string) => ({
  id,
  senderId,
  username: senderId === 'me' ? 'baran' : 'rojda',
  avatarUrl: null,
  body,
  kind: 'text',
  createdAt: new Date().toISOString(),
  deliveredAt: null,
  readAt: null,
});

const groupMessage = (id: string, senderId: string, username: string, body: string) => ({
  id,
  senderId,
  username,
  avatarUrl: null,
  body,
  kind: 'text',
  createdAt: new Date().toISOString(),
  deleted: false,
});

describe('a conversation with one person', () => {
  it('is heard as sent once the server has the message, and not for one that did not go', async () => {
    let letGo: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (letGo = resolve));
    let online = true;
    stubApi([
      ['GET', /\/chat\/u-rojda\/messages/, () => jsonResponse(200, { messages: [] })],
      [
        'POST',
        /\/chat\/u-rojda\/messages/,
        async (body) => {
          if (!online) return jsonResponse(500, { code: 'INTERNAL', message: 'down' });
          await held;
          return jsonResponse(201, dm('m9', 'me', (body as { body: string }).body));
        },
      ],
    ]);
    renderApp(<DmThread otherId="u-rojda" otherName="Rojda" onSent={() => undefined} />);
    const box = await screen.findByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'Silav!');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(heard).toEqual([]);
    letGo();
    await waitFor(() => expect(screen.getByText('Silav!').closest('.bubble')).not.toHaveClass('is-sending'));
    expect(heard).toEqual(['message-sent']);

    online = false;
    resetLessonSounds();
    heard = [];
    await userEvent.type(box, 'Tu çawa yî?');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('button', { name: /Try again/ })).toBeInTheDocument();
    expect(heard).toEqual([]);
  });

  it('is heard when their message arrives, not for a message to another conversation, and not with Message sounds off', async () => {
    stubApi([['GET', /\/chat\/u-rojda\/messages/, () => jsonResponse(200, { messages: [] })]]);
    const rt = fakeRealtime();
    renderApp(
      <RealtimeProvider client={rt.client}>
        <DmThread otherId="u-rojda" otherName="Rojda" onSent={() => undefined} />
      </RealtimeProvider>,
    );
    await screen.findByRole('textbox', { name: 'Message' });
    // The thread listens once the session has settled; until then an event has no listener.
    await waitFor(() => {
      rt.emit({ room: 'user:me', event: { type: 'dm', from: 'u-rojda', message: dm('d1', 'u-rojda', 'Silav Baran') } });
      expect(screen.getByText('Silav Baran')).toBeInTheDocument();
    });
    expect(heard).toEqual(['message-received']);

    resetLessonSounds();
    heard = [];
    rt.emit({ room: 'user:me', event: { type: 'dm', from: 'u-azad', message: dm('d2', 'u-azad', 'Ji yekî din') } });
    expect(heard).toEqual([]);

    setMessageSounds(false);
    rt.emit({ room: 'user:me', event: { type: 'dm', from: 'u-rojda', message: dm('d3', 'u-rojda', 'Tu li wir î?') } });
    expect(screen.getByText('Tu li wir î?')).toBeInTheDocument();
    expect(heard).toEqual([]);
  });
});

describe('a group chat', () => {
  it('is heard when someone else’s message arrives, and not when one’s own comes back from the server', async () => {
    stubApi([
      ['GET', /\/groups\/g1\/chat$/, () => jsonResponse(200, { messages: [], cleared: { forEveryone: null, forMe: null } })],
      [
        'GET',
        /\/groups\/g1$/,
        () =>
          jsonResponse(200, {
            id: 'g1',
            name: 'Hevalên Amedê',
            description: null,
            ownerId: 'u-owen',
            archivedAt: null,
            memberCount: 2,
            photoUrl: null,
            myRole: 'member',
            standing: { kind: 'member', role: 'member' },
            members: [
              { userId: 'me', username: 'baran', avatarUrl: null, role: 'member', joinedAt: '2026-01-01T00:00:00.000Z' },
              { userId: 'u-owen', username: 'owen', avatarUrl: null, role: 'owner', joinedAt: '2026-01-01T00:00:00.000Z' },
            ],
          }),
      ],
    ]);
    const rt = fakeRealtime();
    renderApp(
      <RealtimeProvider client={rt.client}>
        <GroupThread groupId="g1" />
      </RealtimeProvider>,
      ['/app/messages?group=g1'],
    );
    expect(await screen.findByText('This is the start of Hevalên Amedê')).toBeInTheDocument();
    await waitFor(() => {
      rt.emit({ room: 'group:g1', event: { type: 'group_msg', groupId: 'g1', message: groupMessage('m1', 'u-owen', 'owen', 'Hûn çawa ne?') } });
      expect(screen.getByText('Hûn çawa ne?')).toBeInTheDocument();
    });
    expect(heard).toEqual(['message-received']);

    resetLessonSounds();
    heard = [];
    rt.emit({ room: 'group:g1', event: { type: 'group_msg', groupId: 'g1', message: groupMessage('m2', 'me', 'baran', 'Baş im') } });
    expect(screen.getByText('Baş im')).toBeInTheDocument();
    expect(heard).toEqual([]);
  });
});
