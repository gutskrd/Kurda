import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { isArtSlot } from '@kurda/shared';
import { requireAuth } from '../plugins/auth.js';
import type { ArtOverrideService } from './overrides.js';
import { requirePermission } from '../admin/permissions.js';

const slotParam = z.object({ slot: z.string().min(3).max(120).refine(isArtSlot, 'no such picture') });
const setBody = z.object({ assetKey: z.string().min(1).max(200), note: z.string().trim().max(300).optional() });
const resetBody = z.object({ note: z.string().trim().max(300).optional() }).optional();

/**
 * Routes for art overrides. `GET /art/overrides` is public and briefly cached at the edge, since the apps load it
 * before sign-in. The admin routes are for the admins who keep the shop's art; every change is audited.
 */
export function registerArtRoutes(server: FastifyInstance, art: ArtOverrideService): void {
  const app = zodRoutes(server);
  app.get('/art/overrides', { config: { skipValidation: true } }, async () => art.published());

  const staff = [requireAuth, requirePermission('shop.manage')];

  app.get('/admin/art', { config: { skipValidation: true }, preHandler: staff }, async () => ({ overrides: await art.list() }));

  app.get('/admin/art/:slot/history', { schema: { params: slotParam }, preHandler: staff }, async (req) => ({
    history: await art.history(req.params.slot),
  }));

  /** Put an uploaded picture (`POST /admin/shop/art/:kind` first) in a slot. */
  app.put('/admin/art/:slot', { schema: { params: slotParam, body: setBody }, preHandler: staff }, async (req, reply) => {
    const { slot } = req.params;
    const body = req.body;
    const res = await art.set(req.user!.id, slot, body.assetKey, body.note || null);
    if (!res.ok) return reply.code(res.status).send({ code: res.code, message: res.message, requestId: req.id });
    return { override: res.override };
  });

  /** Back to the art that ships. */
  app.delete('/admin/art/:slot', { schema: { params: slotParam, body: resetBody }, preHandler: staff }, async (req, reply) => {
    const { slot } = req.params;
    const res = await art.set(req.user!.id, slot, null, req.body?.note || null);
    if (!res.ok) return reply.code(res.status).send({ code: res.code, message: res.message, requestId: req.id });
    return { override: null };
  });
}
