/**
 * The day's round without a database: who is counted, what uses it up, when the count is switched off, and a start handed
 * back when it fails. The routes and real Redis are covered by daily-play.integration.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { DAILY_PLAY_USED, FREE_STARTS_PER_DAY } from '@kurda/shared';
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
    if (script.includes('DECRBY')) {
      counts.set(key, Math.max(0, n - Number(args[numKeys])));
      return 0;
    }
    if (n >= Number(args[numKeys])) return -1;
    const by = Number(args[numKeys + 2]);
    counts.set(key, n + by);
    return n + by;
  };
  return { counts, eval: evalScript as unknown as CounterRedis['eval'] };
}

/** A pool that answers the membership read with `until`, and the day's finished games with `finished`. */
const poolWith = (until: Date | null, finished: readonly string[] = []) =>
  ({ query: async (sql: string) => ({ rows: sql.includes('game_sessions') ? finished.map((game) => ({ game })) : [{ until }] }) }) as never;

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
  it('gives someone who is not a member one finished round of a game a day, each game on its own', async () => {
    const redis = fakeRedis();
    const finished: string[] = [];
    const daily = new DailyPlayService(poolWith(null, finished), redis, { now: () => NOW });
    await daily.take('u1', 'peyvok');
    expect((await daily.view('u1')).used).toEqual([]);
    finished.push('peyvok');
    expect((await daily.view('u1')).used).toEqual(['peyvok']);
    await expect(daily.take('u1', 'peyvok')).rejects.toMatchObject({ code: DAILY_PLAY_USED, statusCode: 429 });
    expect([...redis.counts.values()]).toEqual([1]);
    await daily.take('u1', 'race');
    expect((await daily.view('u1')).used).toEqual(['peyvok']);
  });

  it('lets a round cut short be started again, but not without end', async () => {
    const daily = new DailyPlayService(poolWith(null), fakeRedis(), { now: () => NOW });
    for (let i = 0; i < FREE_STARTS_PER_DAY; i++) {
      expect((await daily.view('u1')).used).toEqual([]);
      await daily.take('u1', 'race');
    }
    expect((await daily.view('u1')).used).toEqual(['race']);
    await expect(daily.take('u1', 'race')).rejects.toMatchObject({ code: DAILY_PLAY_USED });
  });

  it('counts a game dealt to one phone at once, and hands the whole of it back when the deal fails', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(null), redis, { now: () => NOW });
    await expect(daily.aroundTable('u1', 'impostor', () => Promise.reject(new Error('no cards')))).rejects.toThrow('no cards');
    expect([...redis.counts.values()]).toEqual([0]);
    await daily.aroundTable('u1', 'impostor', async () => 'dealt');
    expect((await daily.view('u1')).used).toEqual(['impostor']);
    await expect(daily.aroundTable('u1', 'impostor', async () => 'dealt')).rejects.toMatchObject({ code: DAILY_PLAY_USED });
  });

  it('takes a round finished with none counted today for yesterday’s', async () => {
    const daily = new DailyPlayService(poolWith(null, ['race']), fakeRedis(), { now: () => NOW });
    expect((await daily.view('u1')).used).toEqual([]);
    await daily.take('u1', 'race');
  });

  it('never counts a member', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(new Date('2027-01-01T00:00:00Z')), redis, { now: () => NOW });
    for (let i = 0; i <= FREE_STARTS_PER_DAY; i++) await daily.take('m1', 'peyvok');
    expect(redis.counts.size).toBe(0);
    expect(await daily.view('m1')).toMatchObject({ unlimited: true, used: [] });
  });

  it('counts nothing and refuses nothing while switched off', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(null), redis, { now: () => NOW, counted: false });
    for (let i = 0; i <= FREE_STARTS_PER_DAY; i++) await daily.take('u1', 'peyvok');
    expect(redis.counts.size).toBe(0);
    expect(await daily.view('u1')).toMatchObject({ unlimited: true, used: [] });
  });

  it('says everyone plays without a count while there is nowhere to keep one', async () => {
    const daily = new DailyPlayService(poolWith(null), null, { now: () => NOW });
    for (let i = 0; i <= FREE_STARTS_PER_DAY; i++) await daily.take('u1', 'peyvok');
    expect(await daily.view('u1')).toMatchObject({ unlimited: true, used: [] });
  });

  it('hands the start back when it fails or makes no new game', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(null), redis, { now: () => NOW });
    await expect(daily.around('u1', 'race', () => Promise.reject(new Error('broken start')))).rejects.toThrow('broken start');
    await daily.around('u1', 'race', async () => 'there already', () => false);
    expect([...redis.counts.values()]).toEqual([0]);
    await daily.around('u1', 'race', async () => 'made');
    expect([...redis.counts.values()]).toEqual([1]);
  });

  it('asks without taking, and refuses only a host whose round is played', async () => {
    const redis = fakeRedis();
    const daily = new DailyPlayService(poolWith(null), redis, { now: () => NOW });
    await daily.check('u1', 'quiz');
    expect(redis.counts.size).toBe(0);
    await daily.take('u1', 'quiz', { whole: true });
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
