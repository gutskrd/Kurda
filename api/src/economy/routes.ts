import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import type { EconomyService } from './service.js';
import { RECONCILE_LIST_MAX, WalletReconciler } from '../wallet/reconcile.js';
import { requirePermission } from '../admin/permissions.js';

const currencyQuery = z.object({
  currency: z.literal('zer').default('zer'),
  days: z.coerce.number().int().min(1).max(365).optional(),
});

/** Economy monitoring dashboard, admin-only. */
export function registerEconomyRoutes(server: FastifyInstance, economy: EconomyService): void {
  const app = zodRoutes(server);
  const reconciler = new WalletReconciler(app.db);

  /**
   * Whether every balance still equals its ledger sum, now (the daily job asks the same). It reads the whole ledger,
   * so it is limited to a few calls a minute.
   */
  app.get(
    '/admin/economy/reconcile',
    {
      schema: { querystring: z.object({ limit: z.coerce.number().int().min(1).max(RECONCILE_LIST_MAX).optional() }) },
      config: { rateLimit: { max: 6, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requirePermission('economy.view'),
    },
    async (req) => reconciler.check({ limit: req.query.limit }),
  );

  /** Net-supply time series for the chart. */
  app.get(
    '/admin/economy/supply',
    { schema: { querystring: currencyQuery }, preHandler: requirePermission('economy.view') },
    async (req) => {
      const { currency, days } = req.query;
      return { currency, points: await economy.supply(currency, days ?? 30) };
    },
  );

  /** Weekly faucet/sink drift + alert flag. */
  app.get(
    '/admin/economy/drift',
    {
      schema: {
        querystring: currencyQuery.extend({ target: z.coerce.number().positive().max(100).optional() }),
      },
      preHandler: requirePermission('economy.view'),
    },
    async (req) => {
      const { currency, target } = req.query;
      return economy.drift(currency, target ?? 1);
    },
  );

  /** Manually (re)aggregate a day — the daily job calls the same path. */
  app.post(
    '/admin/economy/aggregate',
    {
      schema: { body: z.object({ day: z.coerce.date().optional() }) },
      preHandler: requirePermission('economy.view'),
    },
    async (req) => {
      const { day } = req.body;
      await economy.aggregateDay(day ?? new Date());
      return { ok: true };
    },
  );
}
