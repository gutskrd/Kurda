import type { FastifyRequest } from 'fastify';
import { AppError } from '../plugins/errors.js';
import type { BotDetectionService } from './service.js';

/**
 * What the bot scoring asks of an account it finds suspicious but not certain (antibot/scoring.ts): before a new lesson,
 * review or offline download, a person passes the same short check as at sign-up (POST /antibot/challenge), which the
 * apps show and then ask again. A child's profile is left out, since it appears in no ranking a script could climb.
 */
export function humanCheckGate(bots: Pick<BotDetectionService, 'requiresChallenge'>) {
  return async (req: FastifyRequest): Promise<void> => {
    const user = req.user;
    if (!user || user.child) return;
    if (await bots.requiresChallenge(user.id)) throw new AppError('HUMAN_CHECK_REQUIRED', 403, 'pass the short check to go on');
  };
}
