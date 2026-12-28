import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PAPER, thingsOn, type JointChange, type JointChanged, type JointThing, type JointView, type JointWhat } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { DeviceStore } from '../keyboard/deviceStore';
import { boardSession, waitingKey, type BoardSession } from './session';

vi.mock('react-native', () => import('react-native-web'));

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [ME, FRIEND, PAGE, BOARD] = [id(1), id(2), id(11), id(99)];
const line: JointWhat = { kind: 'line', line: { tool: 'pen', color: 'crimson', width: 6, points: [1, 1, 50, 50] } };
const put = (n: number): JointChange => ({ put: { id: id(n), page: PAGE, ...line } });
const thing = (n: number, by: string): JointThing => ({ ...line, id: id(n), page: PAGE, by, n });

/** A server that keeps one board as the real one does, and can be out of reach. */
function server() {
  let [seq, posted] = [1, false];
  const things = new Map<string, { thing: JointThing | { id: string; gone: true }; seq: number }>();
  const asked: string[] = [];
  let out: ApiResult<never>['ok'] extends boolean ? null | { kind: 'network' | 'client' | 'server'; code?: string; status?: number } : never = null;
  const fail = <T,>(): ApiResult<T> | null => (out ? { ok: false, error: { message: '', ...out } } : null);
  const view = (since: number): JointView => ({
    id: BOARD, status: posted ? 'posted' : 'open', starter: FRIEND, paper: DEFAULT_PAPER, seq, people: [], pages: [{ id: PAGE, by: FRIEND }],
    things: [...things.values()].filter((one) => one.seq > since).map((one) => one.thing), postId: posted ? id(77) : null,
  });
  const keep = (changes: readonly JointChange[], by: string): JointChanged => {
    const from = seq;
    const kept: JointChanged['things'] = [];
    for (const change of changes) {
      if ('put' in change) kept.push({ ...change.put, by, n: things.size + 1 } as JointThing);
      if ('take' in change) kept.push({ id: change.take, gone: true });
    }
    if (kept.length > 0) seq += 1;
    for (const one of kept) things.set(one.id, { thing: one, seq });
    return { from, seq, things: kept, refused: [] };
  };
  const client = {
    get: vi.fn(async (path: string) => {
      asked.push(path);
      return fail<JointView>() ?? { ok: true, data: view(Number(new URLSearchParams(path.split('?')[1]).get('since') ?? 0)) };
    }),
    post: vi.fn(async (path: string, body: { changes: JointChange[] }) => {
      asked.push(path);
      return fail<JointChanged>() ?? { ok: true, data: keep(body.changes, ME) };
    }),
  };
  return { client: client as unknown as ApiClient, asked, keep, down: (how: typeof out) => (out = how), post: () => (posted = true), on: () => [...things.keys()] };
}
function memory(kept: Record<string, string> = {}): DeviceStore & { kept: Record<string, string> } {
  return { kept, get: async (key) => kept[key] ?? null, set: async (key, value) => void (kept[key] = value), remove: async (key) => void delete kept[key] };
}

const heardOf = () => ({ onRefused: vi.fn<Parameters<typeof boardSession>[3]['onRefused']>(), onStopped: vi.fn<Parameters<typeof boardSession>[3]['onStopped']>() });
let news = heardOf();
const shown = (session: BoardSession): string[] => thingsOn(session.get().board!, PAGE).map((one) => one.id);
const open = async (at: ReturnType<typeof server>, store = memory()): Promise<BoardSession> => {
  const session = boardSession(at.client, BOARD, ME, news, { store });
  await session.read();
  return session;
};

beforeEach(() => {
  vi.useFakeTimers();
  news = heardOf();
});
afterEach(() => vi.useRealTimers());

