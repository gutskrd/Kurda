/**
 * A learner's rest day and planned breaks (shared streak-holds.ts): reading the rules, as rows or as a SQL test for one
 * day, and changing them. A changed rest day replaces the rule in force from the day the shared rules allow, so past
 * days keep the rules that held then; a break begins tomorrow at the earliest. Changes take a per-learner lock, so two
 * at once cannot plan two breaks.
 */
import type pg from 'pg';
import { breakRefusal, currentBreak, restStartsOn, streakHoldsView, type BreakRefusal, type StreakHold, type StreakHolds } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { localDate, safeTimeZone } from './streak-logic.js';

type Executor = Pick<pg.Pool, 'query'>;

/** How long the rows read stay relevant: the year the breaks' days are counted over, with room. */
const KEPT_DAYS = 400;

/**
 * SQL: whether `day` (a date expression) is a rest day or a day of a break for `user` (a uuid expression), as the
 * shared `isHeld` says. Weekdays count from Sunday, as JavaScript's do.
 */
export function heldDaySql(user: string, day: string): string {
  return `EXISTS (SELECT 1 FROM streak_holds h
                   WHERE h.user_id = ${user} AND h.starts_on <= ${day} AND (h.ends_on IS NULL OR h.ends_on >= ${day})
                     AND (h.weekday IS NULL OR h.weekday = EXTRACT(DOW FROM ${day})::int))`;
}

/**
 * SQL for a statement's select list: the learner's rules as JSON, those that can still hold a day after `since` (a
 * date expression) or count toward the year's breaks.
 */
export function holdsJsonSql(user: string, since: string): string {
  return `(SELECT COALESCE(json_agg(json_build_object('kind', h.kind, 'weekday', h.weekday, 'startsOn', h.starts_on::text, 'endsOn', h.ends_on::text)
                                    ORDER BY h.starts_on), '[]'::json)
             FROM streak_holds h
            WHERE h.user_id = ${user} AND (h.ends_on IS NULL OR h.ends_on >= LEAST(${since}, CURRENT_DATE - ${KEPT_DAYS})))`;
}

/** The learner's rules that matter from `since` on (or the last year, if that is earlier). */
export async function loadHolds(db: Executor, userId: string, since: string | null = null): Promise<StreakHold[]> {
  const res = await db.query<{ holds: StreakHold[] }>(`SELECT ${holdsJsonSql('$1::uuid', `COALESCE($2::date, CURRENT_DATE)`)} AS holds`, [userId, since]);
  return res.rows[0]?.holds ?? [];
}

const REFUSALS: Record<BreakRefusal, string> = {
  order: 'a break ends on or after the day it begins',
  too_soon: 'a break begins tomorrow at the earliest',
  too_far: 'a break begins within the next 90 days',
  too_long: 'a break lasts at most 30 days',
  overlap: 'there is already a break planned or under way',
  year: 'that is more days of breaks than are left this year',
};

/** Changes to the rest day and breaks, each answered with what the apps then show. */
export class StreakHoldsService {
  constructor(private readonly pool: pg.Pool) {}

  /** Runs `work` in a transaction holding the learner's lock for these rules, with their today. */
  private async locked<T>(userId: string, now: Date, work: (tx: pg.PoolClient, today: string) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('streak_holds:' || $1::text))`, [userId]);
      const tz = await client.query<{ timezone: string | null }>(`SELECT timezone FROM users WHERE id = $1`, [userId]);
      const out = await work(client, localDate(now, safeTimeZone(tz.rows[0]?.timezone)));
      await client.query('COMMIT');
      return out;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Sets the weekly rest day (0 Sunday to 6 Saturday), or takes it away with null. The rule in force ends today, so today
   * keeps it; one that has not begun is dropped; the new one begins as `restStartsOn` allows. Choosing the day already
   * chosen changes nothing.
   */
  async setRestDay(userId: string, weekday: number | null, now: Date = new Date()): Promise<StreakHolds> {
    return this.locked(userId, now, async (tx, today) => {
      const holds = await loadHolds(tx, userId);
      const open = holds.find((h) => h.kind === 'rest' && h.endsOn === null) ?? null;
      if (open?.weekday === weekday || (open === null && weekday === null)) return streakHoldsView(holds, today);
      await tx.query(`DELETE FROM streak_holds WHERE user_id = $1 AND kind = 'rest' AND starts_on > $2::date`, [userId, today]);
      await tx.query(`UPDATE streak_holds SET ends_on = $2::date WHERE user_id = $1 AND kind = 'rest' AND ends_on IS NULL`, [userId, today]);
      if (weekday !== null) {
        const from = restStartsOn(await loadHolds(tx, userId), today);
        await tx.query(`INSERT INTO streak_holds (user_id, kind, weekday, starts_on) VALUES ($1, 'rest', $2, $3::date)`, [userId, weekday, from]);
      }
      return streakHoldsView(await loadHolds(tx, userId), today);
    });
  }

  /** Plans a break from `from` to `until`, both included; refused with BREAK_REFUSED (409) and the shared reason. */
  async planBreak(userId: string, from: string, until: string, now: Date = new Date()): Promise<StreakHolds> {
    return this.locked(userId, now, async (tx, today) => {
      const holds = await loadHolds(tx, userId);
      const refusal = breakRefusal(holds, from, until, today);
      if (refusal) throw new AppError('BREAK_REFUSED', 409, REFUSALS[refusal], { reason: refusal });
      await tx.query(`INSERT INTO streak_holds (user_id, kind, starts_on, ends_on) VALUES ($1, 'break', $2::date, $3::date)`, [userId, from, until]);
      return streakHoldsView(await loadHolds(tx, userId), today);
    });
  }

  /**
   * Ends the break planned or under way: one still to come is dropped, one under way ends today, so today stays part of
   * it and the days not taken count no more toward the year's. Nothing to end changes nothing.
   */
  async endBreak(userId: string, now: Date = new Date()): Promise<StreakHolds> {
    return this.locked(userId, now, async (tx, today) => {
      const pause = currentBreak(await loadHolds(tx, userId), today);
      if (pause && pause.startsOn > today) {
        await tx.query(`DELETE FROM streak_holds WHERE user_id = $1 AND kind = 'break' AND starts_on = $2::date`, [userId, pause.startsOn]);
      } else if (pause) {
        await tx.query(`UPDATE streak_holds SET ends_on = $3::date WHERE user_id = $1 AND kind = 'break' AND starts_on = $2::date`, [userId, pause.startsOn, today]);
      }
      return streakHoldsView(await loadHolds(tx, userId), today);
    });
  }
}
