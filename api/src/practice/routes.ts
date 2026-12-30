import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { PRACTICE_MODES } from '@kurda/shared';
import { checksQuery } from '../content/checks.js';
import { finishBody, givenAnswers } from '../content/given.js';
import { requireAuth } from '../plugins/auth.js';
import { PracticeService, PRACTICE_TARGET } from './service.js';
import { BotDetectionService } from '../antibot/service.js';
import { humanCheckGate } from '../antibot/human-check.js';
import type { XpService } from '../xp/service.js';
import type { MilestoneRecorder } from '../achievements/service.js';
import type { LearningTogether } from '../together/service.js';

const answerBody = z.object({
  exerciseId: lowerUuid(),
  answer: z.unknown(),
});

/**
 * Optional: practise exactly these exercises ("practise these now" after a lesson), or a kind of practice (`mode`; a
 * unit review names the unit). No body, or neither, is the ordinary review.
 */
const startBody = z
  .object({
    exerciseIds: z.array(lowerUuid()).min(1).max(PRACTICE_TARGET).optional(),
    mode: z.enum(PRACTICE_MODES).optional(),
    unitId: lowerUuid().optional(),
  })
  .refine((b) => !(b.exerciseIds && b.mode), { message: 'exerciseIds are a session of their own, without a mode', path: ['mode'] })
  .refine((b) => (b.mode === 'unit') === (b.unitId !== undefined), { message: 'a unit review, and only a unit review, names its unit', path: ['unitId'] })
  .nullish();

export function registerPracticeRoutes(server: FastifyInstance, xp?: XpService, milestones?: MilestoneRecorder, together?: LearningTogether): void {
  const app = zodRoutes(server);
  const practice = new PracticeService(app.db, { xp, milestones, together });
  // a new review waits for an account the bot scoring asks to show a person is there
  const checked = humanCheckGate(new BotDetectionService(app.db));

  /** One-tap: generate a practice session of the kind asked (or an empty-state suggestion). */
  app.post(
    '/practice/session',
    { schema: { body: startBody, querystring: checksQuery }, preHandler: [requireAuth, checked] },
    async (req) => practice.start(req.user!.id, req.body ?? {}, req.query.checks === '1'),
  );

  /** What the practice hub shows before anything starts, in one statement. */
  app.get('/practice/hub', { preHandler: requireAuth }, async (req) => practice.hub(req.user!.id));

  /** Come back to a practice session: its items, and what has been answered (resume). */
  app.get(
    '/practice/sessions/:id',
    { schema: { params: z.object({ id: lowerUuid() }), querystring: checksQuery }, preHandler: requireAuth },
    async (req) => practice.view(req.params.id, req.user!.id, req.query.checks === '1'),
  );

  /** How many items are due, and any unfinished review, for a "Review" entry to show before one starts. */
  app.get('/practice/due', { preHandler: requireAuth }, async (req) => practice.due(req.user!.id));

  /** A second try at an item already answered here: graded, never recorded. */
  app.post(
    '/practice/sessions/:id/retry',
    { schema: { params: z.object({ id: lowerUuid() }), body: answerBody }, preHandler: requireAuth },
    async (req) => {
      const { id } = req.params;
      const body = req.body;
      return practice.retry(id, req.user!.id, body.exerciseId, body.answer);
    },
  );

  /** Grade one review answer; updates SM-2 strength. */
  app.post(
    '/practice/sessions/:id/answers',
    { schema: { params: z.object({ id: lowerUuid() }), body: answerBody }, preHandler: requireAuth },
    async (req) => {
      const { id } = req.params;
      const body = req.body;
      return practice.submitAnswer(id, req.user!.id, body.exerciseId, body.answer);
    },
  );

  /** The answers an app judged itself, sent before the finish (the review left part way): graded and recorded together. */
  app.put(
    '/practice/sessions/:id/answers',
    { schema: { params: z.object({ id: lowerUuid() }), body: z.object({ answers: givenAnswers }) }, preHandler: requireAuth },
    async (req) => practice.submitAnswers(req.params.id, req.user!.id, req.body.answers),
  );

  /** Finishes the review, with the answers not sent yet, and returns the summary: reduced XP, the streak, and the misses with their answers. */
  app.post(
    '/practice/sessions/:id/complete',
    { schema: { params: z.object({ id: lowerUuid() }), body: finishBody }, preHandler: requireAuth },
    async (req) => practice.complete(req.params.id, req.user!.id, req.body?.answers),
  );
}
