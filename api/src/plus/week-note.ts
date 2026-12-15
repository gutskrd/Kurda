import type pg from 'pg';
import type { Notification } from '../push/service.js';
import { recordNotifications } from '../notifications/inbox-service.js';

/**
 * The one note about Hevalo+ a learner may ever get: after their first streak of a week, it says what members get for
 * keeping a streak, and that lessons stay free. Only a known adult who is not a member hears it, only while Hevalo+ is
 * sold, in the notifications list alone (no push, no email), and at most once an account.
 */

/** The streak that earns the note. */
export const PLUS_WEEK_NOTE_DAYS = 7;

/** The note goes out while the streak is still in its second week, so a long-kept streak is not told about it late. */
export function plusWeekNoteDue(streak: number): boolean {
  return streak >= PLUS_WEEK_NOTE_DAYS && streak < PLUS_WEEK_NOTE_DAYS * 2;
}

/** In English like every notice, with `kind` for the apps to word it and open the Hevalo+ page from it. */
export function plusWeekNotice(): Notification {
  return {
    category: 'streak',
    title: 'Seven days in a row',
    body: 'A whole week of Kurdish, well done. So a busy week won’t break your streak, Hevalo+ members can hold two freezes and bring back a lost streak free once a month. Every lesson stays free either way.',
    data: { kind: 'plus_week' },
  };
}

/**
 * Gives the note unless it was given before: the day is written on the learner's streak first, so two visits at once
 * give it once, and a note deleted from the list is not given again. Answers whether it was given now.
 */
export async function givePlusWeekNote(pool: pg.Pool, userId: string, today: string): Promise<boolean> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const noted = await client.query(`UPDATE user_streaks SET plus_noted_on = $2::date WHERE user_id = $1 AND plus_noted_on IS NULL`, [userId, today]);
    const given = (noted.rowCount ?? 0) > 0;
    if (given) await recordNotifications(client, [{ userId, notification: plusWeekNotice() }]);
    await client.query('COMMIT');
    return given;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
