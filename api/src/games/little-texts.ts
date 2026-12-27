/**
 * Little texts (api/content/games/little-texts/*.json): short everyday texts written for the games in both varieties of
 * Kurdish, a sentence at a time with its meaning in every interface language.
 *
 * One text feeds two games: the whole of it is a passage for the Memory Thief, and each of its sentences short enough
 * for the tiles is one for Build a Sentence, with the other orders its words may take. The words the thief may take are
 * chosen by hand, as the text writes them, with their meanings.
 *
 * Seeded at each start when the files changed (`content_seeds` remembers their fingerprint), through deck-rows.ts, so a
 * correction reaches every database and a row a person edited stays theirs. A file that cannot be read, or a text that
 * fails its checks, is logged and left out; nothing here throws.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type pg from 'pg';
import type { FastifyBaseLogger } from 'fastify';
import { z } from 'zod';
import { GAME_DIALECTS, SENTENCE_WORDS, checkGameContent, foldForDialect, gameWords, sentenceShape, type GameDialect } from '@kurda/shared';
import type { Cache } from '../cache/cache.js';
import { bustAvailability } from './availability.js';
import { archiveGoneDeckRows, putDeckRows, type DeckContentRow } from './deck-rows.js';
import { bustGamePools, sentenceKey } from './sources.js';

export const LITTLE_TEXT_THEMES = ['home', 'village', 'town', 'friends', 'nature', 'tales', 'table', 'hands', 'road'] as const;
export const LITTLE_TEXT_FILES: readonly URL[] = LITTLE_TEXT_THEMES.map((theme) => new URL(`../../content/games/little-texts/${theme}.json`, import.meta.url));

const text = z.string().trim().min(1);
const meanings = { en: text, de: text, es: text, fr: text, nl: text, sv: text, tr: text, ar: text, fa: text };
const both = z.strictObject({ kmr: text, ckb: text });

const littleText = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]{3,40}$/),
  level: z.number().int().min(1).max(5),
  title: both,
  lines: z
    .array(
      z.strictObject({
        kmr: text,
        ckb: text,
        ...meanings,
        /** the sentence's other natural orders, with exactly its words */
        orders: z.strictObject({ kmr: z.array(text).optional(), ckb: z.array(text).optional() }).optional(),
        /** a new paragraph starts here */
        paragraph: z.literal(true).optional(),
        /** false for a sentence that makes no sense away from its text */
        alone: z.literal(false).optional(),
      }),
    )
    .min(2),
  /** words the thief may take: as each variety's text writes them, and what they mean, in dictionary form */
  words: z.array(z.strictObject({ written: z.strictObject({ kmr: text.optional(), ckb: text.optional() }), ku: text, ckb: text, ...meanings })).min(2),
});
export type LittleText = z.infer<typeof littleText>;
export const littleTextsFile = z.strictObject({ texts: z.array(littleText) });

const ORIGIN = 'deck:little-texts:';
const LANGUAGES = ['en', 'de', 'es', 'fr', 'nl', 'sv', 'tr', 'ar', 'fa'] as const;

