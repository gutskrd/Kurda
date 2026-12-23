/**
 * The day's round without a database: who is counted, when the count is switched off, and the round handed back when a
 * start fails. The routes and real Redis are covered by daily-play.integration.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { DAILY_PLAY_USED } from '@kurda/shared';
import type { CounterRedis } from '../limits/counters.js';
import { DailyPlayService, dailyFreePlayCounted, startingWith } from './daily-play.js';

const NOW = new Date('2026-12-05T10:00:00Z');

/** A Redis that runs the three scripts the service sends, on plain counts. */
function fakeRedis(): CounterRedis & { counts: Map<string, number> } {
  const counts = new Map<string, number>();
  const evalScript = async (script: string, numKeys: number, ...args: (string | number)[]): Promise<unknown> => {
    const keys = args.slice(0, numKeys).map(String);
    if (script.includes('MGET')) return keys.map((k) => (counts.has(k) ? String(counts.get(k)) : null));
    const key = keys[0]!;
    const n = counts.get(key) ?? 0;
    if (script.includes('DECR')) {
      if (n > 0) counts.set(key, n - 1);
      return 0;
    }
    if (n >= Number(args[numKeys])) return -1;
    counts.set(key, n + 1);
    return n + 1;
  };
  return { counts, eval: evalScript as unknown as CounterRedis['eval'] };
}

/** A pool that answers the membership read with `until`. */
const poolWith = (until: Date | null) => ({ query: async () => ({ rows: [{ until }] }) }) as never;

describe('dailyFreePlayCounted', () => {
  it('counts everywhere but under test when nothing says otherwise', () => {
    expect(dailyFreePlayCounted({ NODE_ENV: 'production' })).toBe(true);
    expect(dailyFreePlayCounted({ NODE_ENV: 'development' })).toBe(true);
    expect(dailyFreePlayCounted({ NODE_ENV: 'test' })).toBe(false);
  });

  it('does as it is told when the switch is set', () => {
    expect(dailyFreePlayCounted({ NODE_ENV: 'production', DAILY_FREE_PLAY: 'false' })).toBe(false);
    expect(dailyFreePlayCounted({ NODE_ENV: 'test', DAILY_FREE_PLAY: 'true' })).toBe(true);
  });
});

describe('DailyPlayService', () => {
  it('gives someone who is not a member one start of a game a day, each game on its own', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(null), redis, { now: () => NOW });
    await daily.take('u1', 'peyvok');
    await expect(daily.take('u1', 'peyvok')).rejects.toMatchObject({ code: DAILY_PLAY_USED, statusCode: 429 });
    await daily.take('u1', 'race');
    expect((await daily.view('u1')).used.sort()).toEqual(['peyvok', 'race']);
  });

  it('never counts a member', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(new Date('2027-01-01T00:00:00Z')), redis, { now: () => NOW });
    for (let i = 0; i < 3; i++) await daily.take('m1', 'peyvok');
    expect(redis.counts.size).toBe(0);
    expect(await daily.view('m1')).toMatchObject({ unlimited: true, used: [] });
  });

  it('counts nothing and refuses nothing while switched off', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(null), redis, { now: () => NOW, counted: false });
    for (let i = 0; i < 3; i++) await daily.take('u1', 'peyvok');
    expect(redis.counts.size).toBe(0);
    expect(await daily.view('u1')).toMatchObject({ unlimited: true, used: [] });
  });

  it('says everyone plays without a count while there is nowhere to keep one', async () => {
    const daily = new DailyPlayService(poolWith(null), null, { now: () => NOW });
    await daily.take('u1', 'peyvok');
    await daily.take('u1', 'peyvok');
    expect(await daily.view('u1')).toMatchObject({ unlimited: true, used: [] });
  });

  it('hands the play back when the start fails or makes no new game', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(null), redis, { now: () => NOW });
    await expect(daily.around('u1', 'race', () => Promise.reject(new Error('broken start')))).rejects.toThrow('broken start');
    await daily.around('u1', 'race', async () => 'there already', () => false);
    expect((await daily.view('u1')).used).toEqual([]);
    await daily.around('u1', 'race', async () => 'made');
    expect((await daily.view('u1')).used).toEqual(['race']);
  });

  it('asks without taking, and refuses only a host whose round is played', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(null), redis, { now: () => NOW });
    await daily.check('u1', 'quiz');
    expect(redis.counts.size).toBe(0);
    await daily.take('u1', 'quiz');
    await expect(daily.check('u1', 'quiz')).rejects.toMatchObject({ code: DAILY_PLAY_USED });
    await daily.check('u2', 'quiz');
  });

  it('asks about both players of a rematch at once', async () => {
    const asked: unknown[] = [];
    const pool = { query: async (_sql: string, params: unknown[]) => (asked.push(params[0]), { rows: [{ until: null }, { until: new Date('2027-01-01T00:00:00Z') }] }) } as never;
    const redis = fakeRedis();
    const daily = new DailyPlayService(pool, redis, { now: () => NOW });
    await daily.take('u1', 'quiz', { others: ['m1'] });
    expect(asked).toEqual([['u1', 'm1']]);
    expect(redis.counts.size).toBe(0);
  });
});

describe('startingWith', () => {
  it('hands back the round only when the start failed after taking it', async () => {
    let back = 0;
    const take = async () => async () => void (back += 1);
    expect(await startingWith(take, async (taking) => (await taking(), 'made'))).toBe('made');
    expect(await startingWith(take, async () => 'nothing new')).toBe('nothing new');
    await expect(startingWith(take, async () => Promise.reject(new Error('before')))).rejects.toThrow('before');
    expect(back).toBe(0);
    await expect(startingWith(take, async (taking) => { await taking(); throw new Error('after'); })).rejects.toThrow('after');
    expect(back).toBe(1);
  });
});
