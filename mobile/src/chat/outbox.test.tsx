// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { memoryStore } from '../keyboard/deviceStore';
import { SETTLE_MS } from '../net/backOnline';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { dmDraft, groupDraft } from './drafts';
import { BY_ITSELF_MS, forgetOutbox, OUTBOX_KEY, OutboxHost, resetOutbox, sendWaiting, useOutgoing, useSentByItself } from './outbox';

/* What was written without a connection: it stays, and goes out by itself once. */

const ME = 'me';
const U2 = dmDraft('u2');
const NOON = Date.parse('2026-11-18T12:00:00.000Z');
let store: ReturnType<typeof memoryStore>;
beforeEach(() => {
  vi.useFakeTimers({ now: NOON });
  store = memoryStore();
  resetOutbox(store);
  testAuth.user = { ...testAuth.user, id: ME };
});
afterEach(() => {
  cleanup();
  goOnline();
  resetOutbox();
  vi.useRealTimers();
});

const at = (ms: number): string => new Date(NOON + ms).toISOString();
const said = (id: string, body: string, ms: number, senderId = ME) => ({ id, senderId, body, createdAt: at(ms) });
const box = (place = U2, newest?: string) => renderHook(() => useOutgoing(ME, place, newest)).result;
/** Writes `words` where the server is not reached. */
const unsent = (list: ReturnType<typeof box>, ...words: string[]): void =>
  act(() => {
    for (const body of words) list.current.hold(list.current.begin({ body }));
  });
/** The app closes and opens again, with what it wrote to the phone. */
const reopened = async (): Promise<void> => {
  await act(() => vi.advanceTimersByTimeAsync(2000));
  cleanup();
  resetOutbox(store);
};
const posts = (client: ReturnType<typeof fakeClient>) => client.calls.filter((c) => c.method === 'POST').map((c) => (c.body as { body: string }).body);

describe('a message the server was not reached for', () => {
  it('waits in its own conversation, also once the chat was left and the app was closed', async () => {
    unsent(box(), 'Ez li metroyê me');
    cleanup();
    expect(box().current.outgoing).toEqual([expect.objectContaining({ body: 'Ez li metroyê me', failed: true })]);
    expect(box(groupDraft('u2')).current.outgoing).toEqual([]);
    await reopened();
    const list = box();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(list.current.outgoing).toEqual([expect.objectContaining({ body: 'Ez li metroyê me', failed: true })]);
  });

  it('counts as not sent where the app closed before the answer came', async () => {
    const list = box();
    act(() => void list.current.begin({ body: 'Silav' }));
    await reopened();
    const now = box();
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(now.current.outgoing).toEqual([expect.objectContaining({ body: 'Silav', failed: true })]);
  });

  it('writes nothing to the phone for one that is answered at once', async () => {
    const set = vi.spyOn(store, 'set');
    const list = box();
    act(() => list.current.settle(list.current.begin({ body: 'Silav' }), 'm1'));
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(set).not.toHaveBeenCalled();
  });

  it('is only for the account that wrote it, and gone at sign-out', async () => {
    unsent(box(), 'Silav');
    await act(() => vi.advanceTimersByTimeAsync(2000));
    const other = renderHook(() => useOutgoing('other', U2, undefined)).result;
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(other.current.outgoing).toEqual([]);
    await act(() => forgetOutbox());
    expect(await store.get(OUTBOX_KEY)).toBeNull();
  });
});

describe('once Hevalo can be reached', () => {
  it('goes out by itself in the order it was written, and is told to the open thread', async () => {
    const list = box();
    const heard = vi.fn();
    renderHook(() => useSentByItself(U2, heard));
    unsent(list, 'Yek', 'Du');
    let reached = false;
    let n = 0;
    const lost = fail({ kind: 'network', status: 0 });
    const client = fakeClient({
      'GET /chat/u2/messages': () => (reached ? ok({ messages: [] }) : lost),
      'POST /chat/u2/messages': (body) => (reached ? ok(said(`m${++n}`, (body as { body: string }).body, 1000)) : lost),
    });
    testAuth.client = client;
    goOffline();
    render(<OutboxHost />);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(posts(client)).toEqual([]);
    reached = true;
    act(goOnline);
    await act(() => vi.advanceTimersByTimeAsync(SETTLE_MS + 10));
    expect(posts(client)).toEqual(['Yek', 'Du']);
    expect(list.current.outgoing).toEqual([]);
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ body: 'Du' }));
  });

  it('is not said twice where only the answer of the first try was lost', async () => {
    const list = box(U2, at(-60_000));
    unsent(list, 'Silav', 'Çawa yî?');
    // An older “Silav” of one’s own is not the one that just went.
    const client = fakeClient({
      'GET /chat/u2/messages': ok({ messages: [said('old', 'Çawa yî?', -120_000), said('m1', 'Silav', 500)] }),
      'POST /chat/u2/messages': (body) => ok(said('m2', (body as { body: string }).body, 1000)),
    });
    await act(() => sendWaiting(client, ME));
    expect(posts(client)).toEqual(['Çawa yî?']);
    expect(list.current.outgoing).toEqual([]);
  });

  it('keeps the rest waiting where it is lost again', async () => {
    const list = box();
    unsent(list, 'Yek', 'Du');
    const client = fakeClient({ 'GET /chat/u2/messages': ok({ messages: [] }), 'POST /chat/u2/messages': fail({ kind: 'network', status: 0 }) });
    await act(() => sendWaiting(client, ME));
    expect(posts(client)).toEqual(['Yek']);
    expect(list.current.outgoing.map((m) => [m.body, m.failed])).toEqual([
      ['Yek', true],
      ['Du', true],
    ]);
  });

  it('stays for its writer when it is refused, and is not tried again by itself', async () => {
    const list = box();
    unsent(list, 'Silav');
    const client = fakeClient({ 'GET /chat/u2/messages': ok({ messages: [] }), 'POST /chat/u2/messages': fail({ code: 'NOT_FRIENDS' }) });
    await act(() => sendWaiting(client, ME));
    await act(() => sendWaiting(client, ME));
    expect(posts(client)).toEqual(['Silav']);
    expect(list.current.outgoing).toEqual([expect.objectContaining({ body: 'Silav', failed: true, refused: true })]);
  });

  it('leaves what was written more than a day ago to its writer', async () => {
    const list = box();
    unsent(list, 'Ez li ber derî me');
    vi.setSystemTime(NOON + BY_ITSELF_MS + 1);
    const client = fakeClient({ 'GET /chat/u2/messages': ok({ messages: [] }) });
    await act(() => sendWaiting(client, ME));
    expect(client.calls).toEqual([]);
    expect(list.current.outgoing).toHaveLength(1);
  });

  it('asks nothing where nothing waits', async () => {
    const client = fakeClient({});
    await act(() => sendWaiting(client, ME));
    expect(client.calls).toEqual([]);
  });
});
