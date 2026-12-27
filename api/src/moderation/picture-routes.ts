import type { FastifyInstance, FastifyReply } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { PICTURE_CASE_VIEWS, PICTURE_REVIEW_NOTE_MAX, REPORT_CATEGORY_KEYS } from '@kurda/shared';
import { AuditService } from '../admin/audit-service.js';
import type { MessageAccessService } from '../message-access/service.js';
import { requireAccount, requireAuth } from '../plugins/auth.js';
import type { CasesService } from './cases-service.js';
import type { StoredPicture } from './picture-release.js';
import type { PictureReviewService } from './pictures-service.js';
import { requirePermission } from '../admin/permissions.js';

const idParam = z.object({ id: lowerUuid() });
const note = z.string().trim().max(1000).optional();
const decideBody = z.discriminatedUnion('decision', [
  z.object({ decision: z.literal('approve'), note }),
  z.object({ decision: z.literal('remove'), policy: z.enum(REPORT_CATEGORY_KEYS), note }),
]);
const listQuery = z.object({
  view: z.enum(PICTURE_CASE_VIEWS).optional(),
  cursor: z.string().max(500).optional(),
});

/** A picture's bytes for a moderator's console: never cached, never sniffed into something else. */
export function sendStoredPicture(reply: FastifyReply, file: StoredPicture): FastifyReply {
  return reply
    .header('content-type', file.contentType)
    .header('cache-control', 'no-store')
    .header('x-content-type-options', 'nosniff')
    .header('content-disposition', 'inline')
    .send(file.bytes);
}

/**
 * The Picture checks page and asking for a person. Admin routes need the `moderation.act` capability and, under
 * /admin, a verified second factor; decisions are audited by the admin audit hook, and every fetch of a picture's bytes
 * writes its own audit entry, since a GET is not otherwise audited. The case-evidence bytes route serves the case view
 * the same way, so evidence shows under the console's image policy. A letter's drawing and its words are a letter read,
 * so the list, the picture and the case's file record them on the Access log as a case does.
 */
export function registerPictureRoutes(
  server: FastifyInstance,
  deps: { pictures: PictureReviewService; cases: CasesService; access: MessageAccessService },
): void {
  const app = zodRoutes(server);
  const { pictures, cases, access } = deps;
  const guard = [requireAuth, requirePermission('moderation.act')];
  const audit = new AuditService(app.db);
  const audited = (adminId: string, action: string, caseId: string, requestId: string, after?: unknown) =>
    audit
      .record(app.db, { adminId, action, targetType: 'moderation_case', targetId: caseId, requestId, after })
      .catch((err) => app.log.error({ err, caseId }, 'admin audit write failed'));

  app.get('/admin/pictures', { schema: { querystring: listQuery }, preHandler: guard }, async (req) => {
    const q = req.query;
    const list = await pictures.list(q.view ?? 'waiting', q.cursor, req.user!.id);
    const letters = list.items.filter((i) => i.surface === 'letter');
    await access.casesRead(
      req.user!.id,
      letters.map((i) => ({ id: i.caseId, source: 'image_flag' as const, subject_user_id: i.owner?.id ?? null })),
      String(req.id),
    );
    return list;
  });

  app.get('/admin/pictures/:id/image', { schema: { params: idParam }, preHandler: guard }, async (req, reply) => {
    const { id } = req.params;
    const file = await pictures.image(id, req.user!.id);
    await audited(req.user!.id, 'GET /admin/pictures/:id/image', id, String(req.id));
    const c = await cases.find(app.db, id);
    if (c) await access.caseRead(req.user!.id, c, String(req.id));
    return sendStoredPicture(reply, file);
  });

  app.post('/admin/pictures/:id/decide', { schema: { params: idParam, body: decideBody }, preHandler: guard }, async (req) => {
    await pictures.decide(req.params.id, req.user!.id, req.body);
    return { ok: true };
  });

  app.get(
    '/admin/moderation/cases/:id/media',
    { schema: { params: idParam, querystring: z.object({ key: z.string().min(1).max(512) }) }, preHandler: guard },
    async (req, reply) => {
      const { id } = req.params;
      const { key } = req.query;
      const file = await cases.evidenceFile(id, key, req.user!.id);
      await audited(req.user!.id, 'GET /admin/moderation/cases/:id/media', id, String(req.id), { key });
      // a letter's drawing is a letter read, as the case itself is
      const c = await cases.find(app.db, id);
      if (c) await access.caseRead(req.user!.id, c, String(req.id));
      return sendStoredPicture(reply, file);
    },
  );

  // Somebody's profile picture as it is now, for the case about them and their page.
  app.get('/admin/users/:id/photo', { schema: { params: idParam }, preHandler: guard }, async (req, reply) => {
    const file = await pictures.profilePhoto(req.params.id);
    await audit
      .record(app.db, { adminId: req.user!.id, action: 'GET /admin/users/:id/photo', targetType: 'user', targetId: req.params.id, requestId: String(req.id) })
      .catch((err) => app.log.error({ err }, 'admin audit write failed'));
    return sendStoredPicture(reply, file);
  });

  app.post(
    '/me/picture-reviews/:id',
    {
      // any id that is not one of yours is "not found", so it is not checked for shape here
      schema: { params: z.object({ id: z.string().min(1).max(64) }), body: z.object({ note: z.string().max(PICTURE_REVIEW_NOTE_MAX).optional() }).nullish() },
      // a person asks about their own refusals, a few an hour at most
      config: { rateLimit: { max: 5, windowMs: 60 * 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req, reply) => {
      const body = req.body;
      await pictures.ask(req.user!.id, req.params.id, body?.note);
      return reply.code(202).send({ ok: true });
    },
  );
}
