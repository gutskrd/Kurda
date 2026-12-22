import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';

/** Moderators, superadmins and the legacy admin role. */
const moderators = [requireAuth, requirePermission('moderation.act')];
import type { AiModerationService } from './ai-service.js';
import type { ImageModerationService } from './image-moderation-service.js';
import type { PictureReviewService } from './pictures-service.js';
import { requirePermission } from '../admin/permissions.js';

/**
 * Admin routes for the automated moderation tier: the pending-flags feed (the automated half of the queue) and the
 * reversal path, so a moderator can confirm or overturn any auto-action.
 */
export function registerAiModerationRoutes(server: FastifyInstance, ai: AiModerationService): void {
  const app = zodRoutes(server);
  app.get(
    '/admin/moderation/flags',
    { config: { skipValidation: true }, preHandler: moderators },
    async () => ({ flags: await ai.pending() }),
  );

  app.post(
    '/admin/moderation/flags/:id/resolve',
    {
      schema: {
        params: z.object({ id: lowerUuid() }),
        body: z.object({ outcome: z.enum(['actioned', 'reversed']) }),
      },
      preHandler: moderators,
    },
    async (req, reply) => {
      const { id } = req.params;
      const { outcome } = req.body;
      const ok = await ai.resolve(id, req.user!.id, outcome);
      if (!ok) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no pending flag with that id' });
      return { resolved: true, outcome };
    },
  );
}

/**
 * Admin routes for the automatic image-scan tier: the pending image-flag feed, each with its case, and its two buttons,
 * decided as the Picture checks page decides (pictures-service.ts `resolveFlag`): `actioned` removes the picture with a
 * removal notice and appeal for its owner, `reversed` approves it. A child-safety flag is refused here (403); it is
 * decided from its case.
 */
export function registerImageModerationRoutes(server: FastifyInstance, images: ImageModerationService, pictures: PictureReviewService): void {
  const app = zodRoutes(server);
  app.get(
    '/admin/moderation/image-flags',
    { config: { skipValidation: true }, preHandler: moderators },
    async () => ({ flags: await images.pending() }),
  );

  app.post(
    '/admin/moderation/image-flags/:id/resolve',
    {
      schema: {
        params: z.object({ id: lowerUuid() }),
        body: z.object({ outcome: z.enum(['actioned', 'reversed']) }),
      },
      preHandler: moderators,
    },
    async (req, reply) => {
      const { id } = req.params;
      const { outcome } = req.body;
      const ok = await pictures.resolveFlag(id, req.user!.id, outcome);
      if (!ok) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no pending image flag with that id' });
      return { resolved: true, outcome };
    },
  );
}
