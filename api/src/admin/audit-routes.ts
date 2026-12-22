import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { uncheckedString } from '../plugins/unchecked.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { AuditService } from './audit-service.js';
import { checkAuditChain, type AuditChainReport } from './audit-chain.js';
import { auditActionName, auditTargetId, auditTargetType, isAuditableAdminMutation, staffActionOf } from './audit-action.js';
import { isStaffRoute } from './admin-gate.js';
import { requirePermission } from './permissions.js';

const searchQuery = z.object({
  adminId: lowerUuid().optional(),
  action: z.string().max(120).optional(),
  targetId: z.string().max(200).optional(),
  beforeId: lowerUuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

/** How long one integrity check answers for. */
const INTEGRITY_FRESH_MS = 30_000;

/**
 * Automatic audit logging: an onResponse hook records every successful admin mutation (no per-route opt-in), and every
 * staff action on someone else's content through a member route (audit-action.ts `markStaffAction`), plus a
 * search endpoint for staff holding the audit permission. An append-only DB trigger keeps the trail unalterable, and the
 * integrity check walks its hash chain (audit-chain.ts).
 */
export function registerAuditLog(server: FastifyInstance, audit: AuditService): void {
  const app = zodRoutes(server);
  app.addHook('onResponse', async (req, reply) => {
    const routeUrl = req.routeOptions?.url ?? req.url;
    const onContent = staffActionOf(req);
    if (!req.user || !isAuditableAdminMutation(req.method, routeUrl, reply.statusCode, isStaffRoute(server, routeUrl), onContent !== null)) return;
    // moderation routes say why in `note` as often as in `reason`
    const why = uncheckedString(req.body, 'reason') ?? uncheckedString(req.body, 'note') ?? null;
    try {
      await audit.record(app.db, {
        adminId: req.user.id,
        action: auditActionName(req.method, routeUrl, req.body),
        targetType: onContent?.targetType ?? auditTargetType(routeUrl),
        targetId: onContent?.targetId ?? auditTargetId(req.params),
        reason: why,
        requestId: String(req.id),
        request: req,
      });
    } catch (err) {
      // never break the response over an audit write; surface it loudly instead
      app.log.error({ err, action: routeUrl }, 'admin audit write failed');
    }
  });

  app.get(
    '/admin/audit',
    { schema: { querystring: searchQuery }, preHandler: [requireAuth, requirePermission('audit.view')] },
    async (req) => {
      const q = req.query;
      return { entries: await audit.search(q) };
    },
  );

  // A check reads every kept entry, so one runs at a time and its answer stands for a short while.
  let latest: { at: number; report: Promise<AuditChainReport> } | null = null;
  app.get('/admin/audit/integrity', { preHandler: [requireAuth, requirePermission('audit.view')] }, async () => {
    if (!latest || Date.now() - latest.at > INTEGRITY_FRESH_MS) {
      const report = checkAuditChain(app.db);
      latest = { at: Date.now(), report };
      report.catch(() => {
        if (latest?.report === report) latest = null;
      });
    }
    return { ...(await latest.report), checkedAt: new Date(latest.at) };
  });
}
