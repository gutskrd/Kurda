import type pg from 'pg';
import type { Notification } from '../push/service.js';
import { dueReminder, reminderMessage, type ReminderKind } from './streak-reminder.js';
import { notKnownAdultSql } from '../users/age.js';
import { deleteInBatches } from '../db/batches.js';

/** Days the send log keeps a row: only a learner's local today gates a send, and that is at most a day either side of UTC's. */
export const REMINDER_LOG_KEPT_DAYS = 3;

/** Deletes send-log rows older than REMINDER_LOG_KEPT_DAYS, a batch per statement; idempotent, so any instance may run it daily. */
export function pruneReminderLog(db: Pick<pg.Pool, 'query'>): Promise<number> {
  return deleteInBatches(db, 'streak_reminders_sent', `sent_on < (now() AT TIME ZONE 'UTC')::date - $1::int`, [REMINDER_LOG_KEPT_DAYS]);
}

/** Queues a run's pushes, all in one call — injected so the service doesn't know the queue. */
export interface ReminderEnqueuer {
  enqueue(reminders: ReadonlyArray<{ userId: string; notification: Notification }>): Promise<void>;
}

interface CandidateRow {
  user_id: string;
  current_streak: number;
  practiced_today: boolean;
  local_hour: number;
  local_today: string;
  /** the zone the local hour and date are read in, which the usual hour is read in too */
  zone: string;
  /** the language the account chose; the reminder is written in it */
  locale: string | null;
}

/** A learner's usual practice hour, as worked out on one local day in one zone. */
interface UsualHour {
  day: string;
  zone: string;
  hour: number | null;
}

/**
 * Personalized streak reminders, run hourly. For every user with a live streak it takes their local hour and date
 * and their usual practice hour (the mode of their XP activity) and sends what is due: a reminder at the practice hour
 * (19:00 by default), and a last-chance nudge at 22:00 for streaks of 7 or more. The send log makes it idempotent.
 * Nobody who practised today, turned reminders off (minors have them off until they choose), or is awaiting deletion
 * is reminded.
 *
 * The usual hour reads 90 days of a learner's XP, so it is worked out at the first run of each local day and kept in
 * memory for the day's other runs: someone still waiting on a reminder has not practised that day, so it stands.
 */
export class StreakReminderService {
  /** Usual hours by user, for the learners the last run found waiting; rebuilt from each run's candidates. */
  private usual = new Map<string, UsualHour>();

  constructor(
    private readonly pool: pg.Pool,
    private readonly enqueuer: ReminderEnqueuer,
  ) {}

