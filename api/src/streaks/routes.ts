import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { requireAuth } from '../plugins/auth.js';
import { StreakHoldsService } from './holds.js';
import type { StreakService } from './service.js';
import { TodayService } from './today.js';
import { weekRecapExtras } from './week-recap.js';
import { welcomeBack } from './welcome-back.js';

/** The weekday the apps start a week on (0 Sunday to 6 Saturday, shared `weekStartsOn`); Monday when not given. */
const todayQuery = z.object({ weekStart: z.coerce.number().int().min(0).max(6).optional() });

/** A calendar day as 'YYYY-MM-DD' that exists, so a 31 February is refused here rather than by the database. */
const calendarDay = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const at = Date.parse(`${d}T00:00:00Z`);
    return !Number.isNaN(at) && new Date(at).toISOString().slice(0, 10) === d;
  }, 'not a calendar day');

const restDayBody = z.object({ weekday: z.number().int().min(0).max(6).nullable() });
const breakBody = z.object({ from: calendarDay, until: calendarDay });

/** Changing the rest day or a break is a few taps a month; a tight limit keeps a script from churning the rows. */
const HOLDS_LIMIT = { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } };

/**
 * A learner's own streak: GET /me reads it, GET /me/today reads it with this week and last for the daily view, GET
 * /me/welcome-back says what a return after a gap is met with, GET /me/week-recap what last week held for Home's card.
 * The actions are a Hevalo+ member's free restore of the streak that ended, and setting the weekly rest day and
 * planning or ending a break (holds.ts), each answered with the rest day and break as GET /me/today shows them.
 */
export function registerStreakRoutes(server: FastifyInstance, streaks: StreakService, opts: { offerPlus: boolean }): void {
  const app = zodRoutes(server);
  const today = new TodayService(app.db, streaks, undefined, opts);
  const holds = new StreakHoldsService(app.db);

  /** The daily view: the streak, fourteen days in the learner's zone, today's Zêr, the latest badge, and a member's new box. */
  app.get('/me/today', { schema: { querystring: todayQuery }, preHandler: requireAuth }, async (req) =>
    today.view(req.user!.id, req.query.weekStart ?? 1),
  );

  /** What Home shows a learner back after a gap (welcome-back.ts); `welcome` is null when they were not away. */
  app.get('/me/welcome-back', { preHandler: requireAuth }, async (req) => ({ welcome: await welcomeBack(app.db, req.user!.id) }));

  /** What last week held beyond its days, for Home's week card (week-recap.ts), with weeks starting as GET /me/today's. */
  app.get('/me/week-recap', { schema: { querystring: todayQuery }, preHandler: requireAuth }, async (req) => ({
    recap: await weekRecapExtras(app.db, req.user!.id, req.query.weekStart ?? 1),
  }));

  /**
   * A member's free restore of the ended streak. No body: which streak and whether it can be restored are decided by the
   * server's clock and the account's time zone.
   */
  app.post(
    '/me/streak/repair',
    {
      config: { skipValidation: true, rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAuth,
    },
    async (req) => {
      const row = await app.db.query<{ timezone: string }>(`SELECT timezone FROM users WHERE id = $1`, [req.user!.id]);
      return streaks.repair(req.user!.id, row.rows[0]?.timezone ?? 'UTC');
    },
  );

  /** The weekly rest day, 0 Sunday to 6 Saturday, or null for none; it begins on the day the shared rules allow. */
  app.put('/me/streak/rest-day', { config: HOLDS_LIMIT, schema: { body: restDayBody }, preHandler: requireAuth }, async (req) => ({
    holds: await holds.setRestDay(req.user!.id, req.body.weekday),
  }));

  /** A break from `from` to `until`, both included; refused with BREAK_REFUSED (409) and the reason in `details`. */
  app.post('/me/streak/break', { config: HOLDS_LIMIT, schema: { body: breakBody }, preHandler: requireAuth }, async (req) => ({
    holds: await holds.planBreak(req.user!.id, req.body.from, req.body.until),
  }));

  /** Ends the break planned or under way: one to come is dropped, one under way ends today. */
  app.delete('/me/streak/break', { config: { ...HOLDS_LIMIT, skipValidation: true }, preHandler: requireAuth }, async (req) => ({
    holds: await holds.endBreak(req.user!.id),
  }));
}
