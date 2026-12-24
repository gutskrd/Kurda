import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { zodRoutes } from '../plugins/zod-provider.js';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { requirePermission } from '../admin/permissions.js';
import { LibraryCommentService } from './comment-service.js';
import { quietFirstPosts } from './first-posts.js';

const answerBody = z.object({ body: z.string().trim().min(1).max(500) });

/** The console's first posts nobody has answered yet, and answering one: the comment carries the person's own name and face, never a team's. */
export function registerFirstPostRoutes(server: FastifyInstance, comments = new LibraryCommentService(server.db)): void {
  const app = zodRoutes(server);
  const hosts = [requireAuth, requirePermission('people.welcome')];

  app.get('/admin/first-posts', { preHandler: hosts }, async (req) =>
    quietFirstPosts(app.db, req.user!.id, (key) => (app.storage ? app.storage.publicUrl(key) : null)),
  );

  app.post(
    '/admin/first-posts/:id/answer',
    { schema: { params: z.object({ id: lowerUuid() }), body: answerBody }, preHandler: hosts },
    async (req, reply) => {
      const res = await comments.create(req.params.id, req.user!.id, 'user', { body: req.body.body });
      if (res.ok) return reply.code(201).send({ id: res.comment.id });
      if (res.reason === 'replies-closed') return reply.code(403).send({ code: 'REPLIES_CLOSED', message: 'its author has closed replies since' });
      return reply.code(404).send({ code: 'NOT_FOUND', message: 'this post is no longer there' });
    },
  );
}
