import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthProvider';
import { RealtimeProvider } from '../realtime/RealtimeProvider';
import type { RealtimeClient } from '../realtime/RealtimeClient';
import type { RealtimeEventEnvelope, RealtimeState } from '../realtime/events';
import { MessagesProvider, useMessages } from './MessagesProvider';
import { jsonResponse } from '../test/utils';
import { showNotice } from '../lib/notice';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
  sessionStorage.clear();
  hidden(false);
});

/** Whether the tab is hidden, as the page sees it. */
function hidden(on: boolean): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'hidden' : 'visible') });
}

/** A RealtimeClient stand-in whose events and connection state a test can drive. */
function makeFakeClient(): { client: RealtimeClient; emit: (env: RealtimeEventEnvelope) => void; become: (s: RealtimeState) => void } {
  const listeners = new Set<(env: RealtimeEventEnvelope) => void>();
  const states = new Set<(s: RealtimeState) => void>();
  const fake = {
    state: 'idle' as RealtimeState,
    on(type: string, handler: (arg: unknown) => void) {
      const set = (type === 'event' ? listeners : type === 'state' ? states : null) as Set<(arg: unknown) => void> | null;
      set?.add(handler);
      return () => set?.delete(handler);
    },
    connect() {},
    destroy() {},
    join() {},
    leave() {},
    // typing goes over HTTP in these tests
    sendTyping: () => false,
  };
  const become = (s: RealtimeState): void => {
    fake.state = s;
    act(() => states.forEach((h) => h(s)));
  };
  return { client: fake as unknown as RealtimeClient, emit: (env) => listeners.forEach((h) => h(env)), become };
}

/** Shows the unread total so a test can assert on it, and reads one conversation as opening it does. */
function UnreadProbe(): React.JSX.Element {
  const { unreadTotal, markSeen } = useMessages();
  return (
    <>
      <span data-testid="unread">{unreadTotal}</span>
      <button type="button" onClick={() => markSeen('dm', 'u2')}>
        Read zana
      </button>
    </>
  );
}

function setup(route: string, fetchImpl?: (url: string) => Promise<Response>) {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  vi.stubGlobal(
    'fetch',
    vi.fn(
      fetchImpl ??
        (async (url: string) => {
          if (String(url).includes('/me/groups')) {
            return jsonResponse(200, { groups: [{ id: 'g1', name: 'Hevalên Kurmancî', memberCount: 4, myRole: 'member' }] });
          }
          if (String(url).includes('/chat/unread')) return jsonResponse(200, { direct: [], groups: [] });
          // must come after the /me/groups branches above — it is a prefix of them
          if (String(url).includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me' } });
          return jsonResponse(200, {});
        }),
    ),
  );
  const rt = makeFakeClient();
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[route]}>
        <RealtimeProvider client={rt.client}>
          <MessagesProvider>
            <UnreadProbe />
          </MessagesProvider>
        </RealtimeProvider>
      </MemoryRouter>
    </AuthProvider>,
  );
  return rt;
}

/**
 * Waits for the provider to subscribe, which happens only after sign-in settles; the membership fetch marks that point.
 */
async function ready(): Promise<void> {
  await waitFor(() =>
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.some(([u]) => String(u).includes('/me/groups'))).toBe(true),
  );
}

/** Retry an assertion on real timeouts until it holds, for a test whose intervals are fake. */
async function eventually(check: () => void, withinMs = 2_000): Promise<void> {
  const started = Date.now();
  for (;;) {
    try {
      check();
      return;
    } catch (err) {
      if (Date.now() - started > withinMs) throw err;
      await new Promise((r) => setTimeout(r, 10));
    }
  }
}

