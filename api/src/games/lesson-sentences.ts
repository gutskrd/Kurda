/**
 * Build a Sentence's copies of the lessons' sentences, kept as the lessons say. The starter library (starter-library.ts)
 * copies them once, so without this a sentence corrected in the course, or a translation added to it, would never reach
 * the game.
 *
 * At each start the course is read as it stands, and when what it gives has changed since the last time, the copies
 * nobody has touched are brought up to it: new sentences go in, corrected ones are refreshed, and ones the course no
 * longer teaches are archived. A row a person edited or reviewed is theirs and stays. A course that is not loaded yet
 * changes nothing, and nothing here throws.
 */
import { createHash } from 'node:crypto';
import type pg from 'pg';
import type { FastifyBaseLogger } from 'fastify';
import { GAME_DIALECTS, type GameDialect } from '@kurda/shared';
import type { Cache } from '../cache/cache.js';
import { bustAvailability } from './availability.js';
import { sentenceDrafts } from './content-drafts.js';
import { archiveGoneDeckRows, putDeckRows, type DeckContentRow } from './deck-rows.js';
import { TrustedSources, bustGamePools } from './sources.js';

/** Where a lesson's sentence is filed: its exercise, or its line of a conversation. */
const ORIGINS = ['lesson:', 'conversation:'] as const;

export interface LessonSentencesResult {
  dialect: GameDialect;
  made: number;
  refreshed: number;
  archived: number;
}

export async function refreshLessonSentences(
  pool: pg.Pool,
  log: Pick<FastifyBaseLogger, 'info' | 'warn'>,
  cache: Cache | null = null,
  dialects: readonly GameDialect[] = GAME_DIALECTS,
): Promise<LessonSentencesResult[]> {
  const results: LessonSentencesResult[] = [];
  const course = new TrustedSources(pool, null, Date.now, 'course');
  for (const dialect of dialects) {
    try {
      const drafts = await sentenceDrafts(course, dialect, Infinity);
      if (drafts.length === 0) continue;
      const rows = drafts.map((d): DeckContentRow => ({ kind: 'sentence', ...d })).sort((a, b) => (a.origin < b.origin ? -1 : 1));
      const mark = `game_content:lesson-sentences:${dialect}`;
      const fingerprint = createHash('sha256').update(JSON.stringify(rows)).digest('hex').slice(0, 16);
      const seeded = await pool.query(`SELECT 1 FROM content_seeds WHERE name = $1`, [`${mark}:${fingerprint}`]);
      if ((seeded.rowCount ?? 0) > 0) continue;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const put = await putDeckRows(client, dialect, rows);
        let archived = 0;
        for (const origin of ORIGINS) archived += await archiveGoneDeckRows(client, dialect, origin, rows, 'sentence');
        await client.query(`DELETE FROM content_seeds WHERE starts_with(name, $1)`, [`${mark}:`]);
        await client.query(`INSERT INTO content_seeds (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [`${mark}:${fingerprint}`]);
        await client.query('COMMIT');
        results.push({ dialect, ...put, archived });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      log.warn({ err, dialect }, 'the lessons’ sentences could not be brought up to the course');
    }
  }
  if (results.some((r) => r.made + r.refreshed + r.archived > 0)) {
    await Promise.all([bustGamePools(cache), bustAvailability(cache)]).catch(() => undefined);
    for (const r of results) log.info({ ...r }, 'the games’ lesson sentences are as the course has them');
  }
  return results;
}
