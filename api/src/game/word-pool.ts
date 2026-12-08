/**
 * The words a Peyvok can ask for, in either dialect. The shared pool holds both dialects' game words and loanwords with
 * letters outside an alphabet, so a target must be a game word of its dialect typed only with that dialect's keys: a
 * lower-case Kurmancî word of Hawar letters (a capitalised headword is a name), or a Soranî word as the Soranî keyboard
 * writes it (shared `wordKey`, which reads the Arabic ه as ھ). Guesses are checked against the whole dictionary of the
 * dialect and the course's taught words.
 */
import type pg from 'pg';
import { KURMANCI_ALPHABET, dictionaryDialect, dictionaryKey, letterKey, lookupSpellings, wordKey, type LetterDialect } from '@kurda/shared';
import { normalizeWord } from './rhyme.js';

/** `dict_entries.dialect` of a Kurmancî word (the dictionary's spelling, not the games'). */
export const WORDLE_DIALECT = 'kurmanji';

/** The dialects Peyvok is played in; a game keeps the one it began in. */
export type WordleDialect = LetterDialect;

const LETTERS = new Set<string>(KURMANCI_ALPHABET);

/** Whether every letter of a Kurmancî word is on the Peyvok keyboard. */
export function isWordleWord(headword: string): boolean {
  const letters = [...letterKey(headword)];
  return letters.length > 0 && letters.every((ch) => LETTERS.has(ch));
}

/**
 * A word as a game of the dialect compares it, or '' when it is not one word of that dialect: Kurmancî as it always
 * was (lower case, NFC, letters only), Soranî in the Soranî keyboard's own letters.
 */
export function wordleKey(dialect: WordleDialect, word: string): string {
  return dialect === 'ckb' ? (wordKey('ckb', word) ?? '') : normalizeWord(word);
}

/** The Peyvok targets of a dialect in the pool, in a stable order (the daily pick indexes into it), each once. */
export async function loadWordlePool(executor: Pick<pg.Pool, 'query'>, dialect: WordleDialect = 'kmr'): Promise<string[]> {
  const res = await executor.query<{ headword: string }>(
    // in_games only: a target has to be a word somebody recognises (see
    // migration 1751000112000)
    `SELECT headword FROM dict_entries WHERE in_games AND dialect = $1 ORDER BY id`,
    [dictionaryDialect(dialect)],
  );
  if (dialect === 'kmr') return res.rows.map((r) => r.headword).filter((w) => isWordleWord(w) && w === w.toLowerCase());
  // a Soranî headword written with the Arabic ه or ك is the same word as one with ھ or ک, so it is set once
  return [...new Set(res.rows.map((r) => wordleKey('ckb', r.headword)).filter((w) => w !== ''))];
}

/** How many of a player's latest targets a new practice game or battle round leaves out. */
export const RECENT_TARGETS = 30;

/**
 * The words the given players were last set, at most `limit` each: their own daily and practice games and the battles
 * they raced.
 */
export async function recentTargets(
  executor: Pick<pg.Pool, 'query'>,
  userIds: readonly string[],
  limit: number = RECENT_TARGETS,
): Promise<Set<string>> {
  if (userIds.length === 0 || limit <= 0) return new Set();
  const res = await executor.query<{ target: string }>(
    `SELECT target FROM (
       SELECT target, row_number() OVER (PARTITION BY user_id ORDER BY at DESC) AS n FROM (
         SELECT g.user_id, g.target, g.started_at AS at FROM wordle_games g WHERE g.user_id = ANY($1::uuid[])
         UNION ALL
         SELECT p.user_id, b.target, COALESCE(b.started_at, b.created_at) AS at
           FROM wordle_battle_players p JOIN wordle_battles b ON b.id = p.battle_id
          WHERE p.user_id = ANY($1::uuid[]) AND NOT p.removed AND b.status IN ('active', 'finished')
       ) played
     ) latest WHERE n <= $2`,
    [userIds, limit],
  );
  return new Set(res.rows.map((r) => r.target));
}

/**
 * The dictionary entry a Peyvok answer is, for saving to the learner's words: the game word of its dialect spelt
 * exactly so (folded lookup, then compared as the game compares), curated first.
 */
export async function wordleEntryId(executor: Pick<pg.Pool, 'query'>, target: string, dialect: WordleDialect = 'kmr'): Promise<string | null> {
  const res = await executor.query<{ id: string; headword: string }>(
    `SELECT id, headword FROM dict_entries WHERE headword_folded = ANY($1::text[]) AND dialect = $2 ORDER BY in_games DESC, id LIMIT 20`,
    [spellingsOf(dialect, target), dictionaryDialect(dialect)],
  );
  const key = wordleKey(dialect, target);
  return res.rows.find((r) => wordleKey(dialect, r.headword) === key)?.id ?? null;
}

/** The folded keys a word may be stored under in its dialect's dictionary (Soranî also with the Arabic lookalikes). */
function spellingsOf(dialect: WordleDialect, word: string): string[] {
  if (dialect === 'kmr') return [dictionaryKey(word)];
  const key = wordleKey('ckb', word);
  return key ? [...new Set(lookupSpellings('ckb', key).map((s) => dictionaryKey(s)))] : [];
}

/**
 * Whether a Peyvok guess is a word: a dictionary entry of the game's dialect spelt exactly so, or a course word
 * (published word card) of that dialect.
 *
 * Found by the folded key (how imported lexicons are indexed, 1751000115000), then compared as the game compares: kecik
 * is not keçik, so a guess the tiles would score as another word is not accepted. Only the dialect's own entries count.
 * A taught word counts even if the dictionary lacks it.
 */
export async function isWordleGuess(executor: Pick<pg.Pool, 'query'>, normalized: string, dialect: WordleDialect = 'kmr'): Promise<boolean> {
  const key = wordleKey(dialect, normalized);
  if (!key) return false;
  const spellings = dialect === 'kmr' ? [normalized] : lookupSpellings('ckb', key);
  const res = await executor.query<{ headword: string }>(
    `(SELECT headword FROM dict_entries WHERE headword_folded = ANY($1::text[]) AND dialect = $2 LIMIT 50)
     UNION ALL
     (SELECT payload->>'word' FROM game_content
       WHERE kind = 'word_card' AND dialect = $3 AND status = 'published' AND review_status = 'approved' AND payload->>'word' = ANY($4::text[])
       LIMIT 1)`,
    [spellingsOf(dialect, key), dictionaryDialect(dialect), dialect, spellings],
  );
  return res.rows.some((r) => wordleKey(dialect, r.headword) === key);
}
