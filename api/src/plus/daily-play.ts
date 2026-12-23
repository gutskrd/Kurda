/**
 * The day's round of each game (shared daily-play.ts): a Hevalo+ member plays without a count; anyone else takes today's
 * round of a game from a count in Redis per UTC day as it starts, handed back when the start then fails. A lobby only
 * asks whether its host has the round left, so one nobody joins costs nothing. Without Redis nothing is counted, as with
 * every daily ceiling (limits/counters.ts), and DAILY_FREE_PLAY=false turns the count off altogether.
 */
import type pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { DAILY_PLAY_GAMES, DAILY_PLAY_USED, FREE_PLAYS_PER_DAY, type DailyPlayGame, type DailyPlays } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { isPremiumActive, premiumUntilSql } from '../cosmetics/access.js';
import { secondsToUtcMidnight, takeDaily, utcDay, type CounterRedis } from '../limits/counters.js';

type Executor = Pick<pg.Pool, 'query'>;

interface Log {
  warn: (obj: unknown, msg?: string) => void;
}

/** Hands back a round that was taken; a member's, or one not counted, has nothing to hand back. */
export type GiveBack = () => Promise<void>;

/** Takes a round inside the transaction that starts the game, on that transaction's own connection. */
export type TakeRound = (db: Executor) => Promise<GiveBack>;

/** Runs a start whose transaction takes a round with the function it is given, and hands the round back when the transaction fails. */
export async function startingWith<A extends unknown[], T>(
  takeRound: ((...args: A) => Promise<GiveBack>) | undefined,
  start: (take: (...args: A) => Promise<void>) => Promise<T>,
): Promise<T> {
  let giveBack: GiveBack | undefined;
  try {
    return await start(async (...args) => {
      giveBack = await takeRound?.(...args);
    });
  } catch (err) {
    await giveBack?.();
    throw err;
  }
}

const NOTHING: GiveBack = async () => undefined;

/** Takes one back off a count, never below nothing. */
const GIVE_BACK_SCRIPT = `
local n = tonumber(redis.call('GET', KEYS[1]) or '0')
if n > 0 then redis.call('DECR', KEYS[1]) end
return 0
`;

/** Every key's count, in order; a missing one is nil. */
const READ_SCRIPT = `return redis.call('MGET', unpack(KEYS))`;

const PREFIX = 'play';

function keyOf(game: DailyPlayGame, userId: string, now: Date): string {
  return `${PREFIX}:${game}:${utcDay(now)}:${userId}`;
}

export class DailyPlayService {
  constructor(
    private readonly pool: Executor,
    private readonly redis: CounterRedis | null | undefined,
    private readonly deps: { log?: Log; now?: () => Date; counted?: boolean } = {},
  ) {}

  private get counted(): boolean {
    return this.deps.counted !== false;
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }

  /** Whether any of `userIds` is a Hevalo+ member now, by any way of being one (cosmetics/access.ts): their own, the store's or a family plan's. */
  private async member(userIds: readonly string[], db: Executor = this.pool): Promise<boolean> {
    const res = await db.query<{ until: Date | null }>(`SELECT ${premiumUntilSql('u')} AS until FROM users u WHERE u.id = ANY($1::uuid[])`, [userIds]);
    const now = this.now();
    return res.rows.some((row) => isPremiumActive(row.until, now));
  }

  /** The refusal once today's round of `game` is played: when the next one comes, for the apps to say. */
  refusal(game: DailyPlayGame): AppError {
    return new AppError(DAILY_PLAY_USED, 429, `today's round of ${game} is played; the next one comes tomorrow, or play on with Hevalo+`, {
      game,
      retryAfterSec: secondsToUtcMidnight(this.now()),
    });
  }

  /** Throws `DAILY_PLAY_USED` when `hostId` could not start `game` now; takes nothing. `others` as in `take`. */
  async check(hostId: string, game: DailyPlayGame, others: readonly string[] = []): Promise<void> {
    if (!this.counted || (await this.member([hostId, ...others]))) return;
    if ((await this.used(hostId)).includes(game)) throw this.refusal(game);
  }

