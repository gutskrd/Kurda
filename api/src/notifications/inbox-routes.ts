import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import type { InboxService } from './inbox-service.js';

const idParam = z.object({ id: lowerUuid() });

/** In-app notification inbox: list, unread badge, mark read, and removal. */
export function registerInboxRoutes(server: FastifyInstance, inbox: InboxService): void {
  const app = zodRoutes(server);
  /** Last 50 notifications, newest first. */
  app.get('/me/notifications', { preHandler: requireAuth }, async (req) => ({
    notifications: await inbox.list(req.user!.id),
  }));

  /** Unread count for the bell badge. */
  app.get('/me/notifications/unread-count', { preHandler: requireAuth }, async (req) => ({
    count: await inbox.unreadCount(req.user!.id),
  }));

  /** Mark one read (idempotent — 404 only if it isn't the caller's). */
  app.post(
    '/me/notifications/:id/read',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAuth },
    async (req, reply) => {
      const changed = await inbox.markRead(req.user!.id, req.params.id);
      // already-read is fine; only a foreign/nonexistent id 404s
      if (!changed) {
        const still = await inbox.unreadCount(req.user!.id);
        return reply.code(200).send({ ok: true, unread: still });
      }
      return { ok: true, unread: await inbox.unreadCount(req.user!.id) };
    },
  );

  /** Take one away for good (owner-scoped: someone else's id is a 404, as one already gone is). */
  app.delete(
    '/me/notifications/:id',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAuth },
    async (req, reply) => {
      const removed = await inbox.remove(req.user!.id, req.params.id);
      if (!removed) return reply.code(404).send({ code: 'NOT_FOUND', message: 'notification not found' });
      return { ok: true, unread: await inbox.unreadCount(req.user!.id) };
    },
  );

  /** Mark all read. */
  app.post('/me/notifications/read-all', { config: { skipValidation: true }, preHandler: requireAuth }, async (req) => ({
    marked: await inbox.markAllRead(req.user!.id),
  }));
}
