import type pg from 'pg';
import { dayWord, dayWordKurdish, dictionaryKey } from '@kurda/shared';
import { localDate } from '../streaks/streak-logic.js';
import type { PartOfSpeech } from './repository.js';
import { wordOfDayIndex } from './word-of-day.js';

export interface WordOfDay {
  entryId: string;
  headword: string;
  dialect: string;
  pos: PartOfSpeech | null;
  definitionEn: string | null;
  definitionKu: string | null;
  date: string;
}

/**
 * The day's word as a dictionary entry: the same painted word every app shows that day (shared/src/day-word.ts), by its
 * Kurmancî name. A dictionary that lacks it falls back to the words picked for it, one a day in turn.
 */
export class WordOfDayService {
  constructor(private readonly pool: pg.Pool) {}

  async today(timeZone: string, now: Date = new Date()): Promise<WordOfDay | null> {
    const day = localDate(now, timeZone);
    const entryId = (await this.painted(day)) ?? (await this.picked(day));
    if (!entryId) return null;

    const entry = await this.pool.query<{ headword: string; dialect: string }>(
      `SELECT headword, dialect FROM dict_entries WHERE id = $1`,
      [entryId],
    );
    if (entry.rowCount === 0) return null;

    const sense = await this.pool.query<{
      pos: PartOfSpeech;
      definition_en: string | null;
      definition_ku: string | null;
    }>(
      `SELECT pos, definition_en, definition_ku FROM dict_senses WHERE entry_id = $1 ORDER BY position ASC LIMIT 1`,
      [entryId],
    );

    return {
      entryId,
      headword: entry.rows[0]!.headword,
      dialect: entry.rows[0]!.dialect,
      pos: sense.rows[0]?.pos ?? null,
      definitionEn: sense.rows[0]?.definition_en ?? null,
      definitionKu: sense.rows[0]?.definition_ku ?? null,
      date: day,
    };
  }

  /** The entry of the day's painted word, spelled just so. */
  private async painted(day: string): Promise<string | null> {
    const word = dayWordKurdish(dayWord(day), 'kmr');
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT id FROM dict_entries WHERE headword_folded = $1 AND dialect = 'kurmanji' AND lower(headword) = lower($2) ORDER BY id LIMIT 1`,
      [dictionaryKey(word), word],
    );
    return rows[0]?.id ?? null;
  }

  private async picked(day: string): Promise<string | null> {
    const pool = await this.pool.query<{ entry_id: string }>(
      `SELECT entry_id FROM dict_wotd_pool ORDER BY position ASC`,
    );
    if (pool.rows.length === 0) return null;
    return pool.rows[wordOfDayIndex(day, pool.rows.length)]!.entry_id;
  }
}
