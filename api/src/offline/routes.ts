/**
 * Offline lessons (service.ts): a member downloads a unit in one request, and the phone sends each lesson played offline
 * once it is online again.
 *
 *   GET  /offline/units/:id   a unit's lessons, their answer checks and recordings; 403 OFFLINE_MEMBERS_ONLY for non-members
 *   POST /offline/attempts    one lesson played offline, graded again and counted once
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import type { LessonSessionService } from '../content/sessions.js';
import { OfflineService } from './service.js';

/** A phone's time as it sends it: ISO 8601, parsed by the service, which refuses what does not parse. */
const phoneTime = z.string().min(1).max(40);

const attemptBody = z.object({
  attemptId: lowerUuid(),
  downloadId: lowerUuid(),
  lessonId: lowerUuid(),
  startedAt: phoneTime,
  finishedAt: phoneTime,
  sentAt: phoneTime,
  // a lesson's exercises, each answered once; a second try is never sent, as it counts for nothing
  answers: z.array(z.object({ exerciseId: lowerUuid(), answer: z.unknown(), answeredAt: phoneTime })).max(100),
  // from an app that shows hearts; older apps play without them
  hearts: z.literal(true).optional(),
});

/** Downloading is the only way answer checks leave the server, so a member is held to a few units an hour. */
const DOWNLOAD_RATE = { max: 12, windowMs: 60 * 60_000, per: 'user-or-ip' as const };
/** A phone back online sends what it kept in a row, so sending allows a busy minute; each attempt is counted once anyway. */
const SEND_RATE = { max: 60, windowMs: 60_000, per: 'user-or-ip' as const };

/** `checked` holds a download back from an account owing the human check (antibot/human-check.ts); sending what was played never waits. */
export function registerOfflineRoutes(server: FastifyInstance, sessions: LessonSessionService, checked?: (req: FastifyRequest) => Promise<void>): void {
  const app = zodRoutes(server);
  const offline = new OfflineService(app.db, sessions);

  app.get(
    '/offline/units/:id',
    { schema: { params: z.object({ id: lowerUuid() }) }, preHandler: checked ? [requireAuth, checked] : requireAuth, config: { rateLimit: DOWNLOAD_RATE } },
    async (req) => offline.download(req.user!.id, req.params.id),
  );

  app.post(
    '/offline/attempts',
    { schema: { body: attemptBody }, preHandler: requireAuth, config: { rateLimit: SEND_RATE } },
    async (req) => offline.sync(req.user!.id, req.body),
  );
}
