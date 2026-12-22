import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAccount, requireAuth } from '../plugins/auth.js';

/** Moderators, superadmins and the legacy admin role. */
const moderators = [requireAuth, requirePermission('moderation.act')];
import type { ModerationService } from './service.js';
import { requirePermission } from '../admin/permissions.js';

/** Message reporting, and resolving the old table's reports; their feed is gone, since new reports are cases. */
export function registerModerationRoutes(server: FastifyInstance, moderation: ModerationService): void {
  const app = zodRoutes(server);
  /** Report a message; captures ~10 surrounding messages as context. */
  app.post(
    '/chat/reports',
    {
      schema: {
        body: z.object({
          messageType: z.enum(['dm', 'group']),
          messageId: lowerUuid(),
          reason: z.string().max(300).optional(),
        }),
      },
      config: { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => {
      const { messageType, messageId, reason } = req.body;
      return moderation.report(req.user!.id, messageType, messageId, reason);
    },
  );

  /** Admin: resolve a report ('actioned' records an offense against the author). */
  app.post(
    '/admin/moderation/reports/:id/resolve',
    {
      schema: { params: z.object({ id: lowerUuid() }), body: z.object({ action: z.enum(['actioned', 'dismissed']) }) },
      preHandler: moderators,
    },
    async (req) => {
      const { id } = req.params;
      const { action } = req.body;
      await moderation.resolveReport(id, action, req.user!.id);
      return { ok: true };
    },
  );
}