  /**
   * Takes today's round of `game` from `userId`, or throws `DAILY_PLAY_USED`; a member's is never counted. In a rematch
   * for two either of them could host, so `others` names the second one, whose membership covers both. A start that holds
   * a transaction passes its own connection as `db`, so it never waits for a second one.
   */
  async take(userId: string, game: DailyPlayGame, opts: { db?: Executor; others?: readonly string[] } = {}): Promise<GiveBack> {
    if (!this.counted || (await this.member([userId, ...(opts.others ?? [])], opts.db))) return NOTHING;
    const now = this.now();
    if (!(await takeDaily(this.redis, `${PREFIX}:${game}`, userId, FREE_PLAYS_PER_DAY, this.deps.log, now))) throw this.refusal(game);
    const key = keyOf(game, userId, now);
    return async () => {
      if (!this.redis) return;
      try {
        await this.redis.eval(GIVE_BACK_SCRIPT, 1, key);
      } catch (err) {
        this.deps.log?.warn({ err: err instanceof Error ? err.message : String(err) }, "the day's round could not be handed back");
      }
    };
  }

  /**
   * Starts a game on today's round of `game`: taken first, handed back when the start throws or `kept` says no new game
   * came of it (a round that was there already), and the start's own answer returned either way.
   */
  async around<T>(userId: string, game: DailyPlayGame, start: () => Promise<T>, kept: (result: T) => boolean = () => true): Promise<T> {
    const giveBack = await this.take(userId, game);
    let result: T;
    try {
      result = await start();
    } catch (err) {
      await giveBack();
      throw err;
    }
    if (!kept(result)) await giveBack();
    return result;
  }

  /** Today's view for the Games page: whether the account plays without a count (a member, or nobody is counted), and which games' round is played. */
  async view(userId: string): Promise<DailyPlays> {
    const resetsInSec = secondsToUtcMidnight(this.now());
    if (!this.counted || !this.redis || (await this.member([userId]))) return { unlimited: true, used: [], resetsInSec };
    return { unlimited: false, used: await this.used(userId), resetsInSec };
  }

  /** The games whose round today `userId` has played; none while Redis cannot say. */
  private async used(userId: string): Promise<DailyPlayGame[]> {
    if (!this.redis) return [];
    try {
      const now = this.now();
      const keys = DAILY_PLAY_GAMES.map((game) => keyOf(game, userId, now));
      const counts = (await this.redis.eval(READ_SCRIPT, keys.length, ...keys)) as Array<string | null>;
      return DAILY_PLAY_GAMES.filter((_, i) => Number(counts[i] ?? 0) >= FREE_PLAYS_PER_DAY);
    } catch (err) {
      this.deps.log?.warn({ err: err instanceof Error ? err.message : String(err) }, "the day's rounds unavailable");
      return [];
    }
  }
}

/** Whether the day's rounds are counted: as configured, and by default everywhere but under test. */
export function dailyFreePlayCounted(config: { DAILY_FREE_PLAY?: 'true' | 'false'; NODE_ENV: string }): boolean {
  if (config.DAILY_FREE_PLAY !== undefined) return config.DAILY_FREE_PLAY === 'true';
  return config.NODE_ENV !== 'test';
}

const made = new WeakMap<FastifyInstance, DailyPlayService>();
const counting = new WeakMap<FastifyInstance, boolean>();

/** Sets, once at build, whether this app counts the day's rounds; an app that never says counts it. */
export function setDailyPlayCounted(app: FastifyInstance, counted: boolean): void {
  counting.set(app, counted);
  made.delete(app);
}

/** The app's daily play, one for each app, from its database and its Redis when it has one. */
export function dailyPlayFor(app: FastifyInstance): DailyPlayService {
  let daily = made.get(app);
  if (!daily) {
    const redis = app.hasDecorator('redis') ? app.redis : null;
    daily = new DailyPlayService(app.db, redis, { log: app.log, counted: counting.get(app) ?? true });
    made.set(app, daily);
  }
  return daily;
}
