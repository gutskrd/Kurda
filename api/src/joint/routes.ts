/**
 * Posts made together (joint/service.ts): one's open boards, starting one and asking friends, what lies on it, and posting
 * it. Laying something is posting, so each of those routes asks what posting asks. Leaving, saying no and taking one's own
 * part out of a post are always open.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { JOINT_BATCH_MAX, JOINT_PAGES_MAX, JOINT_PEOPLE_MAX, REPLY_RULES, type JointChange } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { refusePost } from '../library/routes.js';
import { assertUnrestricted, requireUnrestricted } from '../moderation/restrictions.js';
import { requireParental } from '../parental/supervision.js';
import { requireAccount } from '../plugins/auth.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { requireBirthMonth } from '../users/age.js';
import type { JointService } from './service.js';

const boardParams = z.object({ id: lowerUuid() });
const personParams = z.object({ id: lowerUuid(), userId: lowerUuid() });
/** Only its shape is held here; each thing is checked by the shared rules (`checkJointWhat`) and answered on its own. */
const change = z.union([
  z.object({ put: z.object({ id: z.string().max(40), page: z.string().max(40), kind: z.string().max(12) }).passthrough() }),
  z.object({ take: lowerUuid() }),
  z.object({ addPage: lowerUuid(), at: z.number().int().min(0).max(JOINT_PAGES_MAX).optional() }),
  z.object({ takePage: lowerUuid() }),
]);
const noBody = z.object({}).nullish();

const HAND = { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } };
/** A phone sends what was laid about twice a second at most. */
const DRAWING = { rateLimit: { max: 200, windowMs: 60_000, per: 'user-or-ip' as const } };

export function registerJointRoutes(server: FastifyInstance, joint: JointService): void {
  const app = zodRoutes(server);
  const posting = [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireParental('posts')];

  /** One's open boards and those one is asked onto. */
  app.get('/joint', { preHandler: requireAccount }, async (req) => joint.mine(req.user!.id));

  /** One's friends, each with why they cannot be asked onto this board, or onto a new one. */
  app.get('/joint/friends', { schema: { querystring: z.object({ board: lowerUuid().optional() }) }, preHandler: requireAccount }, async (req) =>
    joint.friends(req.user!.id, req.query.board ?? null),
  );

  /** Starts a board and asks friends onto it. 409 JOINT_TOO_MANY, JOINT_THEY_HAVE_MANY or JOINT_FULL, 403 JOINT_CANT_ASK. */
  app.post(
    '/joint',
    { schema: { body: z.object({ friends: z.array(lowerUuid()).min(1).max(JOINT_PEOPLE_MAX - 1), paper: z.unknown().optional() }) }, config: HAND, preHandler: posting },
    async (req, reply) => reply.code(201).send(await joint.start(req.user!.id, req.body.friends, req.body.paper)),
  );

  /** The board, or what changed on it after `since`. 404 JOINT_NOT_FOUND. */
  app.get(
    '/joint/:id',
    { schema: { params: boardParams, querystring: z.object({ since: z.coerce.number().int().min(0).max(2_000_000_000).optional() }) }, preHandler: requireAccount },
    async (req) => joint.open(req.user!.id, req.params.id, req.query.since ?? 0),
  );

  /** Asks one more friend. 404 JOINT_NOT_FOUND, 409 JOINT_ALREADY_IN, JOINT_THEY_HAVE_MANY or JOINT_FULL, 403 JOINT_CANT_ASK. */
  app.post('/joint/:id/ask', { schema: { params: boardParams, body: z.object({ friend: lowerUuid() }) }, config: HAND, preHandler: posting }, async (req) =>
    joint.ask(req.user!.id, req.params.id, req.body.friend),
  );

  /** Joins a board one was asked onto. 404 JOINT_NOT_FOUND, 403 JOINT_CANT_ASK. */
  app.post('/joint/:id/join', { schema: { params: boardParams, body: noBody }, config: HAND, preHandler: posting }, async (req) => joint.join(req.user!.id, req.params.id));

  /** Lays, changes and takes away one's own things. Each change stands or is refused on its own. 404 JOINT_NOT_FOUND. */
  app.post(
    '/joint/:id/things',
    { schema: { params: boardParams, body: z.object({ changes: z.array(change).min(1).max(JOINT_BATCH_MAX) }) }, config: DRAWING, preHandler: posting },
    async (req) => {
      const changes = req.body.changes as unknown as JointChange[];
      if (changes.some((c) => 'put' in c && c.put.kind === 'photo')) await assertUnrestricted(app.db, req.user!.id, 'media');
      return joint.change(req.user!.id, req.params.id, changes);
    },
  );

  /** One's own recording on it, a key from POST /media/voice, or null to take it off. 404 JOINT_NOT_FOUND, 422 INVALID_AUDIO. */
  app.put('/joint/:id/voice', { schema: { params: boardParams, body: z.object({ audioMediaId: z.string().min(1).max(300).nullable() }) }, config: HAND, preHandler: posting }, async (req) =>
    joint.speak(req.user!.id, req.params.id, req.body.audioMediaId),
  );

  /** Another paper under all its pages, by whoever started it. 403 JOINT_NOT_YOURS, 422 JOINT_PAPER. */
  app.put('/joint/:id/paper', { schema: { params: boardParams, body: z.object({ paper: z.unknown() }) }, config: HAND, preHandler: posting }, async (req) =>
    joint.repaper(req.user!.id, req.params.id, req.body.paper),
  );

  /** Says one is done, or not yet. */
  app.post('/joint/:id/ready', { schema: { params: boardParams, body: z.object({ ready: z.boolean() }) }, config: HAND, preHandler: posting }, async (req) =>
    joint.ready(req.user!.id, req.params.id, req.body.ready),
  );

  /** Posts it, by whoever started it. 403 JOINT_NOT_YOURS, 409 JOINT_NOT_READY or JOINT_CHANGED, and what a post is refused for. */
  app.post(
    '/joint/:id/post',
    {
      schema: { params: boardParams, body: z.object({ seq: z.number().int().min(0), tags: z.array(z.string().max(40)).max(20).optional(), replyRule: z.enum(REPLY_RULES).optional() }) },
      config: HAND,
      preHandler: posting,
    },
    async (req, reply) => {
      const res = await joint.post(req.user!.id, req.params.id, req.body);
      return 'problem' in res ? refusePost(reply, res.problem) : reply.code(201).send(res);
    },
  );

  /** Takes somebody and their things off it: oneself, or anybody by whoever started it. 404 JOINT_NOT_FOUND, 403 JOINT_NOT_YOURS. */
  app.delete('/joint/:id/people/:userId', { schema: { params: personParams }, config: HAND, preHandler: requireAccount }, async (req, reply) => {
    await joint.out(req.user!.id, req.params.id, req.params.userId);
    return reply.code(204).send();
  });

  /** Throws an open board away. 404 JOINT_NOT_FOUND, 403 JOINT_NOT_YOURS. */
  app.delete('/joint/:id', { schema: { params: boardParams }, config: HAND, preHandler: requireAccount }, async (req, reply) => {
    await joint.drop(req.user!.id, req.params.id);
    return reply.code(204).send();
  });

  /** Takes one's own part out of a post made together. 404 JOINT_NOT_FOUND. */
  app.delete('/library/posts/:id/part', { schema: { params: boardParams }, config: HAND, preHandler: requireAccount }, async (req, reply) => {
    await joint.outOfPost(req.user!.id, req.params.id);
    return reply.code(204).send();
  });
}
