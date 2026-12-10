// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { fail, fakeClient, ok } from '../reports/testing/auth';
import { memoryStore } from '../keyboard/deviceStore';
import type { ApiResult } from '../api/types';
import { addToOutbox, readOutbox, sendOutbox, type FinishedAttempt } from './outbox';

const attempt = (id: string): FinishedAttempt => ({
  attemptId: id,
  downloadId: 'd1',
  lessonId: 'l1',
  startedAt: '2026-11-20T10:00:00.000Z',
  finishedAt: '2026-11-20T10:05:00.000Z',
  answers: [{ exerciseId: 'e1', answer: { choice: 0 }, answeredAt: '2026-11-20T10:01:00.000Z' }],
});
const offline: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'offline' } };
const counted = ok({ duplicate: false, results: { correct: 1, total: 1 } });

describe('the outbox of lessons finished offline', () => {
  it('keeps a finished lesson until the server has counted it, sent with the time of sending', async () => {
    const store = memoryStore();
    const client = fakeClient({ 'POST /offline/attempts': counted });
    await addToOutbox('me', attempt('a1'), store, 1000);
    expect(await readOutbox('me', store)).toHaveLength(1);

    const round = await sendOutbox(client, 'me', { store, now: () => Date.parse('2026-11-21T08:00:00.000Z') });
    expect(round).toEqual({ sent: 1, dropped: 0, left: 0, nextAt: null });
    expect(client.calls[0]).toMatchObject({ path: '/offline/attempts', body: { attemptId: 'a1', sentAt: '2026-11-21T08:00:00.000Z' } });
    expect(await readOutbox('me', store)).toEqual([]);
  });

  it('keeps the same lesson once, however often it is finished', async () => {
    const store = memoryStore();
    await addToOutbox('me', attempt('a1'), store);
    await addToOutbox('me', attempt('a1'), store);
    expect(await readOutbox('me', store)).toHaveLength(1);
  });

  it('survives the app being closed: a new start reads what was kept', async () => {
    const store = memoryStore();
    await addToOutbox('me', attempt('a1'), store);
    const reopened = memoryStore(Object.fromEntries(store.data));
    expect((await readOutbox('me', reopened)).map((w) => w.attempt.attemptId)).toEqual(['a1']);
    // another account on the phone sees none of it
    expect(await readOutbox('someone-else', reopened)).toEqual([]);
  });

  it('waits longer after each failure, stops at the first with no network, and sends at once when told the phone is back', async () => {
    const store = memoryStore();
    let now = 1_000_000;
    let reply: ApiResult<unknown> = offline;
    const client = fakeClient({ 'POST /offline/attempts': () => reply });
    await addToOutbox('me', attempt('a1'), store, now);
    await addToOutbox('me', attempt('a2'), store, now);

    const first = await sendOutbox(client, 'me', { store, now: () => now });
    // the second is not tried: nothing gets through without a network
    expect(client.calls).toHaveLength(1);
    expect(first).toMatchObject({ sent: 0, left: 2 });
    expect((await readOutbox('me', store))[0]).toMatchObject({ tries: 1, nextAt: now + 30_000 });

    now += 10_000;
    await sendOutbox(client, 'me', { store, now: () => now });
    expect(client.calls.filter((c) => (c.body as FinishedAttempt).attemptId === 'a1')).toHaveLength(1);

    now += 30_000;
    await sendOutbox(client, 'me', { store, now: () => now });
    expect((await readOutbox('me', store))[0]).toMatchObject({ tries: 2, nextAt: now + 60_000 });

    reply = counted;
    const back = await sendOutbox(client, 'me', { store, now: () => now, force: true });
    expect(back).toEqual({ sent: 2, dropped: 0, left: 0, nextAt: null });
  });

  it('lets go of a lesson the server will never count, and keeps one refused for a reason that may pass', async () => {
    const store = memoryStore();
    const client = fakeClient({
      'POST /offline/attempts': (body) =>
        (body as FinishedAttempt).attemptId === 'old'
          ? fail({ code: 'OFFLINE_ATTEMPT_TOO_OLD', status: 409 })
          : fail({ code: 'UPDATE_REQUIRED', status: 426 }),
    });
    await addToOutbox('me', attempt('old'), store, 0);
    await addToOutbox('me', attempt('later'), store, 0);
    const round = await sendOutbox(client, 'me', { store, now: () => 0 });
    expect(round).toMatchObject({ sent: 0, dropped: 1, left: 1 });
    expect((await readOutbox('me', store)).map((w) => w.attempt.attemptId)).toEqual(['later']);
  });

  it('lets go of a lesson whose hearts ran out, which the server never counts', async () => {
    const store = memoryStore();
    const client = fakeClient({ 'POST /offline/attempts': () => fail({ code: 'OFFLINE_OUT_OF_HEARTS', status: 422 }) });
    await addToOutbox('me', { ...attempt('out'), hearts: true }, store, 0);
    expect(await sendOutbox(client, 'me', { store, now: () => 0 })).toMatchObject({ sent: 0, dropped: 1, left: 0 });
    expect(await readOutbox('me', store)).toEqual([]);
  });

  it('sends each lesson once when asked twice at the same time', async () => {
    const store = memoryStore();
    const client = fakeClient({ 'POST /offline/attempts': counted });
    await addToOutbox('me', attempt('a1'), store, 0);
    const [one, two] = await Promise.all([sendOutbox(client, 'me', { store, now: () => 0 }), sendOutbox(client, 'me', { store, now: () => 0 })]);
    expect(one).toBe(two);
    expect(client.calls).toHaveLength(1);
  });

  it('keeps everything for the next sign-in when the session has ended', async () => {
    const store = memoryStore();
    const client = fakeClient({ 'POST /offline/attempts': { ok: false, error: { kind: 'unauthorized', message: 'signed out', status: 401 } } });
    await addToOutbox('me', attempt('a1'), store, 0);
    await sendOutbox(client, 'me', { store, now: () => 0 });
    expect(await readOutbox('me', store)).toMatchObject([{ tries: 0 }]);
  });
});
