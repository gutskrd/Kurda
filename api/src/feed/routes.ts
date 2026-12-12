import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { FEED_PERIODS, FEED_SORTS } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { decodeCursor } from './cursor.js';
import { FeedService, isFeedKind, isFeedSection } from './service.js';

/**
 * The community wall. Public, so a guest can read it; signing in adds your own like and bookmark state to each
 * card, which is why the viewer is optional. Each page says where the next starts (`next`); builds from before that
 * send an offset and no order, which reads newest first as it always did.
 */
export function registerFeedRoutes(server: FastifyInstance): void {
  const app = zodRoutes(server);
  const feed = new FeedService(app.db);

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
      const { section = 'all', kind = 'all', sort = 'newest', period, limit, offset, cursor } = req.query;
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
}
