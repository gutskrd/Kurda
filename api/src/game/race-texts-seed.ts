/**
 * The typing race's built-in texts (@kurda/shared `race-texts`), drawn from the starter stories, the road's lessons and
 * the proverbs and riddles, and kept in `race_texts` on every start beside the texts admins write.
 *
 * Each built-in row carries its `source_key`, so a start adds only what is new, brings an untouched row's title and
 * length up to date, and switches off one whose words are gone rather than deleting it (its races keep their text).
 * A row an admin has saved or switched off (`curated_at`) is left as they left it, and an admin's own texts are never
 * touched. Nothing here throws: a broken file leaves the race with the texts it already has.
 */
import { readdir, readFile } from 'node:fs/promises';
import type pg from 'pg';
import type { FastifyBaseLogger } from 'fastify';
import { raceTextsFrom, type BuiltInRaceText, type RaceTextInputs } from '@kurda/shared';
import { STARTER_STORY_FILES, STARTER_STORY_VERSIONS } from '../stories/import.js';
import { STARTER_LORE_FILES } from '../lore/starters.js';
import { ROAD_DIR } from '../content/road-seed.js';

export interface RaceTextFiles {
  stories: readonly URL[];
  /** the road's unit files (`unit-NN.json`) and, in `i18n/ckb.json`, its Soranî strings */
  roadDir: URL;
  proverbs: URL;
  riddles: URL;
}

export const RACE_TEXT_FILES: RaceTextFiles = {
  stories: STARTER_STORY_FILES,
  roadDir: ROAD_DIR,
  proverbs: STARTER_LORE_FILES.proverb,
  riddles: STARTER_LORE_FILES.riddle,
};

const UNIT_FILE = /^unit-\d{2}\.json$/;

async function json(file: URL): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown>;
}

const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

/** What the extractor reads, from the content files. */
export async function readRaceTextInputs(files: RaceTextFiles = RACE_TEXT_FILES): Promise<RaceTextInputs> {
  const stories = (await Promise.all(files.stories.map(json))).flatMap((f) => list<RaceTextInputs['stories'][number]>(f.stories));
  const unitFiles = (await readdir(files.roadDir)).filter((name) => UNIT_FILE.test(name)).sort();
  const units = (await Promise.all(unitFiles.map((name) => json(new URL(name, files.roadDir))))).flatMap((f) =>
    list<RaceTextInputs['units'][number]>(f.units),
  );
  const strings = (await json(new URL('i18n/ckb.json', files.roadDir))).strings;
  return {
    stories,
    units,
    sorani: typeof strings === 'object' && strings !== null ? (strings as Record<string, string>) : {},
    proverbs: list((await json(files.proverbs)).proverbs),
    riddles: list((await json(files.riddles)).riddles),
    bothVarieties: new Set(STARTER_STORY_VERSIONS.flat()),
  };
}

export interface RaceTextSeedResult {
  /** built-in texts the content gives now */
  total: number;
  added: number;
  /** untouched rows whose title or length changed, or that came back */
  updated: number;
  /** untouched rows switched off because their words are no longer in the content */
  retired: number;
}

/**
 * Keep the built-in texts in step with the content. `texts` stands in for the content files (tests); by default they
 * are read and extracted here. Returns null when the texts could not be read or saved, after logging why.
 */
export async function seedRaceTexts(
  pool: pg.Pool,
  log: Pick<FastifyBaseLogger, 'info' | 'warn'>,
  texts?: readonly BuiltInRaceText[],
): Promise<RaceTextSeedResult | null> {
  let builtIn: readonly BuiltInRaceText[];
  try {
    builtIn = texts ?? raceTextsFrom(await readRaceTextInputs());
  } catch (err) {
    log.warn({ err }, 'race texts could not be read from the content; the race keeps the texts it has');
    return null;
  }
  const columns = [
    builtIn.map((t) => t.key),
    builtIn.map((t) => t.title),
    builtIn.map((t) => t.body),
    builtIn.map((t) => t.language),
    builtIn.map((t) => t.difficulty),
  ];
  const rows = `unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::int[]) AS x(source_key, title, body, language, difficulty)`;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // two instances starting together take turns, so neither adds a row the other is adding
    await client.query(`SELECT pg_advisory_xact_lock(hashtext('race_texts:built-in'))`);
    const added = await client.query(
      `INSERT INTO race_texts (source_key, title, body, language, difficulty, active)
       SELECT x.source_key, x.title, x.body, x.language, x.difficulty, true FROM ${rows}
       ON CONFLICT (source_key) WHERE source_key IS NOT NULL DO NOTHING`,
      columns,
    );
    const updated = await client.query(
      `UPDATE race_texts r SET title = x.title, body = x.body, language = x.language, difficulty = x.difficulty, active = true
         FROM ${rows}
        WHERE r.source_key = x.source_key AND r.curated_at IS NULL
          AND (r.title, r.body, r.language, r.difficulty, r.active) IS DISTINCT FROM (x.title, x.body, x.language, x.difficulty, true)`,
      columns,
    );
    const retired = await client.query(
      `UPDATE race_texts SET active = false
        WHERE source_key IS NOT NULL AND curated_at IS NULL AND active AND source_key <> ALL($1::text[])`,
      [columns[0]],
    );
    await client.query('COMMIT');
    const result = { total: builtIn.length, added: added.rowCount ?? 0, updated: updated.rowCount ?? 0, retired: retired.rowCount ?? 0 };
    log.info(result, 'race texts seeded from the stories, lessons, proverbs and riddles');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    log.warn({ err }, 'race texts could not be seeded; the race keeps the texts it has');
    return null;
  } finally {
    client.release();
  }
}
