/**
 * The rhyme prompts migration 1751001041000 sets, against the migrated dictionary: each is a game word of its dialect
 * with at least eight perfect partners among that dialect's game words, so no round opens on an ending nobody can match.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { classifyRhyme, type Dialect } from './rhyme.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface WordsMigration {
  KMR_PROMPTS: string[];
  CKB_PROMPTS: string[];
}

const path = '../../migrations/1751001041000_game-words-both-dialects.js';
const words = (await import(/* @vite-ignore */ path)) as WordsMigration;

describe.skipIf(!DATABASE_URL)('the rhyme prompts in the dictionary (integration)', () => {
  let pool: pg.Pool;

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool.end();
  });

  it.each([
    ['kurmanji', 'kurmanci', words.KMR_PROMPTS],
    ['sorani', 'sorani', words.CKB_PROMPTS],
  ] as Array<[string, Dialect, string[]]>)('are %s game words with eight partners each', async (stored, dialect, prompts) => {
    const res = await pool.query<{ headword: string; is_rhyme_prompt: boolean }>(
      `SELECT headword, is_rhyme_prompt FROM dict_entries WHERE in_games AND dialect = $1`,
      [stored],
    );
    const game = res.rows.map((r) => r.headword);
    const flagged = new Set(res.rows.filter((r) => r.is_rhyme_prompt).map((r) => r.headword));
    for (const p of prompts) {
      expect(flagged.has(p), p).toBe(true);
      const partners = game.filter((w) => w !== p && classifyRhyme(p, w, dialect) === 'perfect');
      expect(partners.length, p).toBeGreaterThanOrEqual(8);
    }
  });
});