/** A sentence somebody speaks, or that hands over to one: tiles cannot show who says what. */
const SPOKEN = /[«»“”":]/u;

/** The rows a variety gets from the texts (pure), and what is wrong with the ones left out. */
export function littleTextRows(texts: readonly LittleText[], dialect: GameDialect): { rows: DeckContentRow[]; issues: string[] } {
  const rows: DeckContentRow[] = [];
  const issues: string[] = [];
  const other: GameDialect = dialect === 'kmr' ? 'ckb' : 'kmr';
  // the other variety's Kurdish is a translation too, under the language its readers use
  const otherLocale = other === 'kmr' ? 'ku' : 'ckb';
  const sentences = new Set<string>();
  const add = (kind: 'passage' | 'sentence', level: number, payload: unknown, origin: string): void => {
    const checked = checkGameContent(kind, dialect, payload);
    if (checked.ok) rows.push({ kind, level, payload: checked.payload, origin });
    else issues.push(`${origin}: ${checked.issues.map((i) => `${i.path} ${i.message}`).join('; ')}`);
  };
  for (const t of texts) {
    const join = (of: (line: LittleText['lines'][number]) => string): string => t.lines.map((l, i) => (i === 0 ? '' : l.paragraph ? '\n' : ' ') + of(l)).join('');
    const meaningOf = (from: Record<(typeof LANGUAGES)[number], string>, kurdish: string) => ({ ...Object.fromEntries(LANGUAGES.map((code) => [code, from[code]])), [otherLocale]: kurdish });
    const words = t.words.flatMap((w) => {
      const term = w.written[dialect];
      return term === undefined ? [] : [{ term, meanings: meaningOf(w, other === 'kmr' ? w.ku : w.ckb) }];
    });
    add(
      'passage',
      t.level,
      {
        title: t.title[dialect],
        text: join((l) => l[dialect]),
        translation: { ...Object.fromEntries(LANGUAGES.map((code) => [code, join((l) => l[code])])), [otherLocale]: join((l) => l[other]) },
        hidden: words,
      },
      `${ORIGIN}${t.id}`,
    );
    t.lines.forEach((l, i) => {
      const ku = l[dialect];
      const own = gameWords(ku);
      if (l.alone === false || SPOKEN.test(ku) || own.length < SENTENCE_WORDS.min || own.length > SENTENCE_WORDS.max) return;
      const key = sentenceKey(dialect, ku);
      if (sentences.has(key)) return;
      sentences.add(key);
      const spelled = new Set(own.map((w) => foldForDialect(w, dialect)));
      const glosses = words.filter((w) => spelled.has(foldForDialect(w.term, dialect))).map((w) => ({ word: own.find((x) => foldForDialect(x, dialect) === foldForDialect(w.term, dialect))!, meanings: w.meanings }));
      add('sentence', sentenceShape(ku, l.en, dialect).level, { ku, meanings: meaningOf(l, l[other]), orders: l.orders?.[dialect] ?? [], glosses }, `${ORIGIN}${t.id}:${i}`);
    });
  }
  return { rows, issues };
}

/** The texts of the files, the ones that can be read, and what is wrong with the rest. */
export async function readLittleTexts(files: readonly URL[] = LITTLE_TEXT_FILES): Promise<{ texts: LittleText[]; fingerprint: string; issues: string[] }> {
  const texts: LittleText[] = [];
  const issues: string[] = [];
  const hash = createHash('sha256');
  for (const file of files) {
    const raw = await readFile(file, 'utf8');
    hash.update(raw);
    const parsed = littleTextsFile.safeParse(JSON.parse(raw));
    if (parsed.success) texts.push(...parsed.data.texts);
    else issues.push(`${file.pathname}: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  }
  return { texts, fingerprint: hash.digest('hex').slice(0, 16), issues };
}

export interface LittleTextsResult {
  dialect: GameDialect;
  made: number;
  refreshed: number;
  archived: number;
}

export async function seedLittleTexts(
  pool: pg.Pool,
  log: Pick<FastifyBaseLogger, 'info' | 'warn'>,
  cache: Cache | null = null,
  files: readonly URL[] = LITTLE_TEXT_FILES,
): Promise<LittleTextsResult[]> {
  const results: LittleTextsResult[] = [];
  try {
    const { texts, fingerprint, issues } = await readLittleTexts(files);
    if (issues.length > 0) {
      log.warn({ issues }, 'the little texts are not all readable; nothing of them was seeded');
      return results;
    }
    for (const dialect of GAME_DIALECTS) {
      const mark = `game_content:little-texts:${dialect}`;
      const seeded = await pool.query(`SELECT 1 FROM content_seeds WHERE name = $1`, [`${mark}:${fingerprint}`]);
      if ((seeded.rowCount ?? 0) > 0) continue;
      const read = littleTextRows(texts, dialect);
      if (read.issues.length > 0) log.warn({ dialect, issues: read.issues.slice(0, 20) }, 'little texts with errors were left out');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const put = await putDeckRows(client, dialect, read.rows);
        const archived = await archiveGoneDeckRows(client, dialect, ORIGIN, read.rows);
        // one mark a variety: going back to earlier files seeds them again
        await client.query(`DELETE FROM content_seeds WHERE starts_with(name, $1)`, [`${mark}:`]);
        await client.query(`INSERT INTO content_seeds (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`, [`${mark}:${fingerprint}`]);
        await client.query('COMMIT');
        results.push({ dialect, ...put, archived });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        log.warn({ err, dialect }, 'the little texts could not be seeded');
      } finally {
        client.release();
      }
    }
    if (results.length > 0) {
      await bustGamePools(cache);
      await bustAvailability(cache);
      for (const r of results) log.info({ ...r }, 'the little texts are in');
    }
  } catch (err) {
    log.warn({ err }, 'the little texts could not be seeded');
  }
  return results;
}
