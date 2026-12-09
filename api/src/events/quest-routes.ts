import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { requireAuth } from '../plugins/auth.js';
import type { QuestService } from './quest-service.js';

const keyParam = z.object({ key: z.string().min(1).max(64) });
const claimParams = z.object({ key: z.string().min(1).max(64), questId: z.string().min(1).max(64) });

const CLAIM_STATUS: Record<string, number> = {
  NO_EVENT: 404,
  NO_QUEST: 404,
  NOT_COMPLETE: 409,
  GRACE_EXPIRED: 410,
};

const CLAIM_MESSAGE: Record<string, string> = {
  NO_EVENT: 'no such event',
  NO_QUEST: 'no such quest',
  NOT_COMPLETE: 'quest not complete',
  GRACE_EXPIRED: 'the claim window has closed',
};

/** Event quest progress and explicit reward claims. */
export function registerQuestRoutes(server: FastifyInstance, quests: QuestService): void {
  const app = zodRoutes(server);
  /** Progress + claim state for every quest of an event. */
  app.get(
    '/events/:key/quests',
    { schema: { params: keyParam }, preHandler: requireAuth },
    async (req, reply) => {
      const { key } = req.params;
      const view = await quests.progress(req.user!.id, key);
      if (!view) return reply.code(404).send({ code: 'NO_EVENT', message: 'no such event' });
      return view;
    },
  );

  /** Claim one quest's reward (idempotent). */
  app.post(
    '/events/:key/quests/:questId/claim',
    {
      schema: { params: claimParams },
      // a claim moves currency: as tight as the daily reward's and the chests'
      config: { skipValidation: true, rateLimit: { max: 10, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAuth,
    },
    async (req, reply) => {
      const { key, questId } = req.params;
      const result = await quests.claim(req.user!.id, key, questId);
      if (!result.ok) {
        return reply
          .code(CLAIM_STATUS[result.code] ?? 400)
          // The flat { code, message } every route answers with, so the apps can tell which refusal it was.
          .send({ code: result.code, message: CLAIM_MESSAGE[result.code] ?? 'cannot claim' });
      }
      return result;
    },
  );
}
