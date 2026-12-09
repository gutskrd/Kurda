import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { requireParental } from '../parental/supervision.js';
import type { ActivityService } from './service.js';

/** Congratulations on a friend's milestone. */
export function registerActivityRoutes(server: FastifyInstance, activity: ActivityService): void {
  const app = zodRoutes(server);
  /** Congratulate a friend's milestone (idempotent). */
  app.post(
    '/activity/:eventId/congrats',
    {
      schema: { params: z.object({ eventId: lowerUuid() }) },
      config: { skipValidation: true, rateLimit: { max: 60, windowMs: 60_000 } },
      preHandler: [requireAccount, requireParental('posts')],
    },
    async (req, reply) => {
      const congrats = await activity.congratulate(req.user!.id, req.params.eventId);
      // An event the caller is not shown answers like an id that does not exist.
      if (congrats === null) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such event' });
      return { congrats };
    },
  );
}
