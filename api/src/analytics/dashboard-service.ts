import type pg from 'pg';
import {
  conversionRates,
  daysBefore,
  FUNNELS,
  LEARNING_DAILY,
  LEARNING_MEASURES,
  RETENTION_DAYS,
  retentionRate,
  windowStart,
  type FunnelStepRate,
  type LearningDaily,
  type LearningMeasure,
} from './dashboards.js';
import { FOLLOWED_WITHIN_HOURS } from '../notifications/streak-reminder-service.js';
import { LEARNING_XP_SOURCES } from '../xp/rules.js';
import { plusFunnel } from '../plus/funnel.js';
import type { PlusFunnelRow } from '@kurda/shared';

/**
 * Formats a pg `date` (parsed to local midnight) as YYYY-MM-DD from its local parts; `toISOString()` would shift
 * the day on a server outside UTC.
 */
function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface ActivityPoint {
  day: string;
  dau: number;
  wau: number;
  mau: number;
  /** new accounts that day — derived from users.created_at, so it backfills */
  signups: number;
}

/** One day's learning totals; a total not yet kept for that day is absent. */
export type LearningDayPoint = { day: string } & Partial<Record<LearningDaily, number>>;

export interface LearningCohort {
  cohortDay: string;
  measure: LearningMeasure;
  cohortSize: number;
  reached: number;
}

/** Who wrote on the wall between $2 and $3: published or since-removed posts and comments, never drafts. */
const WROTE_SQL = `
  SELECT author_id FROM library_posts WHERE status <> 'draft' AND created_at >= $2 AND created_at < $3
  UNION ALL SELECT author_id FROM image_posts WHERE created_at >= $2 AND created_at < $3
  UNION ALL SELECT author_id FROM library_comments WHERE created_at >= $2 AND created_at < $3
  UNION ALL SELECT author_id FROM image_comments WHERE created_at >= $2 AND created_at < $3`;

/** UTC midnight starting `day` and the next, as instants. */
function dayBounds(day: string): [string, string] {
  const start = new Date(`${day}T00:00:00.000Z`);
  return [start.toISOString(), new Date(start.getTime() + 86_400_000).toISOString()];
}

export interface RetentionPoint {
  cohortDay: string;
  dayN: number;
  cohortSize: number;
  retained: number;
  rate: number;
}

/**
 * The core dashboards. A daily job runs `refreshDay`, which writes DAU/WAU/MAU, funnel counts and retention
 * cohorts into rollup tables (counts only); the readers serve those by date range, so they are cheap and survive
 * account deletion.
 */
export class DashboardService {
  constructor(private readonly pool: pg.Pool) {}

  /** Recompute every rollup that "closes" on `day` (default: yesterday, UTC). */
  async refreshDay(day: string = daysBefore(new Date().toISOString().slice(0, 10), 1)): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // Every count that closes on `day`, in two statements: the metrics, then the retention cohorts.
      const windows = [['dau', 1], ['wau', 7], ['mau', 30]] as const;
      const steps = Object.entries(FUNNELS).flatMap(([name, list]) => list.map((step) => ({ metric: `funnel.${name}.${step}`, step })));
      await client.query(
        `INSERT INTO analytics_daily_metrics (day, metric, value)
         SELECT $1::date, m.metric, m.value FROM (
           -- Active-user counts over 1/7/30-day windows ending on the day, from
           -- the per-day activity the heartbeat records. (These used to read
           -- analytics_events, which only a client SDK writes — and none does,
           -- so the dashboard was always empty.)
           SELECT w.metric, (SELECT COUNT(DISTINCT a.user_id)::int FROM user_activity_days a
                              WHERE a.day BETWEEN w.since AND $1::date) AS value
             FROM unnest($2::text[], $3::date[]) AS w(metric, since)
           UNION ALL
           -- Signups for the day. Derived from users.created_at, so this one is
           -- retroactive — a backfill populates real history immediately.
           SELECT 'signups', (SELECT COUNT(*)::int FROM users
                               WHERE created_at >= $1::date AND created_at < ($1::date + INTERVAL '1 day'))
           UNION ALL
           -- funnel step reach for the day (distinct users who fired each step's event)
           SELECT s.metric, (SELECT COUNT(DISTINCT e.user_id)::int FROM analytics_events e
                              WHERE e.user_id IS NOT NULL AND e.day = $1::date AND e.type = s.type)
             FROM unnest($4::text[], $5::text[]) AS s(metric, type)
         ) m
         ON CONFLICT (day, metric) DO UPDATE SET value = EXCLUDED.value`,
        [
          day,
          windows.map(([metric]) => metric),
          windows.map(([, win]) => windowStart(day, win)),
          steps.map((s) => s.metric),
          steps.map((s) => s.step),
        ],
      );

