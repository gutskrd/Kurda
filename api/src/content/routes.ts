import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { LESSON_HEARTS } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { checksQuery } from './checks.js';
import { finishBody, givenAnswers } from './given.js';
import { ContentRepository } from './repository.js';
import { LessonSessionService, type EarnGranter } from './sessions.js';
import { learnerLangOf, lessonText, newWordsIn } from './lesson-i18n.js';
import type { XpService } from '../xp/service.js';
import type { MilestoneRecorder } from '../achievements/service.js';
import type { LearningTogether } from '../together/service.js';
import { registerOfflineRoutes } from '../offline/routes.js';
import { BotDetectionService } from '../antibot/service.js';
import { humanCheckGate } from '../antibot/human-check.js';

const answerBodySchema = z.object({
  exerciseId: lowerUuid(),
  /** Shape depends on the exercise type; graded server-side. */
  answer: z.unknown(),
});

export function registerLessonRoutes(
  server: FastifyInstance,
  earn?: EarnGranter,
  xp?: XpService,
  milestones?: MilestoneRecorder,
  together?: LearningTogether,
): void {
  const app = zodRoutes(server);
  // perfect first completions ask for their Zêr inside `complete`; the rule is switched off, so none is paid unless an admin switches it on
  const sessions = new LessonSessionService(app.db, { xp, earn, milestones, together, log: app.log });
  const content = new ContentRepository(app.db);
  // a new lesson waits for an account the bot scoring asks to show a person is there
  const checked = humanCheckGate(new BotDetectionService(app.db));
  // lessons played offline are completed by the same service, so they earn exactly what an online lesson earns
  registerOfflineRoutes(server, sessions, checked);

  /** A skill's markdown grammar note for the "Tips" tab, and the words its lessons bring in, for its guide, in the learner's lesson language. */
  app.get(
    '/skills/:id/grammar',
    { schema: { params: z.object({ id: lowerUuid() }) }, preHandler: requireAuth },
    async (req) => {
      const { id } = req.params;
      const [grammarMd, lang] = await Promise.all([content.grammarForSkill(id), learnerLangOf(app.db, req.user!.id)]);
      if (grammarMd === null) throw new AppError('GRAMMAR_NOT_FOUND', 404, 'no grammar note for this skill');
      return { skillId: id, grammarMd: lessonText(lang, grammarMd), words: newWordsIn(lang, await content.newWordsForSkill(id)), lessonLang: lang };
    },
  );

  /** Start (or resume) a session for a published lesson; `hearts=1` from an app that shows hearts gives a new one hearts, `checks=1` from one that judges the answers itself brings what it needs. */
  app.get(
    '/lessons/:id/session',
    { schema: { params: z.object({ id: lowerUuid() }), querystring: checksQuery.extend({ hearts: z.literal('1').optional() }) }, preHandler: [requireAuth, checked] },
    async (req) => sessions.startOrResume(req.user!.id, req.params.id, { hearts: req.query.hearts === '1', checks: req.query.checks === '1' }),
  );

  /** Start the lesson again, fresh and with all its hearts: always free, so running out never locks a lesson. */
  app.post(
    '/sessions/:id/restart',
    { schema: { params: z.object({ id: lowerUuid() }), querystring: checksQuery }, config: { skipValidation: true }, preHandler: [requireAuth, checked] },
    async (req) => sessions.restart(req.params.id, req.user!.id, req.query.checks === '1'),
  );

  /**
   * Drink a potion in a lesson with hearts, filling every heart again. `left` is the hearts the app showed, so a drink
   * sent twice is drunk once: 409 HEARTS_FULL when nothing is missing, NO_POTION when none is left.
   */
  app.post(
    '/sessions/:id/potion',
    {
      schema: {
        params: z.object({ id: lowerUuid() }),
        body: z.object({ left: z.number().int().min(0).max(LESSON_HEARTS) }),
      },
      config: { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAuth,
    },
    async (req) => sessions.drinkPotion(req.params.id, req.user!.id, req.body.left),
  );

  /** Reconnect / refresh a session (resume). */
  app.get(
    '/sessions/:id',
    { schema: { params: z.object({ id: lowerUuid() }) }, preHandler: requireAuth },
    async (req) => sessions.view(req.params.id, req.user!.id),
  );

  /** Submit one answer — graded server-side, idempotent per exercise. */
  app.post(
    '/sessions/:id/answers',
    {
      schema: { params: z.object({ id: lowerUuid() }), body: answerBodySchema },
      preHandler: requireAuth,
    },
    async (req) => {
      const { id } = req.params;
      const body = req.body;
      return sessions.submitAnswer(id, req.user!.id, body.exerciseId, body.answer);
    },
  );

  /** The answers an app judged itself, sent before the finish (the lesson left part way, a potion): graded and recorded together. */
  app.put(
    '/sessions/:id/answers',
    { schema: { params: z.object({ id: lowerUuid() }), body: z.object({ answers: givenAnswers }) }, preHandler: requireAuth },
    async (req) => sessions.submitAnswers(req.params.id, req.user!.id, req.body.answers),
  );

  /**
   * A second try at an item already answered in this session (the re-ask a client makes a few exercises after a miss).
   * Graded like an answer but records nothing, so no score, XP, review or Zêr move (see `retry`).
   */
  app.post(
    '/sessions/:id/retry',
    {
      schema: { params: z.object({ id: lowerUuid() }), body: answerBodySchema },
      preHandler: requireAuth,
    },
    async (req) => {
      const { id } = req.params;
      const body = req.body;
      return sessions.retry(id, req.user!.id, body.exerciseId, body.answer);
    },
  );

  /**
   * Finish the session, with the answers not sent yet if the app judged them, and get the results summary. A perfect first completion pays Zêr while its rule is on; a replay never does (see
   * `complete`).
   */
  app.post(
    '/sessions/:id/complete',
    {
      schema: { params: z.object({ id: lowerUuid() }), body: finishBody },
      preHandler: requireAuth,
    },
    async (req) => sessions.complete(req.params.id, req.user!.id, req.body?.answers),
  );
}
