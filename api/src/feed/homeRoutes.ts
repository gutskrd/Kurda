import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { FEED_PERIODS, FEED_SORTS, HOME_SCOPES, POST_SEARCH_MAX, POST_TAGS, SEEN_AT_ONCE, findsPosts, postSearchWords } from '@kurda/shared';
import { requireAccount } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { HomeService, type DaysRead } from './home.js';
import { HOME_CURSOR_MAX } from './homeCursor.js';
import { HomeSeenService } from './homeSeen.js';
import { isFeedKind, isFeedSection } from './service.js';

/** Home as pages (home.ts), public like the wall it is made from, and what the phone tells back: which posts it showed. */
export function registerHomeRoutes(server: FastifyInstance, deps: { days: DaysRead }): void {
  const app = zodRoutes(server);
  const home = new HomeService(app.db, app.cache, undefined, deps.days);
  const seen = new HomeSeenService(app.db);
  const publicUrl = (k: string) => (app.storage ? app.storage.publicUrl(k) : null);

  app.get(
    '/home',
    {
      schema: {
        querystring: z.object({
          // `friends` is the name the Following side had: apps installed before still ask for it.
          scope: z.enum([...HOME_SCOPES, 'friends']).transform((s) => (s === 'friends' ? 'following' : s)).optional(),
          section: z.string().max(16).optional(),
          kind: z.string().max(16).optional(),
          // One of the Community grid's tags; the rest of Home has no such view.
          tag: z.enum(POST_TAGS).optional(),
          sort: z.enum(FEED_SORTS).optional(),
          period: z.enum(FEED_PERIODS).optional(),
          dialect: z.enum(['kmr', 'ckb']).optional(),
          // An app that can show somebody's day as a page says so.
          days: z.literal('1').optional(),
          cursor: z.string().max(HOME_CURSOR_MAX).optional(),
        }),
      },
    },
    async (req, reply) => {
      const { scope = 'all', section = 'all', kind = 'all', tag, sort, period, dialect, days, cursor } = req.query;
      if (scope === 'following') {
        await requireAccount(req, reply);
        if (reply.sent) return reply;
      }
      if (!isFeedSection(section)) throw new AppError('BAD_SECTION', 400, 'unknown feed section');
      if (!isFeedKind(kind)) throw new AppError('BAD_KIND', 400, 'unknown feed filter');
      const reader = req.user ? { id: req.user.id, guest: req.user.guest === true, feedEnds: req.user.here?.feedEnds === true } : null;
      const pages = await home.pages(reader, { scope, section, kind, tag, sort, period, dialect, days: days !== undefined, cursor, publicUrl });
      if (!pages) throw new AppError('BAD_KIND', 400, `${kind} is not part of ${section}`);
      return pages;
    },
  );

  /**
   * Posts by their words, as cards of the Community grid with the newest first, for whoever may read them on the wall. What
   * was looked for is not kept.
   */
  app.get(
    '/home/search',
    {
      schema: { querystring: z.object({ words: z.string().max(POST_SEARCH_MAX), cursor: z.string().max(HOME_CURSOR_MAX).optional() }) },
      config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } },
    },
    async (req) => {
      const { words, cursor } = req.query;
      if (!findsPosts(words)) return { pages: [], next: null };
      const reader = req.user ? { id: req.user.id, guest: req.user.guest === true, feedEnds: req.user.here?.feedEnds === true } : null;
      return home.pages(reader, { scope: 'community', section: 'all', kind: 'all', words: postSearchWords(words), cursor, publicUrl });
    },
  );

  /** Notes which posts this reader's Home has shown, so none comes twice. Telling again changes nothing. */
  app.post(
    '/home/seen',
    {
      schema: { body: z.object({ posts: z.array(z.string().max(64)).max(SEEN_AT_ONCE) }) },
      config: { rateLimit: { max: 60, windowMs: 60_000, per: 'user-or-ip' as const } },
      preHandler: requireAccount,
    },
    async (req, reply) => {
      await seen.mark(req.user!.id, req.body.posts);
      return reply.code(204).send();
    },
  );
}
