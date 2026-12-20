/**
 * A game played out with other people counts as the player's learning day, as a solo round does, so an evening of
 * online games keeps a streak and the reminders treat it as a day learned (docs/notifications.md).
 */
import type pg from 'pg';
import type { DailyGoalService } from '../goals/service.js';
import type { StreakService } from './service.js';
import { safeTimeZone } from './streak-logic.js';

export interface GameDayDeps {
  streaks: StreakService;
  goals: DailyGoalService;
}

/**
 * Counts today for each player, on their own calendar, in the transaction that finished the game. Each behind its own
 * savepoint: one player's day that cannot be written must not hold back everyone's results.
 */
export async function countGameDay(
  deps: GameDayDeps,
  client: pg.PoolClient,
  userIds: readonly string[],
  now: Date,
  log?: { warn: (obj: unknown, msg: string) => void },
): Promise<void> {
  for (const userId of new Set(userIds)) {
    await client.query('SAVEPOINT game_day');
    try {
      const user = await client.query<{ timezone: string | null }>(`SELECT timezone FROM users WHERE id = $1`, [userId]);
      const tz = safeTimeZone(user.rows[0]?.timezone);
      await deps.streaks.recordActivity(userId, tz, now, client, 'game');
      await deps.goals.evaluate(client, userId, tz, now);
      await client.query('RELEASE SAVEPOINT game_day');
    } catch (err) {
      await client.query('ROLLBACK TO SAVEPOINT game_day');
      log?.warn({ err, userId }, 'a game day was not counted');
    }
  }
}
