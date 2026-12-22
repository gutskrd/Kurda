import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import type { FraudService } from './service.js';
import { requirePermission } from '../admin/permissions.js';

const resolveBody = z.object({ decision: z.enum(['clear', 'confirm']) });

/** Admin payment-fraud review queue. */
export function registerFraudRoutes(server: FastifyInstance, fraud: FraudService): void {
  const app = zodRoutes(server);
  /** The open review queue with per-flag evidence. */
  app.get(
    '/admin/fraud/reviews',
    { preHandler: requirePermission('fraud.review') },
    async () => ({ reviews: await fraud.pendingReviews() }),
  );

  /** Clear (release hold + grant held Zêr) or confirm (keep hold) a review. */
  app.post(
    '/admin/fraud/reviews/:id/resolve',
    {
      schema: { params: z.object({ id: lowerUuid() }), body: resolveBody },
      // clearing a review grants the Zêr it held: an economy write like any other
      config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requirePermission('fraud.review'),
    },
    async (req) => {
      const { id } = req.params;
      const { decision } = req.body;
      return fraud.resolve(id, decision, req.user!.id);
    },
  );
}