      // Retention cohorts maturing on `day`, from signups and activity rows rather than client events.
      await client.query(
        `INSERT INTO analytics_retention (cohort_day, day_n, cohort_size, retained)
         SELECT c.cohort_day, c.day_n,
                (SELECT COUNT(*)::int FROM users u
                  WHERE u.created_at >= c.cohort_day AND u.created_at < (c.cohort_day + INTERVAL '1 day')),
                (SELECT COUNT(DISTINCT a.user_id)::int FROM user_activity_days a JOIN users u ON u.id = a.user_id
                  WHERE u.created_at >= c.cohort_day AND u.created_at < (c.cohort_day + INTERVAL '1 day') AND a.day = $1::date)
           FROM unnest($2::date[], $3::int[]) AS c(cohort_day, day_n)
         ON CONFLICT (cohort_day, day_n) DO UPDATE SET cohort_size = EXCLUDED.cohort_size, retained = EXCLUDED.retained`,
        [day, RETENTION_DAYS.map((n) => daysBefore(day, n)), [...RETENTION_DAYS]],
      );

      await this.refreshLearning(client, day);

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Learning, in totals, from what the server keeps to run lessons: a learning day is a UTC day with a finished lesson,
   * practice or story. The day's learners and, beside them, the people who posted or commented; reminders sent and how
   * many were followed by learning, streaks repaired and freezes used; and for everyone who started on a day, how many
   * reached each early mark that matures today. Children's profiles are never counted.
   */
  private async refreshLearning(client: pg.PoolClient, day: string): Promise<void> {
    const [start, end] = dayBounds(day);
    const sources = [...LEARNING_XP_SOURCES];
    await client.query(
      `INSERT INTO analytics_daily_metrics (day, metric, value)
       SELECT $1::date, m.metric, m.value FROM (
         SELECT 'learners' AS metric, (SELECT COUNT(DISTINCT x.user_id)::int FROM xp_ledger x JOIN users u ON u.id = x.user_id
                                        WHERE x.amount > 0 AND x.created_at >= $2 AND x.created_at < $3 AND x.source = ANY($4) AND u.kind <> 'child') AS value
         UNION ALL
         SELECT 'posters', (SELECT COUNT(DISTINCT w.author_id)::int FROM (${WROTE_SQL}) w JOIN users u ON u.id = w.author_id
                             WHERE u.kind <> 'child')
         UNION ALL
         SELECT 'repairs', (SELECT COUNT(*)::int FROM streak_repairs p JOIN users u ON u.id = p.user_id
                             WHERE p.created_at >= $2 AND p.created_at < $3 AND u.kind <> 'child')
       ) m
       ON CONFLICT (day, metric) DO UPDATE SET value = EXCLUDED.value`,
      [day, start, end, sources],
    );

    // The reminder log is kept about a week and a streak keeps only the last day a freeze was used, so these are counted
    // only while the day is recent and then left as they were; a freeze count never falls when a learner uses another.
    if (day >= daysBefore(new Date().toISOString().slice(0, 10), 2)) {
      await client.query(
        `INSERT INTO analytics_daily_metrics (day, metric, value)
         SELECT $1::date, m.metric, m.value FROM (
           SELECT 'reminders_sent' AS metric, (SELECT COUNT(*)::int FROM streak_reminders_sent r JOIN users u ON u.id = r.user_id
                                                WHERE r.sent_at >= $2 AND r.sent_at < $3 AND u.kind <> 'child') AS value
           UNION ALL
           SELECT 'reminders_followed', (SELECT COUNT(*)::int FROM streak_reminders_sent r JOIN users u ON u.id = r.user_id
                                          WHERE r.sent_at >= $2 AND r.sent_at < $3 AND u.kind <> 'child'
                                            AND EXISTS (SELECT 1 FROM xp_ledger x
                                                         WHERE x.user_id = r.user_id AND x.amount > 0 AND x.source = ANY($4)
                                                           AND x.created_at >= r.sent_at AND x.created_at < r.sent_at + make_interval(hours => $5::int)))
         ) m
         ON CONFLICT (day, metric) DO UPDATE SET value = EXCLUDED.value`,
        [day, start, end, sources, FOLLOWED_WITHIN_HOURS],
      );
      await client.query(
        `INSERT INTO analytics_daily_metrics (day, metric, value)
         SELECT $1::date, 'freezes_used', COUNT(*)::int FROM user_streaks s JOIN users u ON u.id = s.user_id
          WHERE s.freeze_used_on = $1::date AND u.kind <> 'child'
         ON CONFLICT (day, metric) DO UPDATE SET value = GREATEST(analytics_daily_metrics.value, EXCLUDED.value)`,
        [day],
      );
    }

    await client.query(
      `INSERT INTO analytics_learning (cohort_day, measure, cohort_size, reached)
       SELECT c.cohort_day, c.measure, COUNT(u.id)::int,
              COUNT(u.id) FILTER (WHERE (
                SELECT COUNT(DISTINCT (x.created_at AT TIME ZONE 'UTC')::date) FROM xp_ledger x
                 WHERE x.user_id = u.id AND x.amount > 0 AND x.source = ANY($5)
                   AND x.created_at >= ((c.cohort_day + c.from_n)::timestamp AT TIME ZONE 'UTC')
                   AND x.created_at < ((c.cohort_day + c.to_n + 1)::timestamp AT TIME ZONE 'UTC')
              ) >= c.need)::int
         FROM (SELECT m.measure, m.from_n, m.to_n, m.need, $6::date - m.to_n AS cohort_day
                 FROM unnest($1::text[], $2::int[], $3::int[], $4::int[]) AS m(measure, from_n, to_n, need)) c
         LEFT JOIN users u ON u.created_at >= (c.cohort_day::timestamp AT TIME ZONE 'UTC')
                          AND u.created_at < ((c.cohort_day + 1)::timestamp AT TIME ZONE 'UTC') AND u.kind <> 'child'
        GROUP BY c.cohort_day, c.measure
       ON CONFLICT (cohort_day, measure) DO UPDATE SET cohort_size = EXCLUDED.cohort_size, reached = EXCLUDED.reached`,
      [
        LEARNING_MEASURES.map((m) => m.measure),
        LEARNING_MEASURES.map((m) => m.first),
        LEARNING_MEASURES.map((m) => m.last),
        LEARNING_MEASURES.map((m) => m.need),
        sources,
        day,
      ],
    );
  }

