import type pg from 'pg';
import { GOAL_OPTIONS, isGoalOption, type DailyGoalStatus, type GoalOption } from '@kurda/shared';
import { localDate } from '../streaks/streak-logic.js';
import { AppError } from '../plugins/errors.js';

// The targets and the status are the apps' too, so they live in @kurda/shared.
export { GOAL_OPTIONS, isGoalOption, type DailyGoalStatus, type GoalOption };

export const DEFAULT_DAILY_GOAL: GoalOption = 20;

/** Executor: a pool or a client, so evaluation can join a transaction. */
type Executor = Pick<pg.Pool, 'query'>;

/** Progress toward the goal, clamped to [0, 1]. */
export function goalProgress(earnedXp: number, effectiveGoal: number): number {
  if (effectiveGoal <= 0) return 1;
  return Math.max(0, Math.min(1, earnedXp / effectiveGoal));
}

interface GoalRow {
  effective_goal: GoalOption;
  completed_at: Date | null;
  reward_granted: boolean;
}

/**
 * Daily goals. Progress is the XP earned since local midnight, and completion is credited when it crosses the day's
 * effective goal (the lowest in force). Evaluation is idempotent and can run inside the lesson transaction.
 */
export class DailyGoalService {
  constructor(private readonly pool: pg.Pool) {}

  private async currentGoal(executor: Executor, userId: string): Promise<GoalOption> {
    const res = await executor.query<{ daily_goal: GoalOption }>(
      `SELECT daily_goal FROM users WHERE id = $1`,
      [userId],
    );
    return res.rows[0]?.daily_goal ?? DEFAULT_DAILY_GOAL;
  }

  /** Seed today's row from the current goal if it doesn't exist yet. */
  private async ensureRow(
    executor: Executor,
    userId: string,
    day: string,
    seedGoal: GoalOption,
  ): Promise<GoalRow> {
    const res = await executor.query<GoalRow>(
      `INSERT INTO daily_goals (user_id, goal_date, effective_goal)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, goal_date) DO UPDATE SET effective_goal = daily_goals.effective_goal
       RETURNING effective_goal, completed_at, reward_granted`,
      [userId, day, seedGoal],
    );
    return res.rows[0]!;
  }

  /** Brings today's row up to date and credits completion once; safe to repeat and to call inside a transaction. */
  async evaluate(
    executor: Executor,
    userId: string,
    tz: string,
    now: Date = new Date(),
  ): Promise<DailyGoalStatus> {
    const day = localDate(now, tz);
    // The goal, today's row (seeded if new) and the XP earned on the learner's day in one statement, since this runs on
    // every lesson and every home-screen view. The day is a range of instants (DST-safe via AT TIME ZONE), so the
    // ledger's (user_id, created_at) index reads that day alone rather than every row the learner ever earned.
    const res = await executor.query<GoalRow & { goal: GoalOption; earned: string }>(
      `WITH current AS (
         SELECT COALESCE((SELECT daily_goal FROM users WHERE id = $1), $4::int) AS goal
       ), today AS (
         INSERT INTO daily_goals (user_id, goal_date, effective_goal)
         SELECT $1::uuid, $2::date, goal FROM current
         ON CONFLICT (user_id, goal_date) DO UPDATE SET effective_goal = daily_goals.effective_goal
         RETURNING effective_goal, completed_at, reward_granted
       )
       SELECT current.goal, today.effective_goal, today.completed_at, today.reward_granted,
              (SELECT COALESCE(SUM(amount), 0)::text FROM xp_ledger
                WHERE user_id = $1 AND created_at >= ($2::date::timestamp AT TIME ZONE $3::text)
                  AND created_at < (($2::date + 1)::timestamp AT TIME ZONE $3::text)) AS earned
         FROM current, today`,
      [userId, day, tz, DEFAULT_DAILY_GOAL],
    );
    const { goal, earned: earnedText, ...row } = res.rows[0]!;
    const earned = Number(earnedText ?? 0);

    let completedAt = row.completed_at;
    if (!completedAt && earned >= row.effective_goal) {
      const done = await executor.query<{ completed_at: Date }>(
        `UPDATE daily_goals SET completed_at = now()
         WHERE user_id = $1 AND goal_date = $2 AND completed_at IS NULL
         RETURNING completed_at`,
        [userId, day],
      );
      if ((done.rowCount ?? 0) > 0) {
        // Meeting the goal pays nothing, so reward_granted stays false.
        completedAt = done.rows[0]!.completed_at;
      }
    }

    return {
      goal,
      effectiveGoal: row.effective_goal,
      earnedXp: earned,
      progress: goalProgress(earned, row.effective_goal),
      completed: completedAt !== null,
    };
  }

  /** Read-only status for the home screen (still credits a crossed goal). */
  async status(userId: string, tz: string, now: Date = new Date()): Promise<DailyGoalStatus> {
    return this.evaluate(this.pool, userId, tz, now);
  }

  /**
   * Changes the goal. Once anything is earned today, today is judged against the lower of the old and new values, so
   * raising it never takes progress back and the new value applies fully tomorrow; before that it holds today too.
   */
  async setGoal(
    userId: string,
    tz: string,
    newGoal: number,
    now: Date = new Date(),
  ): Promise<DailyGoalStatus> {
    if (!isGoalOption(newGoal)) {
      throw new AppError('INVALID_GOAL', 400, `daily goal must be one of ${GOAL_OPTIONS.join(', ')}`);
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const status = await this.applyGoal(client, userId, tz, newGoal, now);
      await client.query('COMMIT');
      return status;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** `setGoal` inside a transaction the caller holds, so a goal set with other choices (the learner's road) lands with them. */
  async applyGoal(client: Executor, userId: string, tz: string, newGoal: GoalOption, now: Date = new Date()): Promise<DailyGoalStatus> {
    const day = localDate(now, tz);
    const oldGoal = await this.currentGoal(client, userId);
    await this.ensureRow(client, userId, day, oldGoal);
    await client.query(`UPDATE users SET daily_goal = $2 WHERE id = $1`, [userId, newGoal]);
    // Effective today: the new value while nothing is earned today (a goal chosen before the first lesson, such as the
    // road's), else the lower of what was in force and the new value.
    await client.query(
      `UPDATE daily_goals
          SET effective_goal = CASE
                WHEN completed_at IS NULL AND NOT EXISTS (
                  SELECT 1 FROM xp_ledger WHERE user_id = $1 AND created_at >= ($2::date::timestamp AT TIME ZONE $4::text)
                     AND created_at < (($2::date + 1)::timestamp AT TIME ZONE $4::text)
                ) THEN $3
                ELSE LEAST(effective_goal, $3)
              END
        WHERE user_id = $1 AND goal_date = $2`,
      [userId, day, newGoal, tz],
    );
    return this.evaluate(client, userId, tz, now);
  }
}
