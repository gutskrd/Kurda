// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { LESSON_HEARTS, type JudgedExercise } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { DeviceStore } from '../keyboard/deviceStore';
import { isJudged, judgedTransport, withUnsent } from './judged';
import type { SessionView } from './types';

const choice = (id: string, more: Partial<JudgedExercise> = {}): JudgedExercise => ({
  id,
  type: 'multiple_choice',
  prompt: 'Water?',
  options: ['av', 'nan'],
  check: { type: 'multiple_choice', correct: 0, correction: 'av' },
  ...more,
});
const view = (more: Partial<SessionView> = {}): SessionView & { exercises: JudgedExercise[] } => ({
  sessionId: 's1',
  lessonId: 'l1',
  expiresAt: '2999-01-01T00:00:00Z',
  completed: false,
  answered: {},
  ...more,
  exercises: (more.exercises as JudgedExercise[] | undefined) ?? [choice('a', { afterAnswer: { modelAudioUrl: 'https://media.test/av.m4a' } }), choice('b'), choice('c')],
});
const paths = {
  answers: (id: string) => `/sessions/${id}/answers`,
  retry: (id: string) => `/sessions/${id}/retry`,
  complete: (id: string) => `/sessions/${id}/complete`,
  potion: (id: string) => `/sessions/${id}/potion`,
  restart: (id: string) => `/sessions/${id}/restart`,
};
const RIGHT = { choice: 0 };
const WRONG = { choice: 1 };
const OFFLINE: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'offline' } };
const over = (code: string): ApiResult<never> => ({ ok: false, error: { kind: 'client', code, message: code, status: 409 } });
const KEY = 'hevalo:unsent:s1';

function kit(answers: Record<string, ApiResult<unknown> | (() => ApiResult<unknown>)> = {}) {
  const calls: Array<{ path: string; body?: unknown }> = [];
  const saved = new Map<string, string>();
  const store: DeviceStore = {
    get: async (key) => saved.get(key) ?? null,
    set: async (key, value) => void saved.set(key, value),
    remove: async (key) => void saved.delete(key),
  };
  const ask = async (method: string, path: string, body?: unknown): Promise<ApiResult<unknown>> => {
    calls.push({ path: `${method} ${path}`, ...(body === undefined ? {} : { body }) });
    const reply = answers[`${method} ${path}`] ?? { ok: true, data: {} };
    return typeof reply === 'function' ? reply() : reply;
  };
  const client = { post: (p: string, b?: unknown) => ask('POST', p, b), put: (p: string, b?: unknown) => ask('PUT', p, b) } as unknown as ApiClient;
  let clock = 1_000_000;
  const open = (v = view()) => judgedTransport(client, paths, v, { store, now: () => clock });
  return { calls, saved, store, open, wait: (ms: number) => (clock += ms) };
}

