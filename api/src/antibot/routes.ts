import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import type { AppConfig } from '../config/env.js';
import { verifyCaptcha } from '../auth/captcha.js';
import { AppError } from '../plugins/errors.js';
import type { BotDetectionService } from './service.js';
import { requirePermission } from '../admin/permissions.js';

const userParam = z.object({ userId: lowerUuid() });
const passBody = z.object({ captchaToken: z.string().max(3_000).optional() });
/** Each try asks the check's company once, so a few a minute is plenty for a person and nothing for a script. */
const PASS_RATE = { max: 6, windowMs: 60_000, per: 'user-or-ip' as const };

/**
 * Bot detection routes: whether an account owes the human check and passing it (human-check.ts), admin review, confirm
 * or clear of flagged accounts, and a manual scoring run.
 */
export function registerAntibotRoutes(server: FastifyInstance, bots: BotDetectionService, config: AppConfig): void {
  const app = zodRoutes(server);
  /** Whether this account owes the human check before its next lesson. */
  app.get(
    '/antibot/challenge',
    { config: { skipValidation: true }, preHandler: requireAuth },
    async (req) => ({ required: await bots.requiresChallenge(req.user!.id) }),
  );

  /** The human check passed: the account's lessons go on. Owing none already is a pass too. */
  app.post(
    '/antibot/challenge',
    { schema: { body: passBody }, preHandler: requireAuth, config: { rateLimit: PASS_RATE } },
    async (req) => {
      if (!(await bots.requiresChallenge(req.user!.id))) return { required: false };
      if (!(await verifyCaptcha(config, req.body.captchaToken, req.ip))) throw new AppError('CHALLENGE_FAILED', 403, 'the check did not pass');
      await bots.passChallenge(req.user!.id);
      return { required: false };
    },
  );

  /** Flagged accounts awaiting review (most suspicious first). */
  app.get(
    '/admin/antibot/flagged',
    { config: { skipValidation: true }, preHandler: requirePermission('antibot.review') },
    async () => ({ flagged: await bots.flaggedForReview() }),
  );

  /** Run the scoring job over all active accounts now; it also runs daily (jobs/antibot-jobs.ts). */
  app.post(
    '/admin/antibot/score',
    { config: { skipValidation: true }, preHandler: requirePermission('antibot.review') },
    async () => ({ scored: await bots.scoreActive() }),
  );

  /** Confirm a bot: reverse its XP gains through the ledger. */
  app.post(
    '/admin/antibot/:userId/reverse',
    { schema: { params: userParam }, config: { skipValidation: true }, preHandler: requirePermission('antibot.review') },
    async (req) => ({ reversedXp: await bots.confirmAndReverse(req.params.userId, req.user!.id) }),
  );

  /** Clear a false positive. */
  app.post(
    '/admin/antibot/:userId/clear',
    { schema: { params: userParam }, config: { skipValidation: true }, preHandler: requirePermission('antibot.review') },
    async (req, reply) => {
      const ok = await bots.clear(req.params.userId, req.user!.id);
      if (!ok) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no active bot score for that user' });
      return { cleared: true };
    },
  );
}
