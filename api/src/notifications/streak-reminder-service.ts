import type pg from 'pg';
import { ROAD_WHEN_HOUR, isRoadWhen } from '@kurda/shared';
import type { Notification } from '../push/service.js';
import {
  dueReminder,
  reminderMessage,
  reminderTemplate,
  REMINDER_PICTURES,
  REPEAT_AFTER_DAYS,
  SAVED_DAYS,
  STOP_DAY,
  WELCOME_DAYS,
  type ReminderKind,
  type TemplateRecord,
} from './streak-reminder.js';
import { heldDaySql } from '../streaks/holds.js';
import { dayDiff } from '../streaks/streak-logic.js';
import { notKnownAdultSql } from '../users/age.js';
import { deleteInBatches } from '../db/batches.js';

/**
 * Days the send log keeps a row: a week of a learner's wordings, so none repeats within REPEAT_AFTER_DAYS, and the week
 * of reminders the stop note looks back on, with a day either side for local dates against UTC's.
 */
export const REMINDER_LOG_KEPT_DAYS = REPEAT_AFTER_DAYS + 2;

/** How long after a reminder learning still counts as following it. */
export const FOLLOWED_WITHIN_HOURS = 2;

/** The kinds that remind someone to learn today; the stop note says these have ended. */
const DAILY_KINDS: ReadonlySet<string> = new Set<ReminderKind>(['primary', 'welcome', 'lapsed']);

/**
 * Adds each wording's sends whose two hours are over to its running record, with how many were followed by learning,
 * counting every send once however many instances run it. Runs daily before the log is pruned, which keeps far longer.
 */
export async function tallyReminderTemplates(db: Pick<pg.Pool, 'query'>): Promise<number> {
  const res = await db.query<{ n: number }>(
    `WITH done AS (
       UPDATE streak_reminders_sent r SET counted = true
        WHERE NOT r.counted AND r.template IS NOT NULL AND r.sent_at < now() - make_interval(hours => $1::int)
        RETURNING r.user_id, r.template, r.sent_at
     ), tally AS (
       SELECT d.template, count(*)::int AS sent,
              count(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM xp_ledger x
                 WHERE x.user_id = d.user_id AND x.created_at >= d.sent_at AND x.created_at < d.sent_at + make_interval(hours => $1::int)
              ))::int AS followed
         FROM done d GROUP BY d.template
     ), saved AS (
       INSERT INTO reminder_templates (template, sent, followed)
       SELECT template, sent, followed FROM tally
       ON CONFLICT (template) DO UPDATE
         SET sent = reminder_templates.sent + EXCLUDED.sent, followed = reminder_templates.followed + EXCLUDED.followed
       RETURNING 1
     )
     SELECT COALESCE(sum(sent), 0)::int AS n FROM tally`,
    [FOLLOWED_WITHIN_HOURS],
  );
  return res.rows[0]?.n ?? 0;
}

/**
 * Deletes send-log rows older than REMINDER_LOG_KEPT_DAYS, a batch per statement, after adding them to the wordings'
 * record; idempotent, so any instance may run it daily.
 */
export async function pruneReminderLog(db: Pick<pg.Pool, 'query'>): Promise<number> {
  await tallyReminderTemplates(db);
  return deleteInBatches(db, 'streak_reminders_sent', `sent_on < (now() AT TIME ZONE 'UTC')::date - $1::int`, [REMINDER_LOG_KEPT_DAYS]);
}

/** Queues a run's pushes, all in one call — injected so the service doesn't know the queue. */
export interface ReminderEnqueuer {
  enqueue(reminders: ReadonlyArray<{ userId: string; notification: Notification }>): Promise<void>;
}

/**
 * The longest gap whose rest days and break are counted: a month's break with the rest days and freezes around it fits,
 * and a longer gap always has more missed days than any freezes held.
 */
const HELD_SPAN = 45;

interface CandidateRow {
  user_id: string;
  current_streak: number;
  freezes: number;
  /** the stored streak still holds today */
  live: boolean;
  /** known to be 18 or over */
  adult: boolean;
  /** has ever learned or played */
  started: boolean;
  /** local days since they last learned or played, or since sign-up if they never began */
  away: number;
  /** rest days and days of a break among the days since the streak last counted, today left out */
  held_away: number;
  /** local days since sign-up */
  joined_days: number;
  local_hour: number;
  local_today: string;
  /** the zone the local hour and date are read in, which the usual hour is read in too */
  zone: string;
  /** the language the account chose; the reminder is written in it */
  locale: string | null;
  /** when in the day they planned to learn, with their road */
  road_when: string | null;
}

/** The wordings one learner heard lately with the last day of each, and the days a daily reminder went. */
interface Heard {
  templates: Map<string, string>;
  remindedOn: string[];
}

/** A learner's usual practice hour, as worked out on one local day in one zone. */
interface UsualHour {
  day: string;
  zone: string;
  hour: number | null;
}

