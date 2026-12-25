import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { FEED_PERIODS, FEED_SORTS } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { decodeCursor } from './cursor.js';
import { FeedService, isFeedKind, isFeedSection } from './service.js';
import { QUIETED_PAGE_MAX, QuietService } from './quiet.js';
import { lowerUuid } from '../http/ids.js';
import { isTargetType } from '../social/engagement-service.js';

/**
 * The community wall. Public, so a guest can read it; signing in adds your own like and bookmark state to each
 * card, which is why the viewer is optional. Each page says where the next starts (`next`); builds from before that
 * send an offset and no order, which reads newest first as it always did.
 */
export function registerFeedRoutes(server: FastifyInstance): void {
  const app = zodRoutes(server);
  const feed = new FeedService(app.db);
  const quiet = new QuietService(app.db);
  const publicUrl = (k: string) => (app.storage ? app.storage.publicUrl(k) : null);

  app.get(
    '/feed',
    {
      schema: {
        querystring: z.object({
          section: z.string().max(16).optional(),
          kind: z.string().max(16).optional(),
          // newest first unless asked; a range only means something to the two ranked orders
          sort: z.enum(FEED_SORTS).optional(),
          period: z.enum(FEED_PERIODS).optional(),
          limit: z.coerce.number().int().min(1).max(50).optional(),
          offset: z.coerce.number().int().min(0).max(10_000).optional(),
          cursor: z.string().max(400).optional(),
        }),
      },
    },
    async (req) => {
      const { section = 'all', kind = 'all', period, limit, offset, cursor } = req.query;
      // where a country asks it of a younger teen, the wall is the last days, newest first, and ends there
      const endsRecent = req.user?.here?.feedEnds === true;
      const sort = endsRecent ? 'newest' : (req.query.sort ?? 'newest');
      if (!isFeedSection(section)) throw new AppError('BAD_SECTION', 400, 'unknown feed section');
      if (!isFeedKind(kind)) throw new AppError('BAD_KIND', 400, 'unknown feed filter');
      // a cursor from another order, or none at all, cannot say where this one goes on
      const from = cursor ? decodeCursor(cursor, sort) : null;
      if (cursor && !from) throw new AppError('BAD_CURSOR', 400, 'unknown feed cursor');

      const page = await feed.page(req.user?.id ?? null, {
        section,
        kind,
        sort,
        period,
        limit,
        offset,
        cursor: from,
        publicUrl: (k) => (app.storage ? app.storage.publicUrl(k) : null),
        endsRecent,
      });
      // a helbest inside Dîmen is a contradiction, not an empty wall
      if (page === null) throw new AppError('BAD_KIND', 400, `${kind} is not part of ${section}`);

      return page;
    },
  );

  /** Your reading list: signed in and always your own, so there is no id in the path. */
  app.get(
    '/me/saved',
    {
      schema: {
        querystring: z.object({
          limit: z.coerce.number().int().min(1).max(50).optional(),
          offset: z.coerce.number().int().min(0).max(10_000).optional(),
        }),
      },
      preHandler: requireAccount,
    },
    async (req) => {
      const { limit, offset } = req.query;
      return {
        items: await feed.saved(req.user!.id, {
          limit,
          offset,
          publicUrl: (k) => (app.storage ? app.storage.publicUrl(k) : null),
        }),
      };
    },
  );

  /**
   * Takes one post off your wall, or puts it back, and tells For you you want fewer like it. A set, so a repeated or
   * late request changes nothing; never told to the author.
   */
  app.post(
    '/posts/:type/:id/not-interested',
    {
      schema: { params: z.object({ type: z.string().max(16), id: lowerUuid() }), body: z.object({ on: z.boolean() }) },
      config: { rateLimit: { max: 120, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => {
      const { type, id } = req.params;
      if (!isTargetType(type)) throw new AppError('BAD_TARGET', 400, 'unknown post type');
      return quiet.setNotInterested(req.user!.id, type, id, req.body.on);
    },
  );

  /** Who you muted or want less from, newest first, so either can be undone from settings. */
  app.get(
    '/me/quieted',
    {
      schema: {
        querystring: z.object({
          limit: z.coerce.number().int().min(1).max(QUIETED_PAGE_MAX).optional(),
          offset: z.coerce.number().int().min(0).max(10_000).optional(),
        }),
      },
      preHandler: requireAccount,
    },
    async (req) => quiet.quieted(req.user!.id, publicUrl, req.query.limit, req.query.offset),
  );

  /** Mutes a person: their posts leave your wall, you stay friends, and they are never told. */
  app.put(
    '/me/mutes/:userId',
    {
      schema: { params: z.object({ userId: lowerUuid() }), body: z.object({}) },
      config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => quiet.setMuted(req.user!.id, req.params.userId, true),
  );
  app.delete(
    '/me/mutes/:userId',
    { schema: { params: z.object({ userId: lowerUuid() }) }, preHandler: requireAccount },
    async (req) => quiet.setMuted(req.user!.id, req.params.userId, false),
  );

  /** Shows you less from a person: nothing for two weeks, then about one post in seven. They are never told. */
  app.put(
    '/me/less-from/:userId',
    {
      schema: { params: z.object({ userId: lowerUuid() }), body: z.object({}) },
      config: { rateLimit: { max: 30, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req) => quiet.setLess(req.user!.id, req.params.userId, true),
  );
  app.delete(
    '/me/less-from/:userId',
    { schema: { params: z.object({ userId: lowerUuid() }) }, preHandler: requireAccount },
    async (req) => quiet.setLess(req.user!.id, req.params.userId, false),
  );
}
