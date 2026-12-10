import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireAuth } from '../plugins/auth.js';
import { potionCount } from './service.js';

/** The learner's potions, found in quest chests and drunk in lessons (service.ts). */
export function registerPotionRoutes(server: FastifyInstance): void {
  const app = zodRoutes(server);
  /** How many potions the learner holds. */
  app.get('/me/potions', { preHandler: requireAuth }, async (req) => ({ potions: await potionCount(app.db, req.user!.id) }));
}
