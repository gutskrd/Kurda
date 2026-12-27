import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import type { PictureReviewService } from '../moderation/pictures-service.js';
import { assertParentalAllowed, requireOpenHere } from '../parental/supervision.js';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { RojFaces } from '../roj/faces.js';
import { newReaction } from '../roj/routes.js';
import { birthDateRequired, hasBirthMonth } from '../users/age.js';
import { EngagementService, isTargetType, type TargetType } from './engagement-service.js';
import { tellReacted } from './friend-news.js';
import { assertWrote, postSpot, reactorsOf } from './post-reactions.js';

const params = z.object({ type: z.string().max(16), id: lowerUuid() });

/** `/posts/:type/:id/reaction(s)`: reacting to a post with one's own face, and who did (social/post-reactions.ts). */
export function registerPostReactionRoutes(server: FastifyInstance, deps: { pictures: PictureReviewService }): void {
  const app = zodRoutes(server);
  // looked up when needed, since a test gives the app its bucket after it is built
  const storage = () => (app.hasDecorator('storage') ? (app.storage ?? null) : null);
  const publicUrl = (key: string): string | null => storage()?.publicUrl(key) ?? null;
  const engagement = new EngagementService(app.db, { redis: app.hasDecorator('redis') ? app.redis : undefined, log: app.log });
  const faces = new RojFaces(app.db, { pictures: deps.pictures, storage, log: app.log });
  const perMinute = (max: number) => ({ rateLimit: { max, windowMs: 60_000, per: 'user-or-ip' as const } });
  const typed = (type: string): TargetType => {
    if (!isTargetType(type)) throw new AppError('BAD_TARGET', 400, 'unknown post type');
    return type;
  };

  /**
   * Puts the reader's reaction on a post, swaps it, or with null takes it off, which is always allowed. One counts toward
   * the day as the like it is; a new face with it is asked about as a shared picture is.
   */
  app.put('/posts/:type/:id/reaction', { schema: { params, body: newReaction }, config: perMinute(60), preHandler: requireAccount }, async (req) => {
    const userId = req.user!.id;
    const type = typed(req.params.type);
    const spot = postSpot(engagement, type, req.params.id);
    if (req.body.emoji !== null) await assertParentalAllowed(app.db, userId, 'posts');
    if (req.body.pictureKey !== undefined && !(await hasBirthMonth(app.db, userId))) throw birthDateRequired();
    await faces.check(userId, spot, req.body);
    const put = await faces.react(userId, spot, req.body, publicUrl);
    if (req.body.emoji !== null) await tellReacted(type, req.params.id, userId);
    const counts = await engagement.forPosts(userId, type, [req.params.id], publicUrl);
    return { ...put, engagement: counts.get(req.params.id) };
  });

  app.get('/posts/:type/:id/reactions', { schema: { params }, config: perMinute(60), preHandler: [requireAccount, requireOpenHere('posts')] }, async (req) => {
    const type = typed(req.params.type);
    if (!(await engagement.readable(req.user!.id, type, req.params.id))) throw new AppError('NOT_FOUND', 404, 'no such post');
    return reactorsOf(app.db, req.user!.id, type, req.params.id, publicUrl);
  });

  /** The writer takes somebody's reaction off their post, whatever restriction they are under. */
  app.delete(
    '/posts/:type/:id/reactions/:userId',
    { schema: { params: params.extend({ userId: lowerUuid() }) }, config: perMinute(60), preHandler: requireAccount },
    async (req, reply) => {
      const type = typed(req.params.type);
      await assertWrote(app.db, req.user!.id, type, req.params.id);
      await faces.takeOff(postSpot(engagement, type, req.params.id), req.params.userId);
      return reply.code(204).send();
    },
  );
}
