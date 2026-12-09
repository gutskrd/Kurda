import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { requireAdmin } from './routes.js';
import type { AdminTotpService } from './totp-service.js';
import { AuditService } from './audit-service.js';
import { auditActionName, auditTargetId, auditTargetType, isAuditableAdminMutation, staffActionOf } from './audit-action.js';
import { isStaffRoute } from './admin-gate.js';

const searchQuery = z.object({
  adminId: lowerUuid().optional(),
  action: z.string().max(120).optional(),
  targetId: z.string().max(200).optional(),
  beforeId: lowerUuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

/**
 * Automatic audit logging: an onResponse hook records every successful admin mutation (no per-route opt-in), and every
 * staff action on someone else's content through a member route (audit-action.ts `markStaffAction`), plus a
 * superadmin-only search endpoint. An append-only DB trigger keeps the trail unalterable.
 */
export function registerAuditLog(server: FastifyInstance, audit: AuditService, totp: AdminTotpService): void {
  const app = zodRoutes(server);
  app.addHook('onResponse', async (req, reply) => {
    const routeUrl = req.routeOptions?.url ?? req.url;
    const onContent = staffActionOf(req);
    if (!req.user || !isAuditableAdminMutation(req.method, routeUrl, reply.statusCode, isStaffRoute(server, routeUrl), onContent !== null)) return;
    const body = req.body as { reason?: unknown; note?: unknown } | undefined;
    // moderation routes say why in `note` as often as in `reason`
    const why = typeof body?.reason === 'string' ? body.reason : typeof body?.note === 'string' ? body.note : null;
    try {
      await audit.record(app.db, {
        adminId: req.user.id,
        action: auditActionName(req.method, routeUrl, req.body),
        targetType: onContent?.targetType ?? auditTargetType(routeUrl),
        targetId: onContent?.targetId ?? auditTargetId(req.params),
        reason: why,
        requestId: String(req.id),
      });
    } catch (err) {
      // never break the response over an audit write; surface it loudly instead
      app.log.error({ err, action: routeUrl }, 'admin audit write failed');
    }
  });

  app.get(
    '/admin/audit',
    { schema: { querystring: searchQuery }, preHandler: [requireAuth, requireAdmin(totp, 'superadmin')] },
    async (req) => {
      const q = req.query;
      return { entries: await audit.search(q) };
    },
  );
}