/**
 * Personalized learning reminders, run hourly. For every learner who could be due one it takes their local hour and
 * date and their usual practice hour (the mode of their XP activity) and sends what is due (streak-reminder.ts): a
 * reminder at the practice hour (19:00 by default) while a streak lives, a 21:00 nudge for a long streak no freeze
 * would keep, a welcome on the first days for someone who has not begun, and for adults after a lapse a week of gentle
 * reminders, one note that they stop, and two "your place is saved" notes. The send log makes it idempotent and
 * records each send's wording, so none repeats within a week. Nobody who learned today, turned reminders off (minors
 * have them off until they choose), has no signed-in phone, or is awaiting deletion is reminded.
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
    private readonly random: () => number = Math.random,
  ) {}

  /** Evaluates everyone who could be due a reminder at `now` and returns how many reminders were sent. */
  async runHourly(now: Date = new Date()): Promise<number> {
    const res = await this.pool.query<CandidateRow>(
      `SELECT
         u.id AS user_id,
         COALESCE(s.current_streak, 0) AS current_streak,
         COALESCE(s.freezes, 0) AS freezes,
         f.live, f.adult,
         a.last_seen IS NOT NULL AS started,
         d.today - COALESCE(a.last_seen, d.joined) AS away,
         h.held_away,
         d.today - d.joined AS joined_days,
         u.locale,
         u.road_when,
         tz.zone,
         EXTRACT(HOUR FROM ($1::timestamptz AT TIME ZONE tz.zone))::int AS local_hour,
         d.today::text AS local_today
       FROM users u
       LEFT JOIN user_streaks s ON s.user_id = u.id
       -- One statement serves every learner, so one zone Postgres does not
       -- know would fail the whole run and nobody would be reminded: such a
       -- zone reads as UTC here instead (as badges/measures.ts reads it).
       LEFT JOIN pg_timezone_names known ON known.name = u.timezone
       CROSS JOIN LATERAL (SELECT COALESCE(known.name, 'UTC') AS zone) tz
       CROSS JOIN LATERAL (SELECT ($1::timestamptz AT TIME ZONE tz.zone)::date AS today, (u.created_at AT TIME ZONE tz.zone)::date AS joined) d
       -- the last day they learned or played; a game round keeps a streak too, so it is not a lapse
       CROSS JOIN LATERAL (SELECT GREATEST(s.last_active_on, s.last_learned_on) AS last_seen) a
       -- Rest days and days of a break since the streak last counted are not missed. Counted only for a live-looking
       -- streak of someone who chose any, and over at most HELD_SPAN days, since no longer gap can be held. The series has
       -- fixed bounds so the planner sizes it truly, and OFFSET 0 counts once per learner for every use below.
       CROSS JOIN LATERAL (SELECT CASE
         WHEN COALESCE(s.current_streak, 0) >= 1 AND d.today - s.last_active_on BETWEEN 2 AND ${HELD_SPAN}
              AND EXISTS (SELECT 1 FROM streak_holds h0 WHERE h0.user_id = u.id)
         THEN (SELECT count(*)::int FROM generate_series(1, ${HELD_SPAN - 1}) g(n)
                WHERE g.n < d.today - s.last_active_on AND ${heldDaySql('u.id', '(s.last_active_on + g.n)')})
         ELSE 0 END AS held_away OFFSET 0) h
       -- Missed days are settled only when the learner is next seen, so a stored streak can have ended already. It
       -- lives while the missed days, held ones left out, fit the freezes held (settle, in streaks/streak-logic.ts).
       CROSS JOIN LATERAL (SELECT
         COALESCE(s.current_streak >= 1 AND s.last_active_on IS NOT NULL AND d.today - s.last_active_on - h.held_away <= 1 + s.freezes, false) AS live,
         NOT ${notKnownAdultSql('u')} AS adult) f
       LEFT JOIN notification_prefs p ON p.user_id = u.id
       WHERE d.today - COALESCE(a.last_seen, d.joined) BETWEEN 1 AND $2::int
         -- someone with a live streak, someone in their first days who has not begun, or an adult in the weeks after a lapse
         AND (f.live
              OR (a.last_seen IS NULL AND d.today - d.joined BETWEEN 1 AND $3::int)
              OR (a.last_seen IS NOT NULL AND f.adult AND (d.today - a.last_seen <= $4::int OR d.today - a.last_seen = ANY($5::int[]))))
         -- nobody is reminded on their rest day or during a break they planned
         AND NOT ${heldDaySql('u.id', 'd.today')}
         -- an account on its way to deletion is not coaxed back to a streak it
         -- asked to have erased (signing in again cancels the deletion, and the
         -- reminders come back with it); nor is one already closed
         AND u.deletion_requested_at IS NULL AND u.deleted_at IS NULL
         -- reminders turned off, or never turned on by a minor (off by default
         -- for them, read from age now, and for an account whose age is not on
         -- record yet): nothing to queue
         AND COALESCE(p.streak, f.adult)
         -- a reminder only reaches a phone signed in to the account; without one there is nobody to remind, and a
         -- send that cannot arrive would count against its wording
         AND EXISTS (SELECT 1 FROM device_tokens dt
                      JOIN refresh_tokens rt ON rt.family_id = dt.family_id AND rt.user_id = dt.user_id
                     WHERE dt.user_id = u.id AND rt.revoked_at IS NULL AND rt.expires_at > now())`,
      [now.toISOString(), Math.max(...SAVED_DAYS), WELCOME_DAYS, STOP_DAY, SAVED_DAYS],
    );

    const usual = await this.usualHours(res.rows, now);
    const due: Array<{ row: CandidateRow; kind: ReminderKind }> = [];
    for (const row of res.rows) {
      const kind = dueReminder({
        adult: row.adult,
        streakAlive: row.live,
        currentStreak: row.current_streak,
        freezes: row.freezes,
        started: row.started,
        daysAway: row.away,
        heldDays: row.held_away,
        accountDays: row.joined_days,
        localHour: row.local_hour,
        historicalHour: usual.get(row.user_id)?.hour ?? null,
        plannedHour: isRoadWhen(row.road_when) ? ROAD_WHEN_HOUR[row.road_when] : null,
      });
      if (kind) due.push({ row, kind });
    }
    if (due.length === 0) return 0;

    const { heard, record } = await this.recentWords(due.map(({ row }) => row.user_id), now);
    const sends = due.flatMap(({ row, kind }) => {
      const mine = heard.get(row.user_id);
      // the note that reminders stop is honest only if they were being reminded: someone who had turned them on lately
      if (kind === 'stop' && !mine?.remindedOn.some((day) => dayDiff(day, row.local_today) < STOP_DAY)) return [];
      const moment = { kind, adult: row.adult, streak: row.current_streak, today: row.local_today, hour: row.local_hour };
      const template = reminderTemplate(moment, mine?.templates ?? new Map(), record, this.random);
      return [{ row, kind, template }];
    });
    const fresh = await this.markSent(sends.map(({ row, kind, template }) => ({ userId: row.user_id, localDate: row.local_today, kind, template })));

    const reminders = sends
      .filter(({ row, kind }) => fresh.has(`${row.user_id}|${row.local_today}|${kind}`))
      .map(({ row, template }) => ({
        userId: row.user_id,
        notification: {
          category: 'streak' as const,
          ...reminderMessage(template, row.current_streak, row.locale),
          ...(REMINDER_PICTURES.has(template) ? { data: { picture: REMINDER_PICTURES.get(template)! } } : {}),
        },
      }));
    if (reminders.length > 0) await this.enqueuer.enqueue(reminders);
    return reminders.length;
  }

  /**
   * What the due learners heard lately, from the send log: the wordings with the last day each was used, and the days
   * a daily reminder went; and every wording's record of being followed. Two statements for the whole run.
   */
  private async recentWords(userIds: string[], now: Date): Promise<{ heard: Map<string, Heard>; record: Map<string, TemplateRecord> }> {
    const [log, stats] = await Promise.all([
      this.pool.query<{ user_id: string; kind: string; template: string | null; last: string }>(
        `SELECT user_id, kind, template, max(sent_on)::text AS last
           FROM streak_reminders_sent
          WHERE user_id = ANY($1::uuid[]) AND sent_on >= ($3::timestamptz AT TIME ZONE 'UTC')::date - $2::int
          GROUP BY user_id, kind, template`,
        [userIds, REMINDER_LOG_KEPT_DAYS, now.toISOString()],
      ),
      this.pool.query<{ template: string; sent: number; followed: number }>(`SELECT template, sent, followed FROM reminder_templates`),
    ]);
    const heard = new Map<string, Heard>();
    for (const r of log.rows) {
      const mine = heard.get(r.user_id) ?? { templates: new Map<string, string>(), remindedOn: [] };
      if (r.template !== null && (mine.templates.get(r.template) ?? '') < r.last) mine.templates.set(r.template, r.last);
      if (DAILY_KINDS.has(r.kind)) mine.remindedOn.push(r.last);
      heard.set(r.user_id, mine);
    }
    return { heard, record: new Map(stats.rows.map((r) => [r.template, { sent: r.sent, followed: r.followed }])) };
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
  private async markSent(sends: Array<{ userId: string; localDate: string; kind: ReminderKind; template: string }>): Promise<Set<string>> {
    if (sends.length === 0) return new Set();
    const res = await this.pool.query<{ user_id: string; sent_on: string; kind: string }>(
      `INSERT INTO streak_reminders_sent (user_id, sent_on, kind, template)
       SELECT * FROM unnest($1::uuid[], $2::date[], $3::text[], $4::text[])
       ON CONFLICT DO NOTHING
       RETURNING user_id, sent_on::text AS sent_on, kind`,
      [sends.map((s) => s.userId), sends.map((s) => s.localDate), sends.map((s) => s.kind), sends.map((s) => s.template)],
    );
    return new Set(res.rows.map((r) => `${r.user_id}|${r.sent_on}|${r.kind}`));
  }
}
