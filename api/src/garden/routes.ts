import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { GARDEN_POUR_MOST, GARDEN_SIDE, GARDEN_TILE_CHANGE_MOST, WELL_HURRY } from '@kurda/shared';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireAuth } from '../plugins/auth.js';
import type { GardenService } from './service.js';

const square = z.number().int().min(0).max(GARDEN_SIDE - 1);
const thingId = z.string().uuid();

/** How much to pour, all held when left out, and onto one thing alone when `id` is given. */
const pourBody = z.object({ count: z.number().int().min(1).max(GARDEN_POUR_MOST).optional(), id: thingId.optional() });
/** What a decoration or a change of tiles is paid in, gems when left out. */
const pay = z.enum(['gewher', 'zer']).optional();
/** A kind to buy, where it is wanted, what it is paid in, and a key that makes a retried purchase buy once. */
const buyBody = z.object({ kind: z.string().min(1).max(24), u: square.optional(), v: square.optional(), requestId: z.string().uuid().optional(), pay });
/** A thing and its new square; no square sends it to the shed. */
const moveBody = z.object({ id: thingId, u: square.nullable(), v: square.nullable() });
const pickBody = z.object({ id: thingId });
/** A key that makes a fetch tried again fetch once, and the most gems the learner agreed to pay to fetch a resting well now. */
const fetchBody = z.object({ requestId: z.string().uuid(), pay: z.number().int().min(0).max(WELL_HURRY[WELL_HURRY.length - 1]!.gewher).optional() });
/** A grown harvest thing to raise a level, and a key that makes a retried raise pay once. */
const raiseBody = z.object({ id: thingId, requestId: z.string().uuid() });
/** Tiles to take up and to lay, a whole hill's worth of each at most, and a key that makes a retried change pay once. */
const tileSquare = z.object({ u: square, v: square });
const tilesBody = z.object({
  requestId: z.string().uuid(),
  pay,
  lay: z.array(tileSquare.extend({ kind: z.string().min(1).max(24) })).max(GARDEN_TILE_CHANGE_MOST).default([]),
  lift: z.array(tileSquare).max(GARDEN_TILE_CHANGE_MOST).default([]),
});

/** What a person's hand changes, a few times a minute at most; watering and moving can come quicker. */
const HAND = { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } };
const QUICK = { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } };

/** The learner's garden: reading it, fetching water, watering, picking, buying, raising, moving, laying tiles and opening more land (garden/service.ts). */
export function registerGardenRoutes(server: FastifyInstance, gardens: GardenService): void {
  const app = zodRoutes(server);

  /** The garden, made on first sight, with the learner's gems and Zêr (GardenChange). */
  app.get('/me/garden', { preHandler: requireAuth }, async (req) => gardens.mine(req.user!.id));

  /** Fetches the well's water, at once for gems while it rests. 409 GARDEN_NO_WELL, GARDEN_WATER_FULL, GARDEN_WELL_RESTING or GARDEN_HURRY_PRICE, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/fetch', { schema: { body: fetchBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    gardens.fetch(req.user!.id, req.body.requestId, req.body.pay),
  );

  /** Pours held water. 404 GARDEN_NOT_FOUND, 409 GARDEN_NO_WATER. */
  app.post('/me/garden/water', { schema: { body: pourBody }, config: QUICK, preHandler: requireAuth }, async (req) =>
    gardens.water(req.user!.id, req.body.count ?? GARDEN_POUR_MOST, req.body.id),
  );

  /** Picks a ripe crop, fruit or honey. 404 GARDEN_NOT_FOUND, 409 GARDEN_NOT_READY. */
  app.post('/me/garden/harvest', { schema: { body: pickBody }, config: QUICK, preHandler: requireAuth }, async (req) =>
    gardens.harvest(req.user!.id, req.body.id),
  );

  /** Buys a kind and sets it down. 404 GARDEN_KIND_NOT_FOUND, 409 GARDEN_NOT_SOLD or GARDEN_GEMS_ONLY, 403 CHILD_PROFILE, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/buy', { schema: { body: buyBody }, config: HAND, preHandler: requireAuth }, async (req) => {
    const { kind, u, v, requestId, pay } = req.body;
    return gardens.buy(req.user!.id, kind, u !== undefined && v !== undefined ? [u, v] : null, requestId, pay);
  });

  /** Raises a grown thing, a well or a bench a level. 404 GARDEN_NOT_FOUND, 409 GARDEN_KEEPSAKE, GARDEN_GROWING or GARDEN_AT_TOP, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/raise', { schema: { body: raiseBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    gardens.raise(req.user!.id, req.body.id, req.body.requestId),
  );

  /** Takes up and lays tiles. 400 GARDEN_TILE_UNKNOWN, 409 GARDEN_CLOSED, GARDEN_TILE_TWICE or GARDEN_TILE_MANY, 403 CHILD_PROFILE, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/tiles', { schema: { body: tilesBody }, config: HAND, preHandler: requireAuth }, async (req) => {
    const { requestId, lay, lift, pay } = req.body;
    return gardens.tiles(req.user!.id, { lay, lift }, requestId, pay);
  });

  /** Moves a thing to a free square or to the shed. 404 GARDEN_NOT_FOUND, 409 GARDEN_CLOSED, GARDEN_TAKEN or GARDEN_WELL_STAYS. */
  app.post('/me/garden/move', { schema: { body: moveBody }, config: QUICK, preHandler: requireAuth }, async (req) => {
    const { id, u, v } = req.body;
    return gardens.move(req.user!.id, id, u !== null && v !== null ? [u, v] : null);
  });

  /** Opens the next ring of land. 409 GARDEN_ALL_OPEN or GARDEN_LAND_LOCKED, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/open', { config: { skipValidation: true, ...HAND }, preHandler: requireAuth }, async (req) => gardens.open(req.user!.id));
}
