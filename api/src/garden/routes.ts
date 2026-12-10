import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { GARDEN_POUR_MOST, GARDEN_SIDE } from '@kurda/shared';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireAuth } from '../plugins/auth.js';
import type { GardenService } from './service.js';

const square = z.number().int().min(0).max(GARDEN_SIDE - 1);
const thingId = z.string().uuid();

/** How much to pour, all held when left out, and onto one thing alone when `id` is given. */
const pourBody = z.object({ count: z.number().int().min(1).max(GARDEN_POUR_MOST).optional(), id: thingId.optional() });
/** A kind to buy, where it is wanted, and a key that makes a retried purchase buy once. */
const buyBody = z.object({ kind: z.string().min(1).max(24), u: square.optional(), v: square.optional(), requestId: z.string().uuid().optional() });
/** A thing and its new square; no square sends it to the shed. */
const moveBody = z.object({ id: thingId, u: square.nullable(), v: square.nullable() });
const pickBody = z.object({ id: thingId });

/** What a person's hand changes, a few times a minute at most; watering and moving can come quicker. */
const HAND = { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } };
const QUICK = { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } };

/** The learner's garden: reading it, watering, picking, buying, moving and opening more land (garden/service.ts). */
export function registerGardenRoutes(server: FastifyInstance, gardens: GardenService): void {
  const app = zodRoutes(server);

  /** The garden, made on first sight, with the learner's gems and Zêr (GardenChange). */
  app.get('/me/garden', { preHandler: requireAuth }, async (req) => gardens.mine(req.user!.id));

  /** Pours held water. 404 GARDEN_NOT_FOUND, 409 GARDEN_NO_WATER. */
  app.post('/me/garden/water', { schema: { body: pourBody }, config: QUICK, preHandler: requireAuth }, async (req) =>
    gardens.water(req.user!.id, req.body.count ?? GARDEN_POUR_MOST, req.body.id),
  );

  /** Picks a ripe crop, fruit or honey. 404 GARDEN_NOT_FOUND, 409 GARDEN_NOT_READY. */
  app.post('/me/garden/harvest', { schema: { body: pickBody }, config: QUICK, preHandler: requireAuth }, async (req) =>
    gardens.harvest(req.user!.id, req.body.id),
  );

  /** Buys a kind and sets it down. 404 GARDEN_KIND_NOT_FOUND, 409 GARDEN_NOT_SOLD, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/buy', { schema: { body: buyBody }, config: HAND, preHandler: requireAuth }, async (req) => {
    const { kind, u, v, requestId } = req.body;
    return gardens.buy(req.user!.id, kind, u !== undefined && v !== undefined ? [u, v] : null, requestId);
  });

  /** Moves a thing, swapping with what stands there, or to the shed. 404 GARDEN_NOT_FOUND, 409 GARDEN_CLOSED. */
  app.post('/me/garden/move', { schema: { body: moveBody }, config: QUICK, preHandler: requireAuth }, async (req) => {
    const { id, u, v } = req.body;
    return gardens.move(req.user!.id, id, u !== null && v !== null ? [u, v] : null);
  });

  /** Opens the next ring of land. 409 GARDEN_ALL_OPEN or GARDEN_LAND_LOCKED, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/open', { config: { skipValidation: true, ...HAND }, preHandler: requireAuth }, async (req) => gardens.open(req.user!.id));
}
