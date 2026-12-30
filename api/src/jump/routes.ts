import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { checksQuery } from '../content/checks.js';
import { requireAuth } from '../plugins/auth.js';
import { PathJumpService } from './service.js';

const params = z.object({ courseId: lowerUuid() });
const body = z.object({ unitId: lowerUuid() });

/**
 * Jumping ahead on the lesson path (jump/service.ts). Only the start is here: the test is answered and finished as a
 * practice session (`/practice/sessions/:id/answers`, `/retry`, `/complete`), and finishing says whether the unit
 * opened.
 */
export function registerPathJumpRoutes(server: FastifyInstance): void {
  const app = zodRoutes(server);
  const jumps = new PathJumpService(app.db);

  /** Start a test that opens `unitId`, or open the one left unfinished today. */
  app.post(
    '/courses/:courseId/jump',
    {
      schema: { params, body, querystring: checksQuery },
      // each start reads the whole course map; the daily tries per unit are the real limit
      config: { rateLimit: { max: 30, windowMs: 60 * 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAuth,
    },
    async (req) => {
      const { courseId } = req.params;
      const { unitId } = req.body;
      return jumps.start(req.user!.id, courseId, unitId, req.query.checks === '1');
    },
  );
}
