// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { hearItJudge, memoryJudge, type HearItCheck, type HearItItemView, type MemoryCheck, type MemoryThiefItemView, type SoloItemState, type SoloSessionView } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { DeviceStore } from '../keyboard/deviceStore';
import { playRound } from './soloPlay';

const open = (index: number): SoloItemState => ({ index, attempts: 0, correct: false, firstTry: false, done: false });
const heard = (answer: number): HearItCheck => ({ stage: 'word', text: 'av', meanings: { en: 'water' }, speaker: null, answer });
const round = (more: Partial<SoloSessionView<HearItItemView>> = {}): SoloSessionView<HearItItemView> => ({
  id: 'r1',
  game: 'hear-it',
  dialect: 'kmr',
  difficulty: 'beginner',
  items: [0, 1].map((index) => ({ index }) as HearItItemView),
  states: [open(0), open(1)],
  maxAttempts: 2,
  finished: false,
  expiresAt: '2999-01-01T00:00:00Z',
  checks: [heard(1), heard(0)],
  ...more,
});
const KEY = 'hevalo:round:hear-it:kmr';
const AT = '/games/solo/sessions';
const OFFLINE: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'offline' } };

function kit(replies: Record<string, ApiResult<unknown>> = {}) {
  const calls: Array<{ path: string; body?: unknown }> = [];
  const saved = new Map<string, string>();
  const store: DeviceStore = {
    get: async (key) => saved.get(key) ?? null,
    set: async (key, value) => void saved.set(key, value),
    remove: async (key) => void saved.delete(key),
  };
  const ask = async (method: string, path: string, body?: unknown): Promise<ApiResult<unknown>> => {
    calls.push({ path: `${method} ${path}`, ...(body === undefined ? {} : { body }) });
    return replies[`${method} ${path}`] ?? { ok: true, data: {} };
  };
  const client = { post: (p: string, b?: unknown) => ask('POST', p, b), put: (p: string, b?: unknown) => ask('PUT', p, b) } as unknown as ApiClient;
  return { calls, saved, store, client, replies };
}

