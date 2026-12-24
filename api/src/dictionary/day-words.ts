/**
 * The day's words (shared/src/day-word.ts): which ones someone has met and how well they stuck, and where each is said
 * aloud. The word of a day itself is worked out alike by the phone and here, so neither has to ask the other.
 */
import type pg from 'pg';
import {
  DAY_WORDS,
  afterAsking,
  canHandInDayWord,
  dayWord,
  dayWordKurdish,
  dictionaryKey,
  isDayWord,
  lessonAudioKey,
  type DayWordId,
  type DayWordSound,
  type MetDayWord,
} from '@kurda/shared';
import type { Cache } from '../cache/cache.js';
import { inTransaction } from '../moderation/tx.js';

const DIALECTS = ['kmr', 'ckb'] as const;
/** The dictionary's names for the two. */
const IN_DICTIONARY = { kmr: 'kurmanji', ckb: 'sorani' } as const;

const SOUNDS_KEPT_SECONDS = 600;

interface MetRow {
  word: string;
  met_on: string;
  known: number;
  asked_on: string | null;
}

const COLUMNS = `word, to_char(met_on, 'YYYY-MM-DD') AS met_on, known, to_char(asked_on, 'YYYY-MM-DD') AS asked_on`;

const toMet = (row: MetRow & { word: DayWordId }): MetDayWord => ({ word: row.word, metOn: row.met_on, known: row.known, askedOn: row.asked_on });

/** What a phone hands in: words opened on their days, and how asking about earlier ones went. */
export interface DayWordNews {
  met: ReadonlyArray<{ word: DayWordId; on: string }>;
  asked: ReadonlyArray<{ word: DayWordId; right: boolean; on: string }>;
}

export class DayWordsService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly cache: Cache,
  ) {}

  /** Every word someone has met, the latest first; one that is no longer among the words is left out. */
  async met(userId: string, db: Pick<pg.Pool, 'query'> = this.pool): Promise<MetDayWord[]> {
    const { rows } = await db.query<MetRow>(`SELECT ${COLUMNS} FROM user_day_words WHERE user_id = $1 ORDER BY met_on DESC, word`, [userId]);
    return rows.filter((row): row is MetRow & { word: DayWordId } => isDayWord(row.word)).map(toMet);
  }

  /**
   * Takes what a phone hands in, the same news twice counting once: a word is met on the day it was the day's word,
   * and an earlier one is asked about at most once a day. What does not hold is left out rather than refused, so one
   * stale line never keeps the rest of an offline phone's news from arriving.
   */
  async handIn(userId: string, news: DayWordNews, now: Date = new Date()): Promise<MetDayWord[]> {
    const met = news.met.filter((m) => canHandInDayWord(m.on, now) && dayWord(m.on) === m.word);
    const asked = news.asked.filter((a) => canHandInDayWord(a.on, now)).sort((a, b) => a.on.localeCompare(b.on));
    return inTransaction(this.pool, async (client) => {
      if (met.length > 0) {
        await client.query(
          `INSERT INTO user_day_words (user_id, word, met_on)
           SELECT $1, m.word, m.met_on FROM unnest($2::text[], $3::date[]) AS m(word, met_on)
           ON CONFLICT (user_id, word) DO NOTHING`,
          [userId, met.map((m) => m.word), met.map((m) => m.on)],
        );
      }
      if (asked.length > 0) {
        const { rows } = await client.query<MetRow>(
          `SELECT ${COLUMNS} FROM user_day_words WHERE user_id = $1 AND word = ANY($2::text[]) ORDER BY word FOR UPDATE`,
          [userId, asked.map((a) => a.word)],
        );
        const words = new Map(rows.filter((row): row is MetRow & { word: DayWordId } => isDayWord(row.word)).map((row) => [row.word, toMet(row)]));
        const changed = new Set<DayWordId>();
        for (const { word, right, on } of asked) {
          const had = words.get(word);
          if (!had || on <= had.metOn || (had.askedOn !== null && on <= had.askedOn)) continue;
          words.set(word, afterAsking(had, right, on));
          changed.add(word);
        }
        const rowsNow = [...changed].map((word) => words.get(word)!);
        if (rowsNow.length > 0) {
          await client.query(
            `UPDATE user_day_words w SET known = n.known, asked_on = n.asked_on
               FROM unnest($2::text[], $3::smallint[], $4::date[]) AS n(word, known, asked_on)
              WHERE w.user_id = $1 AND w.word = n.word`,
            [userId, rowsNow.map((m) => m.word), rowsNow.map((m) => m.known), rowsNow.map((m) => m.askedOn)],
          );
        }
      }
      return this.met(userId, client);
    });
  }

  /**
   * Where each word is said aloud, in both Kurdishes: the studio's recording of it, else the dictionary's. The same
   * for everyone, so it is read once and kept a few minutes; a word nobody has recorded yet is not in it.
   */
  sounds(): Promise<DayWordSound[]> {
    return this.cache.withCache('day-words', 'sounds', SOUNDS_KEPT_SECONDS, () => this.readSounds());
  }

  private async readSounds(): Promise<DayWordSound[]> {
    const wanted = DAY_WORDS.flatMap((word) => DIALECTS.map((dialect) => ({ word, dialect, says: dayWordKurdish(word, dialect) })));
    const [studio, dictionary] = await Promise.all([
      this.pool.query<{ key: string; url: string }>(`SELECT key, url FROM lesson_audio WHERE key = ANY($1::text[])`, [wanted.map((w) => lessonAudioKey(w.says))]),
      this.pool.query<{ headword: string; dialect: string; url: string }>(
        `SELECT e.headword, a.dialect, a.audio_url AS url
           FROM dict_entries e JOIN dict_audio a ON a.entry_id = e.id
          WHERE e.headword_folded = ANY($1::text[]) ORDER BY a.id`,
        [[...new Set(wanted.map((w) => dictionaryKey(w.says)))]],
      ),
    ]);
    const recorded = new Map(studio.rows.map((r) => [r.key, r.url]));
    const spoken = new Map(dictionary.rows.map((r) => [`${r.dialect}:${r.headword.toLowerCase()}`, r.url]));
    return wanted.flatMap(({ word, dialect, says }): DayWordSound[] => {
      const url = recorded.get(lessonAudioKey(says)) ?? spoken.get(`${IN_DICTIONARY[dialect]}:${says.toLowerCase()}`);
      return url ? [{ word, dialect, url }] : [];
    });
  }
}
