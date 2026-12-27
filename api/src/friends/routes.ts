import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { closedHere } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import { takeDailyOrRefuse } from '../limits/limits.js';
import { requireParental } from '../parental/supervision.js';
import { AppError } from '../plugins/errors.js';
import { tellAsked, tellFollowed, tellLetIn } from '../social/friend-news.js';
import { followersSeen, followRequests, isFollowCursor, newPeople } from './follow-lists.js';
import { BLOCKS_PAGE_MAX, FRIENDS_PAGE_MAX, type FriendService } from './service.js';

const targetParam = z.object({ userId: lowerUuid() });
const noBody = z.object({}).nullish();

// Tighter than the global default: following somebody reaches them, and suggestions are expensive.
const FOLLOW_LIMIT = { max: 30, windowMs: 60_000, per: 'user-or-ip' as const };
const SUGGESTIONS_LIMIT = { max: 30, windowMs: 60_000, per: 'user-or-ip' as const };
const BLOCKS_LIMIT = { max: 40, windowMs: 60_000, per: 'user-or-ip' as const };

/** Tells someone's apps that who follows them, or their friends, changed. It carries nothing, so the apps read their lists again. */
const FRIENDS_CHANGED = 'friends_changed';

/** Following, unfollowing, removing a follower and blocking, with the lists of friends, new followers and blocked people. */
export function registerFriendRoutes(server: FastifyInstance, friends: FriendService): void {
  const app = zodRoutes(server);
  const publicUrl = (k: string): string | null => (app.storage ? app.storage.publicUrl(k) : null);
  // Pings somebody who is followed, so their apps need not poll for it; never for an unfollow, a removal or a block, which
  // are silent. The gateway is looked up when used, since it is set up after these routes.
  const tell = (userId: string): void => {
    void app.realtime.notifyUser(userId, { type: FRIENDS_CHANGED }).catch((err: unknown) => app.log.warn({ err }, 'friends ping not sent'));
  };

  /** Friends: all of them, unless asked for fewer. */
  app.get(
    '/friends',
    {
      schema: {
        querystring: z.object({
          limit: z.coerce.number().int().min(1).max(FRIENDS_PAGE_MAX).optional(),
          offset: z.coerce.number().int().min(0).max(FRIENDS_PAGE_MAX).optional(),
        }),
      },
      preHandler: requireAccount,
    },
    async (req) => {
      const { limit, offset } = req.query;
      return friends.list(req.user!.id, publicUrl, limit, offset);
    },
  );

  /** People-you-may-know (friends-of-friends, ranked by mutual count). */
  app.get(
    '/friends/suggestions',
    { config: { rateLimit: SUGGESTIONS_LIMIT }, preHandler: requireAccount },
    // none where the country keeps friends from this age: the apps ask quietly, and an empty list says enough
    async (req) => ({ suggestions: closedHere(req.user!.here, 'friends') ? [] : await friends.suggestions(req.user!.id, publicUrl) }),
  );

  /** Follow somebody, which makes friends of two who follow each other. */
  app.post(
    '/users/:userId/follow',
    {
      schema: { params: targetParam },
      config: { skipValidation: true, rateLimit: FOLLOW_LIMIT },
      preHandler: [requireAccount, requireBirthMonth, requireParental('friends')],
    },
    async (req) => {
      const to = req.params.userId;
      await takeDailyOrRefuse(app.hasDecorator('redis') ? app.redis : null, 'follows_per_day', req.user!.id, 'you followed as many people as anyone can in a day', { log: app.log });
      const { status, told } = await friends.follow(req.user!.id, to);
      if (told) {
        tell(to);
        await (status === 'requested' || status === 'requestedBack' ? tellAsked : tellFollowed)(req.user!.id, to);
      }
      return { status };
    },
  );

  /** Stop following somebody, who may go on following. */
  app.delete('/users/:userId/follow', { schema: { params: targetParam }, preHandler: requireAccount }, async (req) => {
    await friends.unfollow(req.user!.id, req.params.userId);
    return { status: await friends.statusBetween(req.user!.id, req.params.userId) };
  });

  /** Take somebody off the reader's followers; they are not told. */
  app.delete('/me/followers/:userId', { schema: { params: targetParam }, preHandler: requireAccount }, async (req) => {
    await friends.removeFollower(req.user!.id, req.params.userId);
    return { status: await friends.statusBetween(req.user!.id, req.params.userId) };
  });

  /** Who asked to follow the reader's private account and waits, the latest first. */
  app.get(
    '/me/follow-requests',
    { schema: { querystring: z.object({ cursor: z.string().max(80).refine(isFollowCursor).optional() }) }, preHandler: requireAccount },
    async (req) => followRequests(app.db, req.user!.id, { cursor: req.query.cursor, publicUrl }),
  );

  /** Lets somebody in, who hears of it. */
  app.post(
    '/me/follow-requests/:userId',
    {
      schema: { params: targetParam },
      config: { skipValidation: true, rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: [requireAccount, requireParental('friends')],
    },
    async (req) => {
      const { userId } = req.params;
      const now = await friends.letIn(req.user!.id, userId);
      if (now === 'gone') throw new AppError('REQUEST_GONE', 404, 'nobody waits here any more');
      tell(userId);
      await tellLetIn(req.user!.id, userId);
      return { status: await friends.statusBetween(req.user!.id, userId) };
    },
  );

  /** Does not let somebody in, who is not told. */
  app.delete('/me/follow-requests/:userId', { schema: { params: targetParam }, preHandler: requireAccount }, async (req) => {
    await friends.decline(req.user!.id, req.params.userId);
    return { ok: true };
  });

  /** Puts back somebody just turned down. */
  app.put('/me/follow-requests/:userId', { schema: { params: targetParam, body: noBody }, preHandler: requireAccount }, async (req) => {
    await friends.waitAgain(req.user!.id, req.params.userId);
    return { ok: true };
  });

  /** Who began to follow the reader since they last looked at their followers, and the latest who asked to. */
  app.get('/me/followers/new', { preHandler: requireAccount }, async (req) => newPeople(app.db, req.user!.id, publicUrl));

  app.post('/me/followers/seen', { config: { skipValidation: true }, preHandler: requireAccount }, async (req) => {
    await followersSeen(app.db, req.user!.id);
    return { ok: true };
  });

  /**
   * Who you have blocked. Scoped to `blocker_id`, so it can never answer who blocked you; limited a little tighter
   * than the default because it joins and counts on every call.
   */
  app.get(
    '/friends/blocks',
    {
      schema: {
        querystring: z.object({
          limit: z.coerce.number().int().min(1).max(BLOCKS_PAGE_MAX).optional(),
          offset: z.coerce.number().int().min(0).max(10_000).optional(),
        }),
      },
      config: { rateLimit: BLOCKS_LIMIT },
      preHandler: requireAccount,
    },
    async (req) => {
      const { limit, offset = 0 } = req.query;
      return friends.blocked(req.user!.id, publicUrl, limit, offset);
    },
  );

  /** Block / unblock (silent + absolute). */
  app.post(
    '/friends/:userId/block',
    // far above anyone blocking by hand; MAX_BLOCKS bounds the list itself
    { schema: { params: targetParam }, config: { skipValidation: true, rateLimit: { max: 30, windowMs: 60_000 } }, preHandler: requireAccount },
    async (req) => {
      await friends.block(req.user!.id, req.params.userId);
      return { ok: true };
    },
  );
  app.delete(
    '/friends/:userId/block',
    { schema: { params: targetParam }, preHandler: requireAccount },
    async (req) => {
      await friends.unblock(req.user!.id, req.params.userId);
      return { ok: true };
    },
  );
}