describe('a solo round judged on the phone', () => {
  it('judges each try by itself, as the server would, and sends them all with the finish as the last one is judged', async () => {
    const { calls, saved, store, client } = kit();
    const { play } = await playRound(client, AT, round(), store);
    const missed = await play.answer(0, { choice: 0 }, 1);
    expect(missed).toEqual({ ok: true, data: { index: 0, attempt: 1, correct: false, firstTry: false, done: false, shown: false, hint: hearItJudge.hint(heard(1), { choice: 0 }, 'kmr'), correction: null, why: null } });
    const second = await play.answer(0, { choice: 1 }, 2);
    expect(second).toMatchObject({ data: { correct: true, firstTry: false, done: true, hint: null, correction: hearItJudge.correction(heard(1), { choice: 1 }, 'kmr') } });
    expect(calls).toEqual([]);
    await play.answer(1, { choice: 0 }, 1);
    const tries = [
      { index: 0, attempt: 1, answer: { choice: 0 } },
      { index: 0, attempt: 2, answer: { choice: 1 } },
      { index: 1, attempt: 1, answer: { choice: 0 } },
    ];
    expect(calls).toEqual([{ path: `POST ${AT}/r1/finish`, body: { tries } }]);
    // Left now, the round counts all the same and there is nothing more to send.
    play.leave();
    expect(await play.finish()).toMatchObject({ ok: true });
    expect(calls).toHaveLength(1);
    expect(saved.size).toBe(0);
  });

  it('asks for the results again when they did not come while the last verdict was read', async () => {
    const { calls, saved, store, client, replies } = kit({ [`POST ${AT}/r1/finish`]: OFFLINE });
    const { play } = await playRound(client, AT, round({ states: [{ ...open(0), attempts: 1, done: true }, open(1)] }), store);
    await play.answer(1, { choice: 0 }, 1);
    expect(calls).toHaveLength(1);
    delete replies[`POST ${AT}/r1/finish`];
    expect(await play.finish()).toMatchObject({ ok: true });
    expect(calls[1]).toEqual(calls[0]);
    expect(calls).toHaveLength(2);
    expect(saved.size).toBe(0);
  });

  it('keeps the tries when the connection is gone, and sends them with the next finish', async () => {
    const { calls, saved, store, client, replies } = kit({ [`POST ${AT}/r1/finish`]: OFFLINE });
    const { play } = await playRound(client, AT, round(), store);
    await play.answer(0, { choice: 1 }, 1);
    expect((await play.finish()).ok).toBe(false);
    expect(saved.has(KEY)).toBe(true);
    delete replies[`POST ${AT}/r1/finish`];
    await play.finish();
    expect(calls[1]).toEqual(calls[0]);
    expect(saved.size).toBe(0);
  });

  it('sends what was tried when the round is left, and lays it over the round when that never arrived', async () => {
    const { calls, store, client } = kit({ [`PUT ${AT}/r1/tries`]: OFFLINE });
    const first = await playRound(client, AT, round(), store);
    await first.play.answer(0, { choice: 0 }, 1);
    first.play.leave();
    const tries = [{ index: 0, attempt: 1, answer: { choice: 0 } }];
    expect(calls).toEqual([{ path: `PUT ${AT}/r1/tries`, body: { tries } }]);

    const again = await playRound(client, AT, round(), store);
    expect(again.view.states[0]).toEqual({ index: 0, attempts: 1, correct: false, firstTry: false, done: false });
    await again.play.answer(0, { choice: 1 }, 2);
    await again.play.finish();
    expect(calls.at(-1)!.body).toEqual({ tries: [...tries, { index: 0, attempt: 2, answer: { choice: 1 } }] });
  });

  it('lets go of kept tries the server already has, and of another round’s', async () => {
    const { calls, saved, store, client } = kit();
    saved.set(KEY, JSON.stringify({ id: 'r1', tries: [{ index: 0, attempt: 1, answer: { choice: 1 } }] }));
    const had = round({ states: [{ index: 0, attempts: 1, correct: true, firstTry: true, done: true }, open(1)] });
    const { view, play } = await playRound(client, AT, had, store);
    expect(view.states).toEqual(had.states);
    play.leave();
    expect(calls).toEqual([]);

    saved.set(KEY, JSON.stringify({ id: 'older', tries: [{ index: 0, attempt: 1, answer: { choice: 1 } }] }));
    expect((await playRound(client, AT, round(), store)).view.states[0]!.attempts).toBe(0);
    saved.set(KEY, 'not a list');
    expect((await playRound(client, AT, round(), store)).view.states[0]!.attempts).toBe(0);
  });

  it('turns a studied passage to its gaps at once, and tells the server only when it is left unanswered', async () => {
    const check: MemoryCheck = { hidden: [{ term: 'av', meanings: null }], parts: [{ gap: 0 }] as unknown as MemoryCheck['parts'], tiles: ['av', 'nan'], why: 'glossary' };
    const item = { index: 0, phase: 'study', kind: 'proverb', title: 'T', text: 'av', parts: null, speakers: [], gaps: 1, studySeconds: 5, tiles: null, level: 1 } as unknown as MemoryThiefItemView;
    const { calls, store, client } = kit();
    const memory = { ...round(), game: 'memory-thief', items: [item, { ...item, index: 1 }], checks: [check, check] } as unknown as SoloSessionView<MemoryThiefItemView>;
    const { play } = await playRound<MemoryThiefItemView, unknown, unknown, typeof memory>(client, AT, memory, store);
    expect(await play.begin(0)).toMatchObject({ ok: true, data: { item: { phase: 'restore', text: null, tiles: ['av', 'nan'] } } });
    const right = { gaps: ['av'] };
    expect(memoryJudge.grade(check, right as never, 'kmr')).toBe(true);
    await play.answer(0, right, 1);
    await play.begin(1);
    expect(calls).toEqual([]);
    play.leave();
    expect(calls.map((c) => c.path)).toEqual([`PUT ${AT}/r1/tries`, `POST ${AT}/r1/begin`]);
    expect(calls[1]!.body).toEqual({ index: 1 });
  });

  it('asks for every verdict where the server gave no checks, or the game has no judge', async () => {
    const { calls, store, client } = kit();
    const older = await playRound(client, AT, round({ checks: undefined }), store);
    await older.play.answer(0, { choice: 1 }, 1);
    await older.play.finish();
    older.play.leave();
    expect(calls).toEqual([{ path: `POST ${AT}/r1/answers`, body: { index: 0, answer: { choice: 1 }, attempt: 1 } }, { path: `POST ${AT}/r1/finish` }]);
  });
});