  /** The learning totals per day, and every start day's early marks, over a range. */
  async learning(from: string, to: string): Promise<{ days: LearningDayPoint[]; cohorts: LearningCohort[] }> {
    const [daily, cohorts] = await Promise.all([
      this.pool.query<{ day: Date; metric: LearningDaily; value: number }>(
        `SELECT day, metric, value FROM analytics_daily_metrics WHERE metric = ANY($1) AND day BETWEEN $2 AND $3 ORDER BY day`,
        [[...LEARNING_DAILY], from, to],
      ),
      this.pool.query<{ cohort_day: Date; measure: LearningMeasure; cohort_size: number; reached: number }>(
        `SELECT cohort_day, measure, cohort_size, reached FROM analytics_learning WHERE cohort_day BETWEEN $1 AND $2 ORDER BY cohort_day, measure`,
        [from, to],
      ),
    ]);
    const byDay = new Map<string, LearningDayPoint>();
    for (const r of daily.rows) {
      const key = ymd(r.day);
      const point = byDay.get(key) ?? { day: key };
      point[r.metric] = r.value;
      byDay.set(key, point);
    }
    return {
      days: [...byDay.values()],
      cohorts: cohorts.rows.map((r) => ({ cohortDay: ymd(r.cohort_day), measure: r.measure, cohortSize: r.cohort_size, reached: r.reached })),
    };
  }

  /** DAU/WAU/MAU series over a date range. */
  async activity(from: string, to: string): Promise<ActivityPoint[]> {
    const res = await this.pool.query<{ day: Date; metric: string; value: number }>(
      `SELECT day, metric, value FROM analytics_daily_metrics
       WHERE metric IN ('dau','wau','mau','signups') AND day BETWEEN $1 AND $2 ORDER BY day`,
      [from, to],
    );
    const byDay = new Map<string, ActivityPoint>();
    for (const r of res.rows) {
      const key = ymd(r.day);
      const point = byDay.get(key) ?? { day: key, dau: 0, wau: 0, mau: 0, signups: 0 };
      point[r.metric as 'dau' | 'wau' | 'mau' | 'signups'] = r.value;
      byDay.set(key, point);
    }
    return [...byDay.values()];
  }

  /** Funnel step totals + conversion rates over a range. */
  async funnel(name: string, from: string, to: string): Promise<FunnelStepRate[]> {
    const steps = FUNNELS[name];
    if (!steps) return [];
    const res = await this.pool.query<{ metric: string; total: string }>(
      `SELECT metric, SUM(value)::int AS total FROM analytics_daily_metrics
       WHERE metric LIKE $1 AND day BETWEEN $2 AND $3 GROUP BY metric`,
      [`funnel.${name}.%`, from, to],
    );
    const totals = new Map(res.rows.map((r) => [r.metric, Number(r.total)]));
    return conversionRates(steps.map((step) => ({ step, users: totals.get(`funnel.${name}.${step}`) ?? 0 })));
  }

  /** The members' funnel over a range: plan-page views and plans begun, by where the page was opened. */
  async plus(from: string, to: string): Promise<PlusFunnelRow[]> {
    return plusFunnel(this.pool, from, to);
  }

  /** Retention cohorts (with rate) whose cohort day falls in the range. */
  async retention(from: string, to: string): Promise<RetentionPoint[]> {
    const res = await this.pool.query<{ cohort_day: Date; day_n: number; cohort_size: number; retained: number }>(
      `SELECT cohort_day, day_n, cohort_size, retained FROM analytics_retention
       WHERE cohort_day BETWEEN $1 AND $2 ORDER BY cohort_day, day_n`,
      [from, to],
    );
    return res.rows.map((r) => ({
      cohortDay: ymd(r.cohort_day),
      dayN: r.day_n,
      cohortSize: r.cohort_size,
      retained: r.retained,
      rate: retentionRate(r.cohort_size, r.retained),
    }));
  }
}
