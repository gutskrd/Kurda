/**
 * The day's round of each game (shared daily-play.ts): a Hevalo+ member plays without a count; for anyone else each start
 * is counted in Redis per UTC day, handed back when the start then fails. The round is played once one of the day's
 * starts was finished, which the games' own rows say, or once the starts run out. A round begun before midnight belongs
 * to the day it began. A lobby only asks whether its host has the round left, so one nobody joins costs nothing. Without
 * Redis nothing is counted, as with every daily ceiling (limits/counters.ts), and DAILY_FREE_PLAY=false turns the count
 * off altogether.
 */
import type pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { DAILY_PLAY_GAMES, DAILY_PLAY_USED, FREE_STARTS_PER_DAY, isDailyPlayGame, type DailyPlayGame, type DailyPlays } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { isPremiumActive, premiumUntilSql } from '../cosmetics/access.js';
import { DAILY_KEY_TTL_SEC, addCount, secondsToUtcMidnight, utcDay, type CounterRedis } from '../limits/counters.js';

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

/** Takes ARGV[1] back off a count, never below nothing. */
const GIVE_BACK_SCRIPT = `
local n = tonumber(redis.call('GET', KEYS[1]) or '0')
if n > 0 then redis.call('DECRBY', KEYS[1], math.min(n, tonumber(ARGV[1]))) end
return 0
`;

/** Every key's count, in order; a missing one is nil. */
const READ_SCRIPT = `return redis.call('MGET', unpack(KEYS))`;

/**
 * The games of $1 begun since $2 and played to the end: alone, or hosted for friends with at least two of them playing.
 * A hosted game that was called off, or that everybody left, is not one.
 */
const FINISHED_SQL = `
SELECT game FROM game_sessions WHERE user_id = $1 AND finished_at >= $2 AND created_at >= $2
UNION
SELECT l.game FROM game_lobbies l
 WHERE l.host_id = $1 AND l.status = 'finished' AND COALESCE(l.started_at, l.created_at) >= $2
   AND (SELECT count(*) FROM game_lobby_players p
         WHERE p.lobby_id = l.id AND p.user_id IS NOT NULL AND p.moves > 0 AND NOT p.removed AND p.left_at IS NULL) >= CASE l.mode WHEN 'solo' THEN 1 ELSE 2 END
UNION
SELECT 'peyvok' FROM wordle_games WHERE user_id = $1 AND status <> 'playing' AND started_at >= $2
UNION
SELECT 'peyvok' FROM wordle_battles b
 WHERE b.status = 'finished' AND b.updated_at >= $2 AND b.created_by = $1 AND b.started_at >= $2
   AND (SELECT count(*) FROM wordle_battle_players p WHERE p.battle_id = b.id AND p.guess_count > 0 AND NOT p.removed) >= 2
UNION
SELECT 'rhyme' FROM rhyme_games WHERE user_id = $1 AND status = 'ended' AND started_at >= $2
UNION
SELECT 'rhyme' FROM rhyme_matches m
 WHERE m.status = 'finished' AND m.updated_at >= $2 AND m.created_by = $1 AND m.started_at >= $2
   AND (SELECT count(*) FROM rhyme_match_players p WHERE p.match_id = m.id AND p.accepted > 0 AND NOT p.removed) >= 2
UNION
SELECT 'race' FROM race_games WHERE user_id = $1 AND finished_at IS NOT NULL AND started_at >= $2`;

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
   * Counts a start of `game` for `userId`, or throws `DAILY_PLAY_USED` when its round today is played; a member's is
   * never counted. `whole` is a start that is the day's round at once, where nothing later says it was finished: a game
   * on one phone, and a rematch, whose row names another host. In a rematch for two either of them could host, so
   * `others` names the second one, whose membership covers both. A start that holds a transaction passes its own
   * connection as `db`, so it never waits for a second one.
   */
  async take(userId: string, game: DailyPlayGame, opts: { db?: Executor; others?: readonly string[]; whole?: boolean } = {}): Promise<GiveBack> {
    if (!this.counted || (await this.member([userId, ...(opts.others ?? [])], opts.db))) return NOTHING;
    const now = this.now();
    const key = keyOf(game, userId, now);
    const by = opts.whole ? FREE_STARTS_PER_DAY : 1;
    const starts = await addCount(this.redis, key, FREE_STARTS_PER_DAY, DAILY_KEY_TTL_SEC, by, this.deps.log);
    if (starts === null) return NOTHING;
    if (starts === 'full') throw this.refusal(game);
    const giveBack: GiveBack = async () => {
      try {
        await this.redis?.eval(GIVE_BACK_SCRIPT, 1, key, by);
      } catch (err) {
        this.deps.log?.warn({ err: err instanceof Error ? err.message : String(err) }, "the day's round could not be handed back");
      }
    };
    if (starts > by && (await this.finished(userId, now, opts.db)).has(game)) {
      await giveBack();
      throw this.refusal(game);
    }
    return giveBack;
  }

  /**
   * Starts a game on today's round of `game`: taken first, handed back when the start throws or `kept` says no new game
   * came of it (a round that was there already), and the start's own answer returned either way.
   */
  around<T>(userId: string, game: DailyPlayGame, start: () => Promise<T>, kept: (result: T) => boolean = () => true): Promise<T> {
    return this.start(userId, game, false, start, kept);
  }

  /** As `around`, for a game dealt to one phone and played there. */
  aroundTable<T>(userId: string, game: DailyPlayGame, start: () => Promise<T>): Promise<T> {
    return this.start(userId, game, true, start, () => true);
  }

  private async start<T>(userId: string, game: DailyPlayGame, whole: boolean, start: () => Promise<T>, kept: (result: T) => boolean): Promise<T> {
    const giveBack = await this.take(userId, game, { whole });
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

  /** The games `userId` began today and played to the end. */
  private async finished(userId: string, now: Date, db: Executor = this.pool): Promise<Set<DailyPlayGame>> {
    const res = await db.query<{ game: string }>(FINISHED_SQL, [userId, `${utcDay(now)}T00:00:00Z`]);
    return new Set(res.rows.map((row) => row.game).filter(isDailyPlayGame));
  }

  /** The games whose round today `userId` has played; none while Redis cannot say. */
  private async used(userId: string): Promise<DailyPlayGame[]> {
    if (!this.redis) return [];
    const now = this.now();
    let starts: number[];
    try {
      const keys = DAILY_PLAY_GAMES.map((game) => keyOf(game, userId, now));
      starts = ((await this.redis.eval(READ_SCRIPT, keys.length, ...keys)) as Array<string | null>).map(Number);
    } catch (err) {
      this.deps.log?.warn({ err: err instanceof Error ? err.message : String(err) }, "the day's rounds unavailable");
      return [];
    }
    const begun = starts.some((n) => n > 0 && n < FREE_STARTS_PER_DAY);
    const finished = begun ? await this.finished(userId, now) : new Set<DailyPlayGame>();
    return DAILY_PLAY_GAMES.filter((game, i) => starts[i]! >= FREE_STARTS_PER_DAY || (starts[i]! > 0 && finished.has(game)));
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
