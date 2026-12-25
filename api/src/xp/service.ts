import type pg from 'pg';
import { leagueSeasonOf, seasonStartsAt } from '@kurda/shared';
import { countedXp, countedXpSql, GAME_XP_SOURCES } from './rules.js';

// the rules live in rules.ts; re-exported for the callers that always read them here
export {
  ACCURACY_BONUS_XP,
  BASE_LESSON_XP,
  REPEAT_XP_FACTOR,
  lessonCompletionXp,
} from './rules.js';

/** Executor: a pool or a client, so awards can join a caller's transaction. */
type Executor = Pick<pg.Pool, 'query'>;

export interface XpAward {
  userId: string;
  source: string;
  amount: number;
  /** Ties the award to an event; (source, ref_id) is unique → award-once. */
  refId?: string;
}

/** What one award came to: earned in full, and what of it counts for the league. */
export interface AwardedXp {
  userId: string;
  source: string;
  amount: number;
  counted: number;
  refId?: string;
}

export class XpService {
  constructor(
    private readonly pool: pg.Pool,
    /** Fires after a real, non-duplicate award, such as joining the weekly league. */
    private readonly afterAward?: (award: AwardedXp) => void,
  ) {}

  /**
   * Appends an XP ledger row and brings the totals on `users` up to date in one step (all their XP, and the season's
   * league-counted XP), idempotent per (source, ref_id) when refId is given (a duplicate awards 0). Pass `executor` to run in an existing transaction. The row also records the league-counted XP
   * (rules.ts) from the learner's earlier XP that day; their user row is locked first, so concurrent awards are counted
   * in turn and cannot both find the cap untouched. The lock is FOR NO KEY UPDATE, the strength every award already took,
   * since a stronger one would wait on every transaction inserting a row that references the user.
   */
  async award(input: XpAward, executor: Executor = this.pool): Promise<number> {
    if (!Number.isInteger(input.amount) || input.amount <= 0) return 0;
    let result: AwardedXp | null;
    if (executor === this.pool) {
      // on its own: a transaction of its own, so the lock means something
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        result = await this.insert(input, client);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    } else {
      result = await this.insert(input, executor);
    }
    if (!result) return 0;
    // best-effort side effect; never affects the awarded amount
    this.afterAward?.(result);
    return result.amount;
  }

  private async insert(input: XpAward, db: Executor): Promise<AwardedXp | null> {
    await db.query(`SELECT 1 FROM users WHERE id = $1 FOR NO KEY UPDATE`, [input.userId]);
    // The season's total is read from the ledger rather than added to, so it starts itself afresh with a season.
    const season = leagueSeasonOf(new Date());
    const before = await db.query<{ game: number; other: number; season: number }>(
      `SELECT COALESCE(SUM(l.amount) FILTER (WHERE l.source = ANY($2::text[]) AND l.created_at >= today.start), 0)::int AS game,
              COALESCE(SUM(l.amount) FILTER (WHERE NOT (l.source = ANY($2::text[])) AND l.created_at >= today.start), 0)::int AS other,
              COALESCE(SUM(${countedXpSql('l')}), 0)::int AS season
         FROM xp_ledger l, (SELECT date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS start) today
        WHERE l.user_id = $1 AND l.amount > 0 AND l.created_at >= $3`,
      [input.userId, GAME_XP_SOURCES, seasonStartsAt(season)],
    );
    const counted = countedXp(input.source, input.amount, {
      gameToday: before.rows[0]?.game ?? 0,
      otherToday: before.rows[0]?.other ?? 0,
    });
    // the ledger row and the totals in one statement: the totals move only when the row went in
    const inserted = await db.query<{ amount: number }>(
      `WITH ins AS (
         INSERT INTO xp_ledger (user_id, source, amount, ref_id, counted)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (source, ref_id) DO NOTHING
         RETURNING user_id, amount
       )
       UPDATE users u SET xp = u.xp + ins.amount, season_xp = $6, xp_season = $7 FROM ins WHERE u.id = ins.user_id
       RETURNING ins.amount`,
      [input.userId, input.source, input.amount, input.refId ?? null, counted, (before.rows[0]?.season ?? 0) + counted, season],
    );
    if ((inserted.rowCount ?? 0) === 0) return null;
    return { userId: input.userId, source: input.source, amount: input.amount, counted, refId: input.refId };
  }

  async total(userId: string): Promise<number> {
    const row = await this.pool.query<{ xp: number }>(`SELECT xp FROM users WHERE id = $1`, [userId]);
    return row.rows[0]?.xp ?? 0;
  }

  /** XP earned on/after a timestamp — feeds weekly leagues/leaderboards. */
  async earnedSince(userId: string, since: Date): Promise<number> {
    const row = await this.pool.query<{ sum: string | null }>(
      `SELECT COALESCE(SUM(amount), 0)::text sum FROM xp_ledger
       WHERE user_id = $1 AND created_at >= $2`,
      [userId, since],
    );
    return Number(row.rows[0]?.sum ?? 0);
  }

  /** Audit invariant: users.xp equals the ledger sum. */
  async verifyConsistency(userId: string): Promise<boolean> {
    const row = await this.pool.query<{ ledger: string | null; cached: number | null }>(
      `SELECT
         (SELECT COALESCE(SUM(amount),0) FROM xp_ledger WHERE user_id=$1) AS ledger,
         (SELECT xp FROM users WHERE id=$1) AS cached`,
      [userId],
    );
    const r = row.rows[0]!;
    return Number(r.ledger ?? 0) === (r.cached ?? 0);
  }
}
