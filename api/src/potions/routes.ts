import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireAuth } from '../plugins/auth.js';
import type { WalletService } from '../wallet/service.js';
import { buyPotion, potionCount } from './service.js';

/** A key that makes a retried purchase buy once. */
const buyBody = z.object({ requestId: z.string().uuid().optional() });

/** The learner's potions, found in quest chests, bought with gems and drunk in lessons (service.ts). */
export function registerPotionRoutes(server: FastifyInstance, wallet: WalletService): void {
  const app = zodRoutes(server);
  /** How many potions the learner holds. */
  app.get('/me/potions', { preHandler: requireAuth }, async (req) => ({ potions: await potionCount(app.db, req.user!.id) }));

  /** Buys a potion for gems: the potions held and the gems left after. 409 POTIONS_FULL, 402 INSUFFICIENT_FUNDS. */
  app.post(
    '/me/potions/buy',
    { schema: { body: buyBody }, config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } }, preHandler: requireAuth },
    async (req) => buyPotion(app.db, wallet, req.user!.id, req.body.requestId),
  );
}
