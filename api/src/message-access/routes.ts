import type { FastifyInstance, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import {
  REVIEW_CONVERSATION_KINDS,
  SAFETY_REVIEW_NOTE_MAX,
  SAFETY_REVIEW_NOTE_MIN,
  SAFETY_REVIEW_READS_PER_HOUR,
  SAFETY_REVIEW_REASONS,
} from '@kurda/shared';
import { requireStepUp } from '../admin/routes.js';
import { lowerUuid } from '../http/ids.js';
import type { AdminTotpService } from '../admin/totp-service.js';
import { requireAuth } from '../plugins/auth.js';
import type { MessageAccessService, Viewer } from './service.js';
import { requirePermission } from '../admin/permissions.js';

const idParam = z.object({ id: lowerUuid() });
const grantBody = z.object({
  reason: z.enum(SAFETY_REVIEW_REASONS),
  note: z.string().trim().min(SAFETY_REVIEW_NOTE_MIN).max(SAFETY_REVIEW_NOTE_MAX),
  reviewerId: lowerUuid().optional(),
  caseId: lowerUuid().optional(),
});
const conversationParams = z.object({ id: lowerUuid(), kind: z.enum(REVIEW_CONVERSATION_KINDS), conversationId: lowerUuid() });
const pageQuery = z.object({ before: lowerUuid().optional() });
const logQuery = z.object({ before: lowerUuid().optional(), limit: z.coerce.number().int().min(1).max(200).optional() });
// an empty POST arrives with no body at all
const noBody = z.object({}).nullish();

/**
 * Reading a review a page at a time is a person reading, not a copy being taken: the list and the conversations share
 * one budget an hour, counted in this process while the shared store is down. The service counts again in the database.
 */
const READ_LIMIT = {
  max: SAFETY_REVIEW_READS_PER_HOUR,
  windowMs: 60 * 60_000,
  per: 'user-or-ip' as const,
  onStoreDown: 'local' as const,
  bucket: 'safety-review-read',
};

const viewerOf = (req: FastifyRequest): Viewer => ({ id: req.user!.id, superadmin: req.user!.roles.includes('superadmin') });

/**
 * Safety reviews and the Access log, behind the console's second factor. Only a superadmin opens a review, at most a
 * few an hour on top of the service's daily count; only its reader opens what it covers; and the superadmins read the
 * Access log, so nobody reads private messages unseen, while the log itself stays out of wider staff hands.
 */
export function registerMessageAccessRoutes(server: FastifyInstance, access: MessageAccessService, totp: AdminTotpService): void {
  const app = zodRoutes(server);
  const moderators = [requireAuth, requirePermission('moderation.act')];

  app.post(
    '/admin/users/:id/safety-reviews',
    {
      schema: { params: idParam, body: grantBody },
      config: { rateLimit: { max: 5, windowMs: 60 * 60_000, per: 'user-or-ip' as const, onStoreDown: 'local' as const } },
      // opening someone's private messages is asked again of the person, not only of the session
      preHandler: [requireAuth, requirePermission('messages.grant'), requireStepUp(totp)],
    },
    async (req, reply) => {
      const review = await access.grant(req.user!.id, req.params.id, req.body, String(req.id));
      return reply.code(201).send({ review });
    },
  );

  app.get('/admin/safety-reviews', { config: { skipValidation: true }, preHandler: moderators }, async (req) => ({
    reviews: await access.openReviews(viewerOf(req)),
  }));

  app.post('/admin/safety-reviews/:id/end', { schema: { params: idParam, body: noBody }, preHandler: moderators }, async (req) => ({
    review: await access.end(req.params.id, viewerOf(req), String(req.id)),
  }));

  app.get('/admin/safety-reviews/:id', { schema: { params: idParam }, config: { rateLimit: READ_LIMIT }, preHandler: moderators }, async (req) =>
    access.opened(req.params.id, req.user!.id, String(req.id)),
  );

  app.get(
    '/admin/safety-reviews/:id/conversations/:kind/:conversationId',
    { schema: { params: conversationParams, querystring: pageQuery }, config: { rateLimit: READ_LIMIT }, preHandler: moderators },
    async (req) => {
      const p = req.params;
      const { before } = req.query;
      return access.read(p.id, req.user!.id, p.kind, p.conversationId, before ?? null, String(req.id));
    },
  );

  app.get(
    '/admin/message-access/log',
    { schema: { querystring: logQuery }, preHandler: [requireAuth, requirePermission('messages.grant')] },
    async (req) => {
      const q = req.query;
      return access.log(viewerOf(req), q.before ?? null, q.limit);
    },
  );
}
