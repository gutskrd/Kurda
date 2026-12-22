import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import type { ConfigService } from './config-service.js';
import { requirePermission } from './permissions.js';

const proposeBody = z.object({
  target: z.enum(['shop_item', 'event', 'shop_bundle']),
  payload: z.record(z.string(), z.unknown()),
});
const rejectBody = z.object({ reason: z.string().max(500).optional() });
const idParam = z.object({ id: lowerUuid() });

/**
 * Shop, bundle and event configuration with dual-admin approval. Admin-only. A low-impact change applies immediately; a
 * sensitive one waits for a different admin. Applied changes bust caches through the Shop/Event services.
 */
export function registerConfigRoutes(server: FastifyInstance, config: ConfigService): void {
  const app = zodRoutes(server);
  app.post(
    '/admin/config/changes',
    { schema: { body: proposeBody }, preHandler: requirePermission('config.approve') },
    async (req, reply) => {
      const { target, payload } = req.body;
      const res = await config.propose(req.user!.id, target, payload);
      if (res.ok) return reply.code(res.status === 'applied' ? 200 : 202).send({ status: res.status, id: res.id });
      return reply.code(422).send({ code: res.reason.toUpperCase().replace(/-/g, '_'), message: 'invalid config change' });
    },
  );

  app.get(
    '/admin/config/changes',
    { config: { skipValidation: true }, preHandler: requirePermission('config.approve') },
    async () => ({ pending: await config.pending() }),
  );

  app.post(
    '/admin/config/changes/:id/approve',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requirePermission('config.approve') },
    async (req, reply) => {
      const res = await config.approve(req.user!.id, req.params.id);
      if (res.ok) return { status: res.status };
      const code = res.reason === 'not-found' ? 404 : res.reason === 'self-approve' ? 403 : 409;
      return reply.code(code).send({ code: res.reason.toUpperCase().replace(/-/g, '_'), message: 'cannot approve' });
    },
  );

  app.post(
    '/admin/config/changes/:id/reject',
    { schema: { params: idParam, body: rejectBody }, preHandler: requirePermission('config.approve') },
    async (req, reply) => {
      const { reason } = req.body;
      const res = await config.reject(req.user!.id, req.params.id, reason);
      if (res.ok) return { status: res.status };
      return reply.code(404).send({ code: 'NOT_FOUND', message: 'no pending change' });
    },
  );
}
