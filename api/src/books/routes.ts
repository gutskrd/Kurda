/**
 * The Hevalo book (road-book.ts).
 *
 *   GET /books/road            what is in it, and whether it is open to the one asking
 *   GET /books/road/:chapter   a chapter's pages, for Hevalo+ members
 *   GET /books/road/back       the months, the numbers and the little words, for members too
 *
 * It holds the road's chapters that are out, in the language the reader's lessons explain themselves in.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { BookContents } from '@kurda/shared';
import { learnerLang } from '../content/lesson-i18n.js';
import { roadChapters } from '../content/road-chapters.js';
import { premiumUntilSql } from '../cosmetics/access.js';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { bookBack, bookChapter, bookChapters, type FindVoices } from './road-book.js';

/** A chapter coming out, or a new recording, shows within this long. */
const KEPT_SECONDS = 600;

export function registerBookRoutes(server: FastifyInstance): void {
  const app = zodRoutes(server);
  const voices: FindVoices = async (keys) => {
    const res = await app.db.query<{ key: string; url: string }>(`SELECT key, url FROM lesson_audio WHERE key = ANY($1::text[])`, [keys]);
    return new Map(res.rows.map((r) => [r.key, r.url]));
  };
  // The chapters that are out, each with whether its story is among the stories too.
  const out = async (): Promise<Map<number, boolean>> =>
    new Map(await app.cache.withCache('book', 'out', KEPT_SECONDS, async () => (await roadChapters(app.db)).filter((c) => c.online).map((c) => [c.position, c.story?.online === true] as const)));
  const reader = async (req: FastifyRequest) => {
    const res = await app.db.query<{ member: boolean; lesson_locale: string | null; app_locale: string | null }>(
      `SELECT COALESCE(${premiumUntilSql('u')} > now(), false) AS member, u.lesson_locale, u.locale AS app_locale FROM users u WHERE u.id = $1`,
      [req.user!.id],
    );
    return { member: res.rows[0]?.member === true, lang: learnerLang(res.rows[0]) };
  };
  const member = async (req: FastifyRequest) => {
    const who = await reader(req);
    if (!who.member) throw new AppError('BOOK_PLUS', 403, 'the Hevalo book is for Hevalo+ members');
    return who;
  };

  app.get('/books/road', { preHandler: requireAuth }, async (req): Promise<BookContents> => {
    const who = await reader(req);
    return { open: who.member, chapters: bookChapters(who.lang, new Set((await out()).keys())) };
  });

  app.get('/books/road/back', { preHandler: requireAuth }, async (req) => {
    const { lang } = await member(req);
    return app.cache.withCache('book', `${lang}:back`, KEPT_SECONDS, () => bookBack(lang, voices));
  });

  app.get('/books/road/:chapter', { schema: { params: z.object({ chapter: z.coerce.number().int().min(1).max(99) }) }, preHandler: requireAuth }, async (req) => {
    const { lang } = await member(req);
    const { chapter } = req.params;
    const told = (await out()).get(chapter);
    const page = told === undefined ? null : await app.cache.withCache('book', `${lang}:${chapter}`, KEPT_SECONDS, () => bookChapter(lang, chapter, voices));
    if (!page) throw new AppError('NOT_FOUND', 404, 'the book has no such chapter yet');
    return { ...page, tale: page.tale && { ...page.tale, slug: told ? page.tale.slug : null } };
  });
}
