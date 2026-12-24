import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { isDayWord, type DayWordId } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { DictionaryRepository } from './repository.js';
import { DictionarySearchService, type PreferredDialect } from './search-service.js';
import { WordOfDayService } from './word-of-day-service.js';
import { DayWordsService } from './day-words.js';
import { SavedWordsService, type SavedWordsBadges } from './saved-words-service.js';

const searchQuery = z.object({
  q: z.string().max(100),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

const dayWordId = z.string().max(40).refine(isDayWord, 'no such word').transform((word) => word as DayWordId);
const calendarDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** What a phone hands in about the day's words: at most what gathers on one that was offline for a while. */
const dayWordNews = z
  .object({
    met: z.array(z.object({ word: dayWordId, on: calendarDay }).strict()).max(31).default([]),
    asked: z.array(z.object({ word: dayWordId, right: z.boolean(), on: calendarDay }).strict()).max(31).default([]),
  })
  .strict();

export function registerDictionaryRoutes(server: FastifyInstance, badges?: SavedWordsBadges): void {
  const app = zodRoutes(server);
  const search = new DictionarySearchService(app.db, app.cache);
  const repo = new DictionaryRepository(app.db);
  const wotd = new WordOfDayService(app.db);
  const dayWords = new DayWordsService(app.db, app.cache);
  const saved = new SavedWordsService(app.db, undefined, badges);

  /** The Kurdish the learner's road is in, whose words lead a search; none while they are not sure yet. */
  async function dialectOf(userId: string): Promise<PreferredDialect | null> {
    const row = await app.db.query<{ road_dialect: string | null }>(`SELECT road_dialect FROM users WHERE id = $1`, [userId]);
    const road = row.rows[0]?.road_dialect;
    return road === 'ckb' ? 'sorani' : road === 'kmr' ? 'kurmanji' : null;
  }

  async function timezoneOf(userId: string): Promise<string> {
    const tz = await app.db.query<{ timezone: string }>(`SELECT timezone FROM users WHERE id = $1`, [userId]);
    return tz.rows[0]?.timezone ?? 'UTC';
  }

  /** Deterministic word of the day for the learner's local day. */
  app.get('/dictionary/word-of-day', { preHandler: requireAuth }, async (req) => {
    const word = await wotd.today(await timezoneOf(req.user!.id));
    return { word };
  });

  /** Where every day's word is said aloud, in both Kurdishes. */
  app.get('/dictionary/day-words', { preHandler: requireAuth }, async () => ({ sounds: await dayWords.sounds() }));

  /** The day's words the learner has met, and how well each has stuck. */
  app.get('/me/day-words', { preHandler: requireAuth }, async (req) => ({ words: await dayWords.met(req.user!.id) }));

  /** Hands in words met and asked about, and answers with the whole list as it now stands. */
  app.post('/me/day-words', { schema: { body: dayWordNews }, preHandler: requireAuth }, async (req) => ({
    words: await dayWords.handIn(req.user!.id, req.body),
  }));

  /** The learner's saved words. */
  app.get('/me/saved-words', { preHandler: requireAuth }, async (req) => {
    return { words: await saved.list(req.user!.id) };
  });

  /** Bidirectional search with Kurdish normalization + fuzzy fallback. */
  app.get(
    '/dictionary/search',
    { schema: { querystring: searchQuery }, preHandler: requireAuth },
    async (req) => {
      const { q, limit } = req.query;
      return search.search(q, limit, await dialectOf(req.user!.id));
    },
  );

  /** Full entry: senses, examples, audio, cross-references. */
  app.get(
    '/dictionary/entries/:id',
    { schema: { params: z.object({ id: lowerUuid() }) }, preHandler: requireAuth },
    async (req) => {
      const { id } = req.params;
      const entry = await repo.getEntry(id);
      if (!entry) throw new AppError('ENTRY_NOT_FOUND', 404, 'dictionary entry not found');
      return { ...entry, saved: await saved.isSaved(req.user!.id, id) };
    },
  );

  /** Bookmark an entry → schedule it into SM-2 (capped 10 new/day). */
  app.put(
    '/dictionary/entries/:id/save',
    { schema: { params: z.object({ id: lowerUuid() }) }, config: { skipValidation: true }, preHandler: requireAuth },
    async (req) => {
      const { id } = req.params;
      return saved.save(req.user!.id, id, await timezoneOf(req.user!.id));
    },
  );

  /** Removes a bookmark; the review history is kept but no longer scheduled. */
  app.delete(
    '/dictionary/entries/:id/save',
    { schema: { params: z.object({ id: lowerUuid() }) }, preHandler: requireAuth },
    async (req) => {
      const { id } = req.params;
      await saved.unsave(req.user!.id, id);
      return { saved: false };
    },
  );
}
