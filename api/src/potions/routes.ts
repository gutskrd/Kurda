import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireAuth } from '../plugins/auth.js';
import { potionShelf } from './service.js';

/** The learner's potions, earned by learning and drunk in lessons (service.ts). */
export function registerPotionRoutes(server: FastifyInstance): void {
  const app = zodRoutes(server);
  /** How many of each potion the learner holds; a first look gives the welcome ones. */
  app.get('/me/potions', { preHandler: requireAuth }, async (req) => potionShelf(app.db, req.user!.id));
}