describe('MessagesProvider', () => {
  it('counts the unread messages again when a group chat is cleared for everyone', async () => {
    const rt = setup('/app/games');
    await ready();
    const unreadReads = () => (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) => String(u).includes('/chat/unread')).length;
    await waitFor(() => expect(unreadReads()).toBeGreaterThan(0));
    const before = unreadReads();
    await waitFor(() => {
      rt.emit({ room: 'group:g1', event: { type: 'group_chat_cleared', groupId: 'g1', at: '2026-10-29T10:00:00.000Z', by: 'owen' } });
      expect(unreadReads()).toBeGreaterThan(before);
    });
  });

  it('shows a banner for a direct message while you are on another page', async () => {
    const rt = setup('/app/games');
    await ready();

    rt.emit({
      room: 'user:me',
      event: {
        type: 'dm',
        from: 'u2',
        fromUsername: 'zana',
        message: { id: 'm1', senderId: 'u2', body: 'Silav, tu çawa yî?', createdAt: '2026-09-04T10:00:00Z' },
      },
    });

    // the sender's name comes from the event, so it works even for a first-ever
    // message from someone not yet in the conversation list
    expect(await screen.findByText('zana')).toBeInTheDocument();
    expect(screen.getByText('Silav, tu çawa yî?')).toBeInTheDocument();
  });

  it('stays quiet for the conversation you are already reading', async () => {
    const rt = setup('/app/messages?to=u2&name=zana');
    await ready();

    rt.emit({
      room: 'user:me',
      event: {
        type: 'dm',
        from: 'u2',
        fromUsername: 'zana',
        message: { id: 'm1', senderId: 'u2', body: 'you can see this already', createdAt: '2026-09-04T10:00:00Z' },
      },
    });

    await waitFor(() => expect(screen.getByTestId('unread')).toBeInTheDocument());
    expect(screen.queryByText('you can see this already')).not.toBeInTheDocument();
  });

  it('names the group a message came from', async () => {
    const rt = setup('/app');
    // the membership list is where the group's name comes from
    await ready();

    rt.emit({
      room: 'group:g1',
      event: {
        type: 'group_msg',
        groupId: 'g1',
        message: { id: 'gm1', senderId: 'u9', username: 'rojîn', body: 'Rojbaş!', createdAt: '2026-09-04T10:00:00Z', deleted: false },
      },
    });

    expect(await screen.findByText('rojîn · Hevalên Kurmancî')).toBeInTheDocument();
  });

  it('does not announce your own group message back to you', async () => {
    // the sender is in the room too, so the event comes back to them
    const rt = setup('/app');
    await ready();

    rt.emit({
      room: 'group:g1',
      event: {
        type: 'group_msg',
        groupId: 'g1',
        message: { id: 'gm2', senderId: 'me', username: 'me', body: 'my own message', createdAt: '2026-09-04T10:00:00Z', deleted: false },
      },
    });

    await waitFor(() => expect(screen.getByTestId('unread')).toBeInTheDocument());
    expect(screen.queryByText('my own message')).not.toBeInTheDocument();
  });

  it('totals unread across direct and group conversations from the counts alone, never the conversation list', async () => {
    setup('/app', async (url: string) => {
      if (String(url).includes('/me/groups')) return jsonResponse(200, { groups: [] });
      if (String(url).includes('/chat/unread')) return jsonResponse(200, { direct: [{ userId: 'u2', unread: 2 }], groups: [{ groupId: 'g1', unread: 3 }] });
      return jsonResponse(200, {});
    });

    expect(await screen.findByText('5')).toBeInTheDocument();
    // Reading one conversation takes its messages off the total before any receipt is answered.
    await userEvent.click(screen.getByRole('button', { name: 'Read zana' }));
    expect(screen.getByTestId('unread')).toHaveTextContent('3');
    const asked = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.map(([u]) => String(u));
    expect(asked.some((u) => u.includes('/chat/conversations') || u.includes('/me/groups/unread'))).toBe(false);
  });

  it('keeps the total it has when a count cannot be read', async () => {
    let fail = false;
    const rt = setup('/app/games', async (url: string) => {
      if (String(url).includes('/me/groups')) return jsonResponse(200, { groups: [{ id: 'g1', name: 'Kom', memberCount: 2, myRole: 'member' }] });
      if (String(url).includes('/chat/unread')) return fail ? jsonResponse(503, {}) : jsonResponse(200, { direct: [{ userId: 'u2', unread: 4 }], groups: [] });
      if (String(url).includes('/me')) return jsonResponse(200, { user: { id: 'me', username: 'me' } });
      return jsonResponse(200, {});
    });
    await waitFor(() => expect(screen.getByTestId('unread')).toHaveTextContent('4'));
    fail = true;
    const reads = () => (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) => String(u).includes('/chat/unread')).length;
    const before = reads();
    rt.emit({ room: 'group:g1', event: { type: 'group_chat_cleared', groupId: 'g1', at: '2026-10-29T10:00:00.000Z', by: 'owen' } });
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId('unread')).toHaveTextContent('4');
  });

  it('counts again each minute while the connection is down and says it is here every two while the tab is in view, and asks nothing while it is hidden', async () => {
    // only the intervals are fake: waitFor polls on one, so this waits on real timeouts instead
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    setup('/app');
    const asked = (part: string): number =>
      (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) => String(u).includes(part)).length;
    await eventually(() => expect(asked('/me/heartbeat')).toBe(1));
    // what mounting asks has settled
    await new Promise((r) => setTimeout(r, 50));
    const counted = asked('/chat/unread');
    const beats = asked('/me/heartbeat');
    expect(counted).toBeGreaterThan(0);

    vi.advanceTimersByTime(60_000);
    await eventually(() => expect(asked('/chat/unread')).toBe(counted + 1));
    expect(asked('/me/heartbeat')).toBe(beats);
    vi.advanceTimersByTime(60_000);
    await eventually(() => expect(asked('/chat/unread')).toBe(counted + 2));
    expect(asked('/me/heartbeat')).toBe(beats + 1);

    // a tab behind another one: neither the count nor the presence beat is asked for
    hidden(true);
    vi.advanceTimersByTime(10 * 60_000);
    expect(asked('/chat/unread')).toBe(counted + 2);
    expect(asked('/me/heartbeat')).toBe(beats + 1);

    // and coming back asks once, at once, for what it missed
    hidden(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await eventually(() => expect(asked('/chat/unread')).toBe(counted + 3));
    expect(asked('/me/heartbeat')).toBe(beats + 2);
  });

  it('counts on no timer while the connection is open, but again when it comes back and when the tab does after a while', async () => {
    // only the intervals are fake: waitFor polls on one, so this waits on real timeouts instead
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const rt = setup('/app');
    const counts = (): number => (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([u]) => String(u).includes('/chat/unread')).length;
    await eventually(() => expect(counts()).toBe(1));

    // the first opening reads once, for anything sent between the mount's count and the connection
    rt.become('connecting');
    rt.become('open');
    await eventually(() => expect(counts()).toBe(2));
    vi.advanceTimersByTime(10 * 60_000);
    await new Promise((r) => setTimeout(r, 20));
    expect(counts()).toBe(2);

    // events lost in a gap are read again as the connection returns
    rt.become('reconnecting');
    rt.become('open');
    await eventually(() => expect(counts()).toBe(3));

    // a glance at another tab asks nothing; a while away asks once on coming back
    const clock = Date.now.bind(Date);
    hidden(true);
    document.dispatchEvent(new Event('visibilitychange'));
    hidden(false);
    document.dispatchEvent(new Event('visibilitychange'));
    hidden(true);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.spyOn(Date, 'now').mockImplementation(() => clock() + 60_000);
    hidden(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await eventually(() => expect(counts()).toBe(4));
  });

  it('a banner can be dismissed', async () => {
    const rt = setup('/app/games');
    await ready();
    rt.emit({
      room: 'user:me',
      event: {
        type: 'dm',
        from: 'u2',
        fromUsername: 'zana',
        message: { id: 'm1', senderId: 'u2', body: 'dismiss me', createdAt: '2026-09-04T10:00:00Z' },
      },
    });

    expect(await screen.findByText('dismiss me')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /dismiss message from zana/i }));
    expect(screen.queryByText('dismiss me')).not.toBeInTheDocument();
  });

  it('lets a dismissed banner leave the way it came, closed at once to everything but the eye', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
    try {
      const rt = setup('/app/games');
      await ready();
      rt.emit({
        room: 'user:me',
        event: {
          type: 'dm',
          from: 'u2',
          fromUsername: 'zana',
          message: { id: 'm1', senderId: 'u2', body: 'see you soon', createdAt: '2026-09-04T10:00:00Z' },
        },
      });
      expect(await screen.findByText('see you soon')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: /dismiss message from zana/i }));

      const leaving = document.querySelector('.msg-toast.is-leaving');
      expect(leaving).not.toBeNull();
      expect(leaving?.getAttribute('aria-hidden')).toBe('true');
      expect(screen.queryByRole('button', { name: /dismiss message from zana/i })).not.toBeInTheDocument();
      await waitFor(() => expect(document.querySelector('.msg-toast')).toBeNull());
    } finally {
      vi.stubGlobal('matchMedia', undefined);
    }
  });

  it('shows a notice once, however often it is raised, and lets it be closed', async () => {
    setup('/app/games');
    await ready();
    act(() => {
      showNotice('That didn’t save.');
      showNotice('That didn’t save.');
    });
    expect(screen.getAllByText('That didn’t save.')).toHaveLength(1);
    expect(screen.getByText('That didn’t save.').closest('[role="status"]')).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('That didn’t save.')).not.toBeInTheDocument();
  });
});
