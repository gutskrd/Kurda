import type { FastifyInstance } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { DictionaryRepository } from './repository.js';
import { DictionarySearchService, type PreferredDialect } from './search-service.js';
import { WordOfDayService } from './word-of-day-service.js';
import { SavedWordsService, type SavedWordsBadges } from './saved-words-service.js';

const searchQuery = z.object({
  q: z.string().max(100),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export function registerDictionaryRoutes(server: FastifyInstance, badges?: SavedWordsBadges): void {
  const app = zodRoutes(server);
  const search = new DictionarySearchService(app.db, app.cache);
  const repo = new DictionaryRepository(app.db);
  const wotd = new WordOfDayService(app.db);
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