describe('a session judged on the phone', () => {
  it('takes only a session whose every exercise came with its check', () => {
    expect(isJudged(view())).toBe(true);
    expect(isJudged(view({ exercises: [choice('a'), { id: 'b', type: 'multiple_choice', options: ['av'] }] }))).toBe(false);
    expect(isJudged(view({ exercises: [] }))).toBe(false);
  });

  it('judges each answer at once, asking the server nothing, and sends them all with the finish', async () => {
    const { calls, saved, open, wait } = kit({ 'POST /sessions/s1/complete': { ok: true, data: { correct: 1 } } });
    const lesson = open();
    expect(await lesson.answer('s1', { exerciseId: 'a', answer: RIGHT })).toEqual({
      ok: true,
      data: expect.objectContaining({ verdict: 'correct', accepted: true, duplicate: false, modelAudioUrl: 'https://media.test/av.m4a' }),
    });
    wait(4000);
    expect(await lesson.answer('s1', { exerciseId: 'b', answer: WRONG })).toEqual({
      ok: true,
      data: expect.objectContaining({ verdict: 'wrong', accepted: false, correction: 'av' }),
    });
    expect(await lesson.retry('s1', { exerciseId: 'b', answer: RIGHT })).toEqual({ ok: true, data: expect.objectContaining({ accepted: true }) });
    wait(1000);
    expect(calls).toEqual([]);

    expect(await lesson.complete('s1')).toEqual({ ok: true, data: { correct: 1 } });
    // The second try is not among them, and each says how long ago it was given.
    expect(calls).toEqual([
      { path: 'POST /sessions/s1/complete', body: { answers: [{ exerciseId: 'a', answer: RIGHT, ago: 5000 }, { exerciseId: 'b', answer: WRONG, ago: 1000 }] } },
    ]);
    expect(saved.size).toBe(0);
    await lesson.leave!();
    expect(calls).toHaveLength(1);
  });

  it('keeps the first answer to an exercise, however often it is answered', async () => {
    const { calls, open } = kit();
    const lesson = open();
    await lesson.answer('s1', { exerciseId: 'a', answer: WRONG });
    expect(await lesson.answer('s1', { exerciseId: 'a', answer: RIGHT })).toEqual({ ok: true, data: expect.objectContaining({ duplicate: true }) });
    await lesson.leave!();
    expect(calls).toEqual([{ path: 'PUT /sessions/s1/answers', body: { answers: [{ exerciseId: 'a', answer: WRONG, ago: 0 }] } }]);
  });

  it('keeps the answers on the phone until the server has them, and lays them into the lesson opened again', async () => {
    let online = false;
    const { calls, saved, store, open } = kit({
      'PUT /sessions/s1/answers': () => (online ? { ok: true, data: { kept: 1 } } : OFFLINE),
      'POST /sessions/s1/complete': () => (online ? { ok: true, data: {} } : OFFLINE),
    });
    const hearts = { left: LESSON_HEARTS, max: LESSON_HEARTS };
    const lesson = open(view({ hearts }));
    await lesson.answer('s1', { exerciseId: 'a', answer: RIGHT });
    await lesson.answer('s1', { exerciseId: 'b', answer: WRONG });
    await lesson.leave!();
    expect(await lesson.complete('s1')).toEqual(OFFLINE);
    expect(saved.has(KEY)).toBe(true);

    // Closed and opened again: the server knows of neither answer, the phone of both.
    const again = (await withUnsent(view({ hearts }), store)) as ReturnType<typeof view>;
    expect(again.answered).toEqual({ a: { verdict: 'correct', accepted: true }, b: { verdict: 'wrong', accepted: false } });
    expect(again.hearts?.left).toBe(LESSON_HEARTS - 1);
    online = true;
    calls.length = 0;
    expect((await open(again).complete('s1')).ok).toBe(true);
    expect(calls[0]!.body).toEqual({ answers: [expect.objectContaining({ exerciseId: 'a' }), expect.objectContaining({ exerciseId: 'b' })] });
    expect(saved.has(KEY)).toBe(false);
  });

  it('leaves out what the server has already when a lesson is opened again', async () => {
    const { store, saved } = kit();
    saved.set(KEY, JSON.stringify([{ exerciseId: 'a', answer: RIGHT, at: 1 }, { exerciseId: 'gone', answer: RIGHT, at: 1 }]));
    const known = view({ answered: { a: { verdict: 'correct', accepted: true } } });
    expect(await withUnsent(known, store)).toBe(known);
    saved.set(KEY, '{broken');
    expect(await withUnsent(known, store)).toBe(known);
  });

  it('lets go of answers to a session that is over', async () => {
    const { saved, open } = kit({ 'PUT /sessions/s1/answers': over('SESSION_EXPIRED') });
    const lesson = open();
    await lesson.answer('s1', { exerciseId: 'a', answer: RIGHT });
    await lesson.leave!();
    expect(saved.has(KEY)).toBe(false);
  });

  it('counts the hearts itself, and gives the server the answers before a potion is drunk', async () => {
    const full = { left: LESSON_HEARTS, max: LESSON_HEARTS };
    const { calls, open } = kit({ 'POST /sessions/s1/potion': { ok: true, data: { hearts: full, potions: 0 } } });
    const lesson = open(view({ hearts: { left: 1, max: LESSON_HEARTS } }));
    expect(await lesson.answer('s1', { exerciseId: 'a', answer: WRONG })).toEqual({ ok: true, data: expect.objectContaining({ hearts: { left: 0, max: LESSON_HEARTS } }) });
    expect(await lesson.answer('s1', { exerciseId: 'b', answer: RIGHT })).toEqual({ ok: false, error: expect.objectContaining({ code: 'OUT_OF_HEARTS' }) });

    await lesson.potion!('s1', { left: 0 });
    expect(calls.map((c) => c.path)).toEqual(['PUT /sessions/s1/answers', 'POST /sessions/s1/potion']);
    expect(await lesson.answer('s1', { exerciseId: 'b', answer: RIGHT })).toEqual({ ok: true, data: expect.objectContaining({ hearts: full }) });
  });

  it('drinks no potion while the answers cannot be sent', async () => {
    const { calls, open } = kit({ 'PUT /sessions/s1/answers': OFFLINE });
    const lesson = open(view({ hearts: { left: 1, max: LESSON_HEARTS } }));
    await lesson.answer('s1', { exerciseId: 'a', answer: WRONG });
    expect(await lesson.potion!('s1', { left: 0 })).toEqual(OFFLINE);
    expect(calls.map((c) => c.path)).toEqual(['PUT /sessions/s1/answers']);
  });

  it('starts the lesson again with its checks, keeping nothing of the one before', async () => {
    const { calls, saved, open } = kit({ 'PUT /sessions/s1/answers': OFFLINE });
    const lesson = open();
    await lesson.answer('s1', { exerciseId: 'a', answer: WRONG });
    await lesson.restart!('s1');
    expect(calls.map((c) => c.path)).toEqual(['PUT /sessions/s1/answers', 'POST /sessions/s1/restart?checks=1']);
    expect(saved.has(KEY)).toBe(false);
  });

  it('sends one time at once: an answer given meanwhile goes with the next', async () => {
    let free: (r: ApiResult<unknown>) => void = () => undefined;
    let held = true;
    const calls: unknown[] = [];
    const client = {
      put: (_p: string, body: unknown) => {
        calls.push(body);
        return held ? new Promise<ApiResult<unknown>>((done) => (free = done)) : Promise.resolve({ ok: true, data: {} });
      },
      post: async (_p: string, body: unknown) => (calls.push(body), { ok: true, data: {} }),
    } as unknown as ApiClient;
    const lesson = judgedTransport(client, paths, view(), { store: kit().store, now: () => 0 });
    await lesson.answer('s1', { exerciseId: 'a', answer: RIGHT });
    const left = lesson.leave!();
    await lesson.answer('s1', { exerciseId: 'b', answer: RIGHT });
    const finished = lesson.complete('s1');
    held = false;
    free({ ok: true, data: {} });
    await Promise.all([left, finished]);
    expect(calls).toEqual([{ answers: [expect.objectContaining({ exerciseId: 'a' })] }, { answers: [expect.objectContaining({ exerciseId: 'b' })] }]);
  });
});
