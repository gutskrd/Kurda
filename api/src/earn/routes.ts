import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import type { EarnService } from './service.js';
import type { ConfigService } from '../admin/config-service.js';
import { requirePermission } from '../admin/permissions.js';

const ruleBody = z.object({
  amount: z.number().int().min(1).max(100_000),
  dailyCap: z.number().int().min(1).max(1_000_000).nullable(),
  cooldownSeconds: z.number().int().min(0).max(86_400),
  active: z.boolean(),
});

/**
 * The staff-tunable earning rules (a league promotion, a tournament win), admin only. A change that pays more waits in
 * Approvals for a second admin (`ConfigService.proposeEarnRule`); one that pays the same or less applies at once. Both
 * are on the audit trail.
 */
export function registerEarnRoutes(server: FastifyInstance, earn: EarnService, approvals: Pick<ConfigService, 'proposeEarnRule'>): void {
  const app = zodRoutes(server);
  app.get('/admin/earn-rules', { preHandler: requirePermission('earn.manage') }, async () => ({
    rules: await earn.rules(),
  }));

  app.put(
    '/admin/earn-rules/:key',
    {
      schema: { params: z.object({ key: z.string().min(1).max(60) }), body: ruleBody },
      preHandler: requirePermission('earn.manage'),
    },
    async (req, reply) => {
      const { key } = req.params;
      const body = req.body;
      const change = await approvals.proposeEarnRule(req.user!.id, { key, ...body });
      if (change.status === 'pending') return reply.code(202).send({ status: 'pending', id: change.id });
      return { ok: true };
    },
  );
}
