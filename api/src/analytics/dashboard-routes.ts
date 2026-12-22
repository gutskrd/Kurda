import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { daysBefore } from './dashboards.js';
import type { DashboardService } from './dashboard-service.js';
import { requirePermission } from '../admin/permissions.js';

// a real calendar day, not just its shape: Postgres refuses 2026-13-45 with an error
const DAY = z.iso.date();
const rangeQuery = z.object({
  from: DAY.optional(),
  to: DAY.optional(),
});

function range(q: { from?: string; to?: string }): { from: string; to: string } {
  const to = q.to ?? new Date().toISOString().slice(0, 10);
  const from = q.from ?? daysBefore(to, 29);
  return { from, to };
}

/** Core analytics dashboards, admin-only. */
export function registerDashboardRoutes(server: FastifyInstance, dashboards: DashboardService): void {
  const app = zodRoutes(server);
  app.get(
    '/admin/analytics/activity',
    { schema: { querystring: rangeQuery }, preHandler: requirePermission('analytics.view') },
    async (req) => {
      const { from, to } = range(req.query);
      return { from, to, points: await dashboards.activity(from, to) };
    },
  );

  app.get(
    '/admin/analytics/retention',
    { schema: { querystring: rangeQuery }, preHandler: requirePermission('analytics.view') },
    async (req) => {
      const { from, to } = range(req.query);
      return { from, to, cohorts: await dashboards.retention(from, to) };
    },
  );

  app.get(
    '/admin/analytics/learning',
    { schema: { querystring: rangeQuery }, preHandler: requirePermission('analytics.view') },
    async (req) => {
      const { from, to } = range(req.query);
      return { from, to, ...(await dashboards.learning(from, to)) };
    },
  );

  app.get(
    '/admin/analytics/funnel',
    { schema: { querystring: rangeQuery.extend({ name: z.enum(['onboarding', 'lesson']) }) }, preHandler: requirePermission('analytics.view') },
    async (req) => {
      const q = req.query;
      const { from, to } = range(q);
      return { name: q.name, from, to, steps: await dashboards.funnel(q.name, from, to) };
    },
  );

  app.get(
    '/admin/analytics/plus',
    { schema: { querystring: rangeQuery }, preHandler: requirePermission('analytics.view') },
    async (req) => {
      const { from, to } = range(req.query);
      return { from, to, rows: await dashboards.plus(from, to) };
    },
  );

  /** Ops/manual rollup refresh for a specific day (defaults to yesterday). */
  app.post(
    '/admin/analytics/refresh',
    {
      schema: { querystring: z.object({ day: DAY.optional() }) },
      config: { skipValidation: true },
      preHandler: requirePermission('analytics.view'),
    },
    async (req) => {
      const day = req.query.day;
      await dashboards.refreshDay(day);
      return { ok: true };
    },
  );
}