describe('a board open on this phone', () => {
  it('shows what is laid at once and sends it, a quick hand’s lines together', async () => {
    const at = server();
    const session = await open(at);
    session.act([put(30)]);
    expect([shown(session), session.get().waits]).toEqual([[id(30)], true]);
    await vi.advanceTimersByTimeAsync(10);
    session.act([put(31)]);
    session.act([put(32)]);
    expect(at.on()).toEqual([id(30)]);
    await vi.advanceTimersByTimeAsync(600);
    expect(at.on()).toEqual([id(30), id(31), id(32)]);
    expect(at.asked.filter((path) => path.endsWith('/things'))).toHaveLength(2);
    expect(session.get()).toMatchObject({ waits: false, back: true, cutOff: false });
  });

  it('goes on without a connection, keeps it on the phone, and sends it once there is one', async () => {
    const [at, store] = [server(), memory()];
    const session = await open(at, store);
    at.down({ kind: 'network' });
    session.act([put(30)]);
    await vi.advanceTimersByTimeAsync(3000);
    session.act([put(31)]);
    session.undo();
    await vi.advanceTimersByTimeAsync(3000);
    expect([shown(session), session.get().cutOff, at.on()]).toEqual([[id(30)], true, []]);
    expect(JSON.parse(store.kept[waitingKey(ME, BOARD)]!)).toEqual([put(30)]);
    session.close();

    at.down(null);
    const again = await open(at, store);
    expect(shown(again)).toEqual([id(30)]);
    await vi.advanceTimersByTimeAsync(1200);
    expect([at.on(), store.kept]).toEqual([[id(30)], {}]);
  });

  it('sends at once when the connection is back, however long it had meant to wait', async () => {
    const at = server();
    const session = await open(at);
    at.down({ kind: 'network' });
    session.act([put(30)]);
    await vi.advanceTimersByTimeAsync(60_000);
    at.down(null);
    await session.read();
    await vi.advanceTimersByTimeAsync(500);
    expect(at.on()).toEqual([id(30)]);
  });

  it('asks for what it missed when something came too early', async () => {
    const at = server();
    const session = await open(at);
    at.keep([put(40)], FRIEND);
    const { from, seq } = at.keep([put(41)], FRIEND);
    session.hear({ type: 'joint_things', from, seq, by: FRIEND, things: [thing(41, FRIEND)] });
    expect(shown(session)).toEqual([id(41)]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(shown(session).sort()).toEqual([id(40), id(41)]);
    expect(at.asked[at.asked.length - 1]).toBe(`/joint/${BOARD}?since=1`);
  });

  it('lets go of what this person may not lay, and says why', async () => {
    const at = server();
    const session = await open(at);
    at.down({ kind: 'client', status: 403, code: 'MUTED' });
    session.act([put(30)]);
    await vi.advanceTimersByTimeAsync(100);
    expect([shown(session), session.get().back]).toEqual([[], false]);
    expect(news.onStopped).toHaveBeenCalledWith(expect.objectContaining({ code: 'MUTED' }));
  });

  it('is over once it was posted or thrown away, also when it hears of it late', async () => {
    const at = server();
    const session = await open(at);
    at.post();
    session.hear({ type: 'joint_behind', seq: 9 });
    await vi.advanceTimersByTimeAsync(0);
    expect(session.get()).toMatchObject({ over: 'posted', postId: id(77) });
    const other = await open(server());
    other.hear({ type: 'joint_over' });
    other.act([put(30)]);
    expect([other.get().over, shown(other)]).toEqual(['gone', []]);
  });

  it('sends the last lines when it is left right after them', async () => {
    const [at, store] = [server(), memory()];
    const session = await open(at, store);
    session.act([put(30)]);
    session.close();
    await vi.advanceTimersByTimeAsync(0);
    expect([at.on(), store.kept]).toEqual([[id(30)], {}]);
  });

  it('knows whether everything is up before it is posted', async () => {
    const at = server();
    const session = await open(at);
    session.act([put(30)]);
    expect(await session.settle()).toBe(true);
    at.down({ kind: 'network' });
    session.act([put(31)]);
    expect(await session.settle()).toBe(false);
  });
});
