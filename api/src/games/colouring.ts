import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireAuth } from '../plugins/auth.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { dailyPlayFor } from '../plus/daily-play.js';

/**
 * Rengok, the colouring game (shared/src/games/colouring): its pictures and its checking are in the app, so the server
 * only hears that a picture was painted to the end, which is the day's round of it.
 *
 *   POST /games/colouring/finished   (30 a minute)
 *
 * The phone holds every answer, so nothing is ever paid or rated for a picture.
 */

const noBody = z.object({}).nullish();
const FINISHED_PER_MINUTE = 30;

export function registerColouringRoutes(server: FastifyInstance): void {
  zodRoutes(server).post(
    '/games/colouring/finished',
    { schema: { body: noBody }, config: { rateLimit: { max: FINISHED_PER_MINUTE, windowMs: 60_000 } }, preHandler: requireAuth },
    async (req) => {
      await dailyPlayFor(server).take(req.user!.id, 'colouring', { whole: true });
      return { finished: true };
    },
  );
}
