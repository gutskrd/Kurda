import { z } from 'zod';
import type { BotDetectionService } from '../antibot/service.js';
import { defineJob, type JobDefinition } from './registry.js';

/**
 * Once a day, every account with enough lesson and review answers in the last week is scored for bot-likeness
 * (antibot/service.ts); the flagged ones wait in the moderation queue for a person. Scheduled with the other
 * housekeeping (jobs/maintenance.ts).
 */

export const BOT_SCORING_JOB_NAME = 'bot-scoring';
export const BOT_SCORING_INTERVAL_MS = 24 * 3_600_000;

export function makeBotScoringJob(bots: BotDetectionService): JobDefinition<Record<string, never>> {
  return defineJob({
    name: BOT_SCORING_JOB_NAME,
    schema: z.object({}),
    handler: async (_payload, ctx) => {
      const scored = await bots.scoreActive();
      ctx.log.info({ scored }, 'accounts scored for bot-likeness');
    },
  });
}
