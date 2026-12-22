import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { SECURITY_CATEGORIES, SECURITY_SEVERITIES } from '@kurda/shared';
import { requireAuth } from '../plugins/auth.js';
import { requireStepUp } from '../admin/routes.js';
import type { AdminTotpService } from '../admin/totp-service.js';
import type { SecurityLogReader } from './search.js';
import { requirePermission } from '../admin/permissions.js';

const eventsQuery = z.object({
  severity: z.enum(SECURITY_SEVERITIES).optional(),
  category: z.enum(SECURITY_CATEGORIES).optional(),
  kind: z
    .string()
    .regex(/^[a-z0-9]+\.([a-z0-9_]+)?$/)
    .max(60)
    .optional(),
  userId: lowerUuid().optional(),
  network: z
    .string()
    .regex(/^[a-f0-9]{16,128}$/)
    .optional(),
  open: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  since: z.coerce.date().optional(),
  until: z.coerce.date().optional(),
  beforeId: lowerUuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

const reviewBody = z
  .object({
    eventIds: z.array(lowerUuid()).min(1).max(200).optional(),
    kind: z
      .string()
      .regex(/^[a-z0-9]+\.[a-z0-9_]+$/)
      .max(60)
      .optional(),
    all: z.literal(true).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((b) => [b.eventIds, b.kind, b.all].filter((v) => v !== undefined).length === 1, {
    message: 'say which alerts: eventIds, kind or all',
  });

const revealBody = z.object({ reason: z.string().trim().min(5).max(300) });
const idParam = z.object({ id: lowerUuid() });

/**
 * The security log in the admin console, for staff holding its permission behind the second factor: reading it, marking alerts
 * reviewed, and revealing an event's address with a reason, the reveal itself recorded here and in the audit trail.
 */
export function registerSecurityLogRoutes(server: FastifyInstance, reader: SecurityLogReader, totp: AdminTotpService): void {
  const app = zodRoutes(server);
  const canRead = [requireAuth, requirePermission('security.view')];

  app.get('/admin/security/summary', { config: { skipValidation: true }, preHandler: canRead }, async () => reader.summary());

  app.get('/admin/security/events', { schema: { querystring: eventsQuery }, preHandler: canRead }, async (req) => {
    const q = req.query;
    return { events: await reader.search(q) };
  });

  app.post('/admin/security/alerts/review', { schema: { body: reviewBody }, preHandler: canRead }, async (req) => {
    const b = req.body;
    return { reviewed: await reader.review(req.user!.id, b, b.note || null) };
  });

  app.post(
    '/admin/security/events/:id/reveal-address',
    { schema: { params: idParam, body: revealBody }, config: { rateLimit: { max: 20, windowMs: 60 * 60_000 } }, preHandler: [...canRead, requireStepUp(totp)] },
    async (req, reply) => {
      const { id } = req.params;
      const address = await reader.revealAddress(id, req.body.reason);
      if (address === undefined) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such event', requestId: req.id });
      return { address };
    },
  );
}
