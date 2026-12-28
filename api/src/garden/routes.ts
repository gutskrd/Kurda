import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { GARDEN_BUILDS, GARDEN_POSTCARDS, GARDEN_POUR_MOST, GARDEN_SIDE, GARDEN_TILE_CHANGE_MOST, type GardenPostcard } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireAuth } from '../plugins/auth.js';
import type { GardenService } from './service.js';
import type { GardenVisits } from './visits.js';
import { requireOpenHere } from '../parental/supervision.js';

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
/** The one thing to pick; everything that stands ready when left out. */
const pickBody = z.object({ id: thingId.optional() }).nullish();
/** A key that makes a fetch tried again fetch once. */
const fetchBody = z.object({ requestId: z.string().uuid() });
/** A thing to make finer, and a key that makes a retried purchase pay once. */
const raiseBody = z.object({ id: thingId, requestId: z.string().uuid() });
/** A thing and the look to show it in, by the level that brings the look. */
const wearBody = z.object({ id: thingId, level: z.number().int().min(1).max(24) });
/** Tiles to take up and to lay, a whole hill's worth of each at most, and a key that makes a retried change pay once. */
const tileSquare = z.object({ u: square, v: square });
const tilesBody = z.object({
  requestId: z.string().uuid(),
  pay,
  lay: z.array(tileSquare.extend({ kind: z.string().min(1).max(24) })).max(GARDEN_TILE_CHANGE_MOST).default([]),
  lift: z.array(tileSquare).max(GARDEN_TILE_CHANGE_MOST).default([]),
});

/** A look to buy or put on; buying takes what it is paid in and a key that makes a retried purchase pay once. */
const themeBody = z.object({ theme: z.string().min(1).max(24) });
const buyThemeBody = themeBody.extend({ requestId: z.string().uuid(), pay });
/** The gift flower chosen, and the square it is wanted on. */
const giftBody = z.object({ kind: z.string().min(1).max(24), u: square.optional(), v: square.optional() });
/** One thing an ask wants, by the ask's number; an ask to swap; and a place to set to work. */
const giveBody = z.object({ ask: z.number().int().min(1), want: z.string().min(1).max(24) });
const swapBody = z.object({ ask: z.number().int().min(1) });
const makeBody = z.object({ place: z.enum(GARDEN_BUILDS) });
/** Which of the village's carts it is, so that a request tried again never reaches the next one. */
const cartBody = z.object({ cart: z.number().int().min(1) });
/** The postcard to open. */
const cardBody = z.object({ card: z.enum(Object.keys(GARDEN_POSTCARDS) as [GardenPostcard, ...GardenPostcard[]]) });
/** A friend's garden, by its learner's account. */
const friendParams = z.object({ id: lowerUuid() });
const reactBody = z.object({ reaction: z.string().min(1).max(24) });
const helpBody = z.object({ u: square, v: square });
/** The one friend whose visits were read; all of them when left out. */
const readBody = z.object({ from: lowerUuid().optional() }).nullish();

/** What a person's hand changes, a few times a minute at most; watering and moving can come quicker. */
const HAND = { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } };
const QUICK = { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } };

/**
 * The learner's garden: reading it, fetching water, watering, picking, buying, making finer, moving, laying tiles, opening
 * more land, its looks, its gift flower, and answering what Hevalo asks for (garden/service.ts); and friends' gardens to
 * visit (garden/visits.ts).
 */
