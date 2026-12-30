/** What a solo round is asked with, wherever its routes are (games/routes.ts, and the proverbs' in lore/routes.ts). */
import { z } from 'zod';
import { SOLO_MAX_ATTEMPTS, SOLO_ROUND_ITEMS } from '@kurda/shared';

export const answerBody = z.object({
  index: z.number().int().min(0).max(SOLO_ROUND_ITEMS * 4),
  answer: z.unknown(),
  attempt: z.number().int().min(1).max(SOLO_MAX_ATTEMPTS).optional(),
});

/** `checks` is for an app that judges the round itself. */
export const checksAsk = { checks: z.boolean().optional() };
export const viewQuery = z.object({ checks: z.literal('1').optional() });

const tries = z.array(answerBody).max(SOLO_ROUND_ITEMS * 4 * SOLO_MAX_ATTEMPTS);
export const triesBody = z.object({ tries });
/** Nothing is sent with it but the tries of a round the app judged itself. */
export const finishBody = z.object({ tries: tries.optional() }).nullish();