  /** Evaluates all live-streak users at `now` and returns how many reminders were sent. */
  async runHourly(now: Date = new Date()): Promise<number> {
    const res = await this.pool.query<CandidateRow>(
      `SELECT
         s.user_id,
         s.current_streak,
         u.locale,
         tz.zone,
         (s.last_active_on = ($1::timestamptz AT TIME ZONE tz.zone)::date) AS practiced_today,
         EXTRACT(HOUR FROM ($1::timestamptz AT TIME ZONE tz.zone))::int AS local_hour,
         (($1::timestamptz AT TIME ZONE tz.zone)::date)::text AS local_today
       FROM user_streaks s
       JOIN users u ON u.id = s.user_id
       -- One statement serves every learner, so one zone Postgres does not
       -- know would fail the whole run and nobody would be reminded: such a
       -- zone reads as UTC here instead (as badges/measures.ts reads it).
       LEFT JOIN pg_timezone_names known ON known.name = u.timezone
       CROSS JOIN LATERAL (SELECT COALESCE(known.name, 'UTC') AS zone) tz
       LEFT JOIN notification_prefs p ON p.user_id = s.user_id
       WHERE s.current_streak >= 1 AND s.last_active_on IS NOT NULL
         -- Not practised today, and the run still alive: missed days are settled only when the learner is next
         -- seen, so a stored streak can have ended already. It lives while the missed days fit the freezes held
         -- (settle, in streaks/streak-logic.ts).
         AND s.last_active_on < ($1::timestamptz AT TIME ZONE tz.zone)::date
         AND ($1::timestamptz AT TIME ZONE tz.zone)::date - s.last_active_on <= 1 + s.freezes
         -- an account on its way to deletion is not coaxed back to a streak it
         -- asked to have erased (signing in again cancels the deletion, and the
         -- reminders come back with it); nor is one already closed
         AND u.deletion_requested_at IS NULL AND u.deleted_at IS NULL
         -- reminders turned off, or never turned on by a minor (off by default
         -- for them, read from age now, and for an account whose age is not on
         -- record yet): nothing to queue
         AND COALESCE(p.streak, NOT ${notKnownAdultSql('u')})`,
      [now.toISOString()],
    );

    const usual = await this.usualHours(res.rows, now);
    const due: Array<{ row: CandidateRow; kind: ReminderKind }> = [];
    for (const row of res.rows) {
      const kind = dueReminder({
        currentStreak: row.current_streak,
        practicedToday: row.practiced_today,
        localHour: row.local_hour,
        historicalHour: usual.get(row.user_id)?.hour ?? null,
      });
      if (kind) due.push({ row, kind });
    }
    const fresh = await this.markSent(due.map(({ row, kind }) => ({ userId: row.user_id, localDate: row.local_today, kind })));

    const reminders = due
      .filter(({ row, kind }) => fresh.has(`${row.user_id}|${row.local_today}|${kind}`))
      .map(({ row, kind }) => ({
        userId: row.user_id,
        notification: { category: 'streak' as const, ...reminderMessage(kind, row.current_streak, row.locale) },
      }));
    if (reminders.length > 0) await this.enqueuer.enqueue(reminders);
    return reminders.length;
  }

  /**
   * Each candidate's usual practice hour: kept from an earlier run on the same local day in the same zone, otherwise read
   * from their last 90 days of XP, every missing one in one statement.
   */
  private async usualHours(rows: readonly CandidateRow[], now: Date): Promise<Map<string, UsualHour>> {
    const kept = new Map<string, UsualHour>();
    const missing: CandidateRow[] = [];
    for (const row of rows) {
      const held = this.usual.get(row.user_id);
      if (held && held.day === row.local_today && held.zone === row.zone) kept.set(row.user_id, held);
      else missing.push(row);
    }
    if (missing.length > 0) {
      const res = await this.pool.query<{ user_id: string; hour: number | null }>(
        `SELECT c.user_id,
                (SELECT mode() WITHIN GROUP (ORDER BY EXTRACT(HOUR FROM x.created_at AT TIME ZONE c.zone)::int)
                   FROM xp_ledger x WHERE x.user_id = c.user_id AND x.created_at > $1::timestamptz - interval '90 days') AS hour
           FROM unnest($2::uuid[], $3::text[]) AS c(user_id, zone)`,
        [now.toISOString(), missing.map((r) => r.user_id), missing.map((r) => r.zone)],
      );
      const hours = new Map(res.rows.map((r) => [r.user_id, r.hour]));
      for (const row of missing) kept.set(row.user_id, { day: row.local_today, zone: row.zone, hour: hours.get(row.user_id) ?? null });
    }
    this.usual = kept;
    return kept;
  }

  /** Records the sends in one statement and returns those not already sent today (as `user|day|kind`), the ones to send. */
  private async markSent(sends: Array<{ userId: string; localDate: string; kind: ReminderKind }>): Promise<Set<string>> {
    if (sends.length === 0) return new Set();
    const res = await this.pool.query<{ user_id: string; sent_on: string; kind: string }>(
      `INSERT INTO streak_reminders_sent (user_id, sent_on, kind)
       SELECT * FROM unnest($1::uuid[], $2::date[], $3::text[])
       ON CONFLICT DO NOTHING
       RETURNING user_id, sent_on::text AS sent_on, kind`,
      [sends.map((s) => s.userId), sends.map((s) => s.localDate), sends.map((s) => s.kind)],
    );
    return new Set(res.rows.map((r) => `${r.user_id}|${r.sent_on}|${r.kind}`));
  }
}