export function registerGardenRoutes(server: FastifyInstance, gardens: GardenService, visits: GardenVisits): void {
  const app = zodRoutes(server);

  /** The garden, made on first sight, with the learner's gems and Zêr (GardenChange). */
  app.get('/me/garden', { preHandler: requireAuth }, async (req) => gardens.mine(req.user!.id));

  /** Fetches the well's water. 409 GARDEN_NO_WELL, GARDEN_WATER_FULL or GARDEN_WELL_RESTING. */
  app.post('/me/garden/fetch', { schema: { body: fetchBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    gardens.fetch(req.user!.id, req.body.requestId),
  );

  /** Pours held water. 404 GARDEN_NOT_FOUND, 409 GARDEN_NO_WATER. */
  app.post('/me/garden/water', { schema: { body: pourBody }, config: QUICK, preHandler: requireAuth }, async (req) =>
    gardens.water(req.user!.id, req.body.count ?? GARDEN_POUR_MOST, req.body.id),
  );

  /** Picks a ripe crop, fruit or honey, or everything ready at once. 404 GARDEN_NOT_FOUND, 409 GARDEN_NOT_READY. */
  app.post('/me/garden/harvest', { schema: { body: pickBody }, config: QUICK, preHandler: requireAuth }, async (req) =>
    gardens.harvest(req.user!.id, req.body?.id),
  );

  /** Buys a kind and sets it down. 404 GARDEN_KIND_NOT_FOUND, 409 GARDEN_NOT_SOLD or GARDEN_GEMS_ONLY, 403 CHILD_PROFILE, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/buy', { schema: { body: buyBody }, config: HAND, preHandler: requireAuth }, async (req) => {
    const { kind, u, v, requestId, pay } = req.body;
    return gardens.buy(req.user!.id, kind, u !== undefined && v !== undefined ? [u, v] : null, requestId, pay);
  });

  /** Makes a grown thing, a well or a bench finer by one look. 404 GARDEN_NOT_FOUND, 409 GARDEN_KEEPSAKE, GARDEN_GROWING or GARDEN_AT_TOP, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/raise', { schema: { body: raiseBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    gardens.raise(req.user!.id, req.body.id, req.body.requestId),
  );

  /** Shows a thing in a look it has reached. 404 GARDEN_NOT_FOUND, 409 GARDEN_LOOK_NOT_REACHED. */
  app.post('/me/garden/wear', { schema: { body: wearBody }, config: QUICK, preHandler: requireAuth }, async (req) => gardens.wear(req.user!.id, req.body.id, req.body.level));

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

  /** Buys a look and puts it on. 404 GARDEN_THEME_NOT_FOUND, 409 GARDEN_THEME_FREE, 403 CHILD_PROFILE, 402 INSUFFICIENT_FUNDS. */
  app.post('/me/garden/theme/buy', { schema: { body: buyThemeBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    gardens.buyTheme(req.user!.id, req.body.theme, req.body.requestId, req.body.pay),
  );

  /** Puts on a look the learner owns, or the default. 404 GARDEN_THEME_NOT_FOUND, 409 GARDEN_THEME_NOT_OWNED. */
  app.post('/me/garden/theme', { schema: { body: themeBody }, config: QUICK, preHandler: requireAuth }, async (req) => gardens.useTheme(req.user!.id, req.body.theme));

  /** Plants the gift flower chosen. 400 GARDEN_GIFT_UNKNOWN, 409 GARDEN_NO_GIFT. */
  app.post('/me/garden/gift', { schema: { body: giftBody }, config: HAND, preHandler: requireAuth }, async (req) => {
    const { kind, u, v } = req.body;
    return gardens.gift(req.user!.id, kind, u !== undefined && v !== undefined ? [u, v] : null);
  });

  /** Hands Hevalo one thing an ask wants. 404 GARDEN_ASK_NOT_FOUND, 409 GARDEN_NOT_READY. */
  app.post('/me/garden/give', { schema: { body: giveBody }, config: QUICK, preHandler: requireAuth }, async (req) => gardens.give(req.user!.id, req.body.ask, req.body.want));

  /** Has Hevalo ask for something else. 404 GARDEN_ASK_NOT_FOUND, 409 GARDEN_NOTHING_ELSE. */
  app.post('/me/garden/ask/swap', { schema: { body: swapBody }, config: HAND, preHandler: requireAuth }, async (req) => gardens.swap(req.user!.id, req.body.ask));

  /** Lights the oven, or lets the water onto the mill. 409 GARDEN_NOT_BUILT or GARDEN_SHELF_FULL. */
  app.post('/me/garden/make', { schema: { body: makeBody }, config: HAND, preHandler: requireAuth }, async (req) => gardens.make(req.user!.id, req.body.place));

  /** Loads the village's cart with what there is for it. 404 GARDEN_CART_NOT_HERE, 409 GARDEN_NOT_READY. */
  app.post('/me/garden/cart/load', { schema: { body: cartBody }, config: QUICK, preHandler: requireAuth }, async (req) => gardens.loadCart(req.user!.id, req.body.cart));

  /** Unpacks what the cart brought back. 404 GARDEN_CART_NOT_HERE. */
  app.post('/me/garden/cart/unpack', { schema: { body: cartBody }, config: HAND, preHandler: requireAuth }, async (req) => gardens.unpackCart(req.user!.id, req.body.cart));

  /** Opens the postcard the pigeon holds, which the album then keeps. 409 GARDEN_NO_CARD. */
  app.post('/me/garden/card', { schema: { body: cardBody }, config: HAND, preHandler: requireAuth }, async (req) => gardens.openCard(req.user!.id, req.body.card));

  /** Marks friends' visits read, all of them or one friend's. */
  app.post('/me/garden/visits/seen', { schema: { body: readBody }, config: QUICK, preHandler: requireAuth }, async (req) => {
    await gardens.seenVisits(req.user!.id, req.body?.from);
    return { seen: true };
  });

  /** A friend's garden as the visitor sees it today (FriendGardenAnswer). 404 GARDEN_NOT_FOUND. */
  app.get('/gardens/:id', { schema: { params: friendParams }, preHandler: [requireAuth, requireOpenHere('friends')] }, async (req) => visits.see(req.user!.id, req.params.id));

  /** Leaves a warm word in a friend's garden. 400 GARDEN_REACTION_UNKNOWN, 404 GARDEN_NOT_FOUND. */
  app.post('/gardens/:id/react', { schema: { params: friendParams, body: reactBody }, config: HAND, preHandler: [requireAuth, requireOpenHere('friends')] }, async (req) =>
    visits.react(req.user!.id, req.params.id, req.body.reaction),
  );

  /** Waters a thirsty thing in a friend's garden. 404 GARDEN_NOT_FOUND, 409 GARDEN_NOT_THIRSTY, GARDEN_HELPED, GARDEN_HELPS_USED or GARDEN_HELPS_FULL. */
  app.post('/gardens/:id/water', { schema: { params: friendParams, body: helpBody }, config: HAND, preHandler: [requireAuth, requireOpenHere('friends')] }, async (req) =>
    visits.water(req.user!.id, req.params.id, req.body.u, req.body.v),
  );
}
