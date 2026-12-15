import type pg from 'pg';
import type { Redis } from 'ioredis';
import { PLUS_FROM, PLUS_VIEW_PLATFORMS, type PlusFrom, type PlusFunnelRow, type PlusViewPlatform } from '@kurda/shared';
import { isPremiumActive, premiumUntilSql } from '../cosmetics/access.js';

/**
 * The members' funnel in daily totals: how often the plan page was seen by someone who could join, by where it was
 * opened from and on which platform, and how many plans began from each. Only totals are kept, never who; a person's
 * view counts once a day per entry point, which Redis remembers for two days.
 */

/** Where a view or a plan is credited: an entry point, or 'page' for the page reached plainly or by an older app. */
export type PlusFunnelFrom = PlusFrom | 'page';

const SEEN_FOR_SECONDS = 2 * 86_400;

function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

async function addToday(db: pg.Pool | pg.PoolClient, metrics: string[], now: Date): Promise<void> {
  await db.query(
    `INSERT INTO analytics_daily_metrics (day, metric, value)
     SELECT $1::date, m, 1 FROM unnest($2::text[]) AS m
     ON CONFLICT (day, metric) DO UPDATE SET value = analytics_daily_metrics.value + 1`,
    [utcDay(now), metrics],
  );
}

/**
 * Counts one look at the plan page by someone the caller found may buy, unless they are a member already or were
 * counted today for this entry point. Answers whether it was counted.
 */
export async function countPlusView(
  db: pg.Pool,
  redis: Redis | null,
  userId: string,
  from: PlusFunnelFrom,
  platform: PlusViewPlatform,
  now: Date = new Date(),
): Promise<boolean> {
  const r = await db.query<{ until: Date | null }>(`SELECT ${premiumUntilSql('u')} AS until FROM users u WHERE u.id = $1`, [userId]);
  if (!r.rows[0] || isPremiumActive(r.rows[0].until, now)) return false;
  if (redis && (await redis.set(`plusview:${utcDay(now)}:${from}:${userId}`, '1', 'EX', SEEN_FOR_SECONDS, 'NX')) !== 'OK') return false;
  await addToday(db, [`plus.view.${platform}.${from}`], now);
  return true;
}

/** Counts a plan that has just begun, credited to where its page was opened, and whether it began with a free week. */
export async function countPlusStart(db: pg.Pool, from: PlusFunnelFrom, trial: boolean, now: Date = new Date()): Promise<void> {
  await addToday(db, trial ? [`plus.start.${from}`, `plus.trial.${from}`] : [`plus.start.${from}`], now);
}

/** The funnel over a range of UTC days, one row per entry point, the plain page last. */
export async function plusFunnel(db: pg.Pool, fromDay: string, toDay: string): Promise<PlusFunnelRow[]> {
  const res = await db.query<{ metric: string; total: number }>(
    `SELECT metric, SUM(value)::int AS total FROM analytics_daily_metrics
      WHERE metric LIKE 'plus.%' AND day BETWEEN $1 AND $2 GROUP BY metric`,
    [fromDay, toDay],
  );
  const totals = new Map(res.rows.map((r) => [r.metric, Number(r.total)]));
  const sum = (metric: string): number => totals.get(metric) ?? 0;
  return [...PLUS_FROM, 'page' as const].map((from) => ({
    from,
    views: Object.fromEntries(PLUS_VIEW_PLATFORMS.map((p) => [p, sum(`plus.view.${p}.${from}`)])) as Record<PlusViewPlatform, number>,
    starts: sum(`plus.start.${from}`),
    trials: sum(`plus.trial.${from}`),
  }));
}
