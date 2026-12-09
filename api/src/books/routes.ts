/**
 * The Hevalo book, for anyone to download: the road's online chapters and nothing ahead of them.
 *
 *   GET /books/road        which chapters the book holds today ({ chapters: [1, 2] })
 *   GET /books/road.pdf    the book itself (?chapter=N for that chapter alone, when it is online; ?lang=de for the
 *                          edition in one of the languages lessons are taught in, English for any other)
 *
 * Each edition of a set of chapters is made once and kept in memory: the source files change only with a deploy, and a
 * chapter going online makes a new set. A road with nothing online has no book.
 */
import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { AppError } from '../plugins/errors.js';
import { roadChapters } from '../content/road-chapters.js';
import { bookLang, bookWording } from './editions.js';
import { renderRoadBook } from './pdf.js';
import { roadBookCast, roadBookChapters } from './road-book.js';
import { loadRoadBookSources } from './sources.js';

const pdfQuery = z.object({ chapter: z.coerce.number().int().min(1).max(12).optional(), lang: z.string().max(8).optional() });

/** Books made, by language and the chapters they hold; few sets ever exist. */
const MADE_MAX = 16;

/** `online` says which chapters are online; the app reads it from the database. */
export function registerBookRoutes(server: FastifyInstance, options: { online?: () => Promise<number[]> } = {}): void {
  const app = zodRoutes(server);
  const made = new Map<string, Promise<Buffer>>();

  async function online(): Promise<number[]> {
    if (options.online) return options.online();
    return (await roadChapters(app.db)).filter((c) => c.online).map((c) => c.position);
  }

  app.get('/books/road', async () => ({ chapters: await online() }));

  app.get(
    '/books/road.pdf',
    { schema: { querystring: pdfQuery }, config: { rateLimit: { max: 20, windowMs: 60_000, per: 'user-or-ip' as const } } },
    async (req, reply) => {
      const query = req.query;
      const { chapter } = query;
      const lang = bookLang(query.lang);
      const open = await online();
      const chapters = chapter === undefined ? open : open.filter((n) => n === chapter);
      if (chapters.length === 0) {
        throw new AppError('NO_BOOK', 404, chapter === undefined ? 'no chapter of the road is online yet' : 'that chapter is not online yet');
      }
      const key = `${lang}:${chapters.join(',')}`;
      let pdf = made.get(key);
      if (!pdf) {
        pdf = loadRoadBookSources().then((sources) => {
          const words = bookWording(lang);
          const outline = roadBookChapters(sources.plan, sources.docs, sources.stories, chapters, words);
          return renderRoadBook({ chapters: outline, people: roadBookCast(sources.plan, outline, words), words, extras: sources.extras });
        });
        // a failed book is made again next time, not kept
        pdf.catch(() => made.delete(key));
        if (made.size >= MADE_MAX) made.delete(made.keys().next().value!);
        made.set(key, pdf);
      }
      // an edition in another language says so in its name, so a reader keeps two side by side
      const edition = lang === 'en' ? '' : `-${lang}`;
      const name = chapters.length === 1 ? `Reya-Kurmanci-Bes-${chapters[0]}${edition}.pdf` : `Reya-Kurmanci-Pirtuka-Hevalo${edition}.pdf`;
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', `attachment; filename="${name}"`)
        .header('cache-control', 'public, max-age=3600')
        .send(await pdf);
    },
  );
}
