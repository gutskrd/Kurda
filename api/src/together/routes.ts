/**
 * Learning together's routes (together/service.ts): the learner's circles, goals and friends' milestones, and starting,
 * asking, joining, leaving, choosing what to build, taking it home, collecting a goal's gems and cheering.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { CHEERS, CIRCLE_MAX, CIRCLE_WORKS } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import type { TogetherService } from './service.js';

const circleParams = z.object({ id: lowerUuid() });
const startBody = z.object({ friends: z.array(lowerUuid()).min(1).max(CIRCLE_MAX - 1) });
const askBody = z.object({ friend: lowerUuid() });
const claimBody = z.object({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
const workNumber = z.number().int().min(1).max(100_000);
const chooseBody = z.object({ n: workNumber, kind: z.enum(CIRCLE_WORKS) });
const collectBody = z.object({ n: workNumber });
const cheerBody = z.object({ cheer: z.enum(CHEERS) });
/** Joining and leaving carry nothing but the circle. */
const noBody = z.object({}).nullish();

/** What a person's hand changes, a few times a minute at most. */
const HAND = { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } };

export function registerTogetherRoutes(server: FastifyInstance, together: TogetherService): void {
  const app = zodRoutes(server);

  /** The learner's circles with this week's goal, whether they may start another, and friends' milestones and cheers. */
  app.get('/me/together', { preHandler: requireAuth }, async (req) => together.view(req.user!.id));

  /** Friends and family the learner may ask into a circle. */
  app.get('/me/together/people', { preHandler: requireAuth }, async (req) => together.people(req.user!.id));

  /** Starts a circle and asks friends into it. 409 TOGETHER_TOO_MANY, TOGETHER_THEY_HAVE_MANY or TOGETHER_FULL, 403 TOGETHER_CANT_ASK. */
  app.post('/me/together/circles', { schema: { body: startBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    together.start(req.user!.id, req.body.friends),
  );

  /** Asks one more friend in. 404 TOGETHER_NOT_FOUND, 409 TOGETHER_ALREADY_IN, TOGETHER_THEY_HAVE_MANY or TOGETHER_FULL, 403 TOGETHER_CANT_ASK. */
  app.post('/me/together/circles/:id/ask', { schema: { params: circleParams, body: askBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    together.ask(req.user!.id, req.params.id, req.body.friend),
  );

  /** Joins a circle the learner was asked to. 404 TOGETHER_NOT_FOUND, 403 TOGETHER_CANT_ASK. */
  app.post('/me/together/circles/:id/join', { schema: { params: circleParams, body: noBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    together.join(req.user!.id, req.params.id),
  );

  /** Leaves a circle, or says no to one. 404 TOGETHER_NOT_FOUND. */
  app.post('/me/together/circles/:id/leave', { schema: { params: circleParams, body: noBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    together.leave(req.user!.id, req.params.id),
  );

  /** Collects the gems of a goal met this week or last. 404 TOGETHER_NOT_FOUND, 409 TOGETHER_NOTHING_TO_CLAIM. */
  app.post('/me/together/circles/:id/claim', { schema: { params: circleParams, body: claimBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    together.claim(req.user!.id, req.params.id, req.body.week),
  );

  /** Chooses what the circle builds next. 404 TOGETHER_NOT_FOUND, 409 TOGETHER_SETTLED. */
  app.post('/me/together/circles/:id/choose', { schema: { params: circleParams, body: chooseBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    together.choose(req.user!.id, req.params.id, req.body.n, req.body.kind),
  );

  /** Takes home what the circle has built, with its gems. 404 TOGETHER_NOT_FOUND, 409 TOGETHER_NOTHING_TO_CLAIM. */
  app.post('/me/together/circles/:id/collect', { schema: { params: circleParams, body: collectBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    together.collect(req.user!.id, req.params.id, req.body.n),
  );

  /** Cheers a friend's milestone. 404 TOGETHER_NOT_FOUND. */
  app.post('/me/together/milestones/:id/cheer', { schema: { params: circleParams, body: cheerBody }, config: HAND, preHandler: requireAuth }, async (req) =>
    together.cheer(req.user!.id, req.params.id, req.body.cheer),
  );
}
