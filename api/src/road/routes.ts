/**
 * The learner's own road (shared/src/road-plan.ts), which they build on their first screens before Hevalo shows them
 * anything:
 *
 *   PUT /me/road   seal it, or change it later ({ name, title?, dialect?, for, level, goal, when? }); the goal is set with it
 *
 * GET /me carries it back as `road`. It is private to its owner, so nothing else reads it. Guests may seal one, since
 * the phone builds the road before the account is made; a child's profile never reaches this route (family/child-gate.ts).
 */
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { isRoadDialect, isRoadWhen, parseRoadPlan, type RoadFor, type RoadLevel, type RoadView } from '@kurda/shared';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { DailyGoalService } from '../goals/service.js';

/** The shape only; parseRoadPlan holds the rules, the same ones the apps check before sending. */
const roadBody = z.object({
  name: z.string().max(200),
  title: z.string().max(200).nullable().optional(),
  dialect: z.string().max(20).nullable().optional(),
  for: z.string().max(20),
  level: z.string().max(20),
  goal: z.number().int(),
  when: z.string().max(20).nullable().optional(),
});

export interface RoadRow {
  road_name: string | null;
  road_title: string | null;
  road_dialect: string | null;
  road_for: string | null;
  road_level: string | null;
  road_when: string | null;
  road_sealed_at: Date | null;
}

/** The road as GET /me answers it, or null for anyone who has not sealed one. */
export function roadOf(row: RoadRow): RoadView | null {
  if (!row.road_name || !row.road_sealed_at) return null;
  return {
    name: row.road_name,
    title: row.road_title,
    dialect: isRoadDialect(row.road_dialect) ? row.road_dialect : null,
    for: row.road_for as RoadFor,
    level: row.road_level as RoadLevel,
    when: isRoadWhen(row.road_when) ? row.road_when : null,
    sealedAt: new Date(row.road_sealed_at).toISOString(),
  };
}

export function registerRoadRoutes(app: FastifyInstance): void {
  const goals = new DailyGoalService(app.db);

  app.put(
    '/me/road',
    { schema: { body: roadBody }, config: { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } }, preHandler: requireAuth },
    async (req) => {
      const plan = parseRoadPlan(req.body);
      if (!plan) throw new AppError('INVALID_ROAD', 400, 'the road needs a name of letters, who it is for, a level and a daily goal');
      const userId = req.user!.id;
      const client: pg.PoolClient = await app.db.connect();
      try {
        await client.query('BEGIN');
        // The day it was first sealed stays when the road is changed later, and so do the Kurdish and the time of day
        // chosen when an app that does not ask sends none.
        const saved = await client.query<RoadRow & { timezone: string }>(
          `UPDATE users SET road_name = $2, road_title = $3, road_for = $4, road_level = $5, road_dialect = COALESCE($6, road_dialect),
                  road_when = COALESCE($7, road_when), road_sealed_at = COALESCE(road_sealed_at, now())
            WHERE id = $1
           RETURNING road_name, road_title, road_dialect, road_for, road_level, road_when, road_sealed_at, timezone`,
          [userId, plan.name, plan.title, plan.for, plan.level, plan.dialect, plan.when],
        );
        const row = saved.rows[0];
        if (!row) throw new AppError('NOT_FOUND', 404, 'no such account');
        const goal = await goals.applyGoal(client, userId, row.timezone, plan.goal);
        await client.query('COMMIT');
        return { road: roadOf(row), goal };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },
  );
}
