/**
 * Choosing the word a rhyme round opens on. A prompt nothing rhymes with is an unscoreable round; since a rhyme is a
 * shared ending (1751000117000), "has this word any partner" is one indexed lookup, checked before the round starts.
 * The check is against the dictionary (what players may answer with), not the pool.
 *
 * Curated prompts still win: `is_rhyme_prompt` chooses the candidates, and this chooses among them.
 */
import type pg from 'pg';
import { rhymeEnding, rhymePattern, type Dialect } from './rhyme.js';

/** How many random candidates to consider before settling for the first. */
const TRIES = 5;

type Executor = Pick<pg.Pool, 'query'>;

interface Candidate {
  headword: string;
  headword_normalized: string;
}

/**
 * The dictionary files Kurmancî under 'kurmanji' (the courses' spelling); rhyme games say 'kurmanci', as Stories do.
 */
const DICTIONARY_DIALECT: Record<Dialect, string> = { kurmanci: 'kurmanji', sorani: 'sorani' };

/** What a new prompt steers clear of: the words a player was set lately, and the endings of the last few. */
export interface PromptHistory {
  /** recent prompts, newest first */
  recent: readonly string[];
}

/** How many of the newest prompts' endings a new prompt tries not to share, so -an does not follow -an. */
const FRESH_ENDINGS = 2;

/**
 * A random pool prompt that something in the dictionary rhymes with. With a `dialect`, candidates and partners are
 * limited to that dialect, so a Soranî round never gets a Latin-script prompt; without one any word will do.
 *
 * A player's recent prompts are left out while others remain, and a candidate ending unlike the last few prompts'
 * is tried first, so rounds do not keep landing on the same few endings.
 *
 * Null only when the pool (of that dialect) is empty. If no candidate has a partner, the first is returned anyway: a
 * thin round beats no game.
 */
export async function pickRhymePrompt(executor: Executor, dialect?: Dialect, history: PromptHistory = { recent: [] }): Promise<string | null> {
  const dict = dialect ? DICTIONARY_DIALECT[dialect] : null;
  const pick = (avoid: readonly string[]) =>
    executor.query<Candidate>(
      `SELECT headword, headword_normalized FROM dict_entries
        WHERE headword_normalized <> '' AND in_games AND ($2::text IS NULL OR dialect = $2)
          -- prefer curated prompts; fall back to the game pool while none are
          -- marked, so rounds keep working before anyone has curated. The
          -- fallback is bounded by in_games: without it an imported lexicon
          -- would hand players a prompt nobody would recognise (1751000112000).
          AND (is_rhyme_prompt OR NOT EXISTS (
                SELECT 1 FROM dict_entries
                 WHERE is_rhyme_prompt AND in_games AND ($2::text IS NULL OR dialect = $2)))
          AND NOT (headword = ANY($3::text[]))
        ORDER BY random() LIMIT $1`,
      [TRIES * 2, dict, avoid],
    );
  let candidates = await pick(history.recent);
  // every prompt played lately: any will do again
  if (candidates.rows.length === 0 && history.recent.length > 0) candidates = await pick([]);
  const first = candidates.rows[0];
  if (!first) return null;

  const lately = new Set(history.recent.slice(0, FRESH_ENDINGS).map((w) => rhymeEnding(w, dialect ?? 'kurmanci')));
  const fresh = (c: Candidate): boolean => !lately.has(rhymeEnding(c.headword, dialect ?? 'kurmanci'));
  const ordered = [...candidates.rows.filter(fresh), ...candidates.rows.filter((c) => !fresh(c))].slice(0, TRIES);

  for (const candidate of ordered) {
    // a partner by the dialect's own rule (rhyme.ts): the rime in Kurmancî, the last letters in Soranî
    const pattern = rhymePattern(candidate.headword, dialect ?? 'kurmanci');
    if (pattern === null) continue;
    // the prefix bound as a parameter, so the reversed-headword index answers it as a range rather than the table
    // being read; the pattern then tells a partner from a word that only shares those letters
    const partner = await executor.query(
      `SELECT 1 FROM dict_entries
        WHERE rhyme_key LIKE $1 || '%' AND rhyme_key ~ $2 AND headword_normalized <> $3 AND ($4::text IS NULL OR dialect = $4) LIMIT 1`,
      [pattern.prefix, pattern.any, candidate.headword_normalized, dict],
    );
    if (partner.rowCount) return candidate.headword;
  }
  return ordered[0]?.headword ?? first.headword;
}

/** How many of a player's latest prompts a new round leaves out. */
export const RECENT_PROMPTS = 40;

/**
 * The prompts the given players were set lately in a dialect, newest first: their training rounds and the matches they
 * played, within the last two months.
 */
export async function recentRhymePrompts(executor: Executor, userIds: readonly string[], dialect: Dialect, limit: number = RECENT_PROMPTS): Promise<string[]> {
  if (userIds.length === 0 || limit <= 0) return [];
  const res = await executor.query<{ prompt: string }>(
    `SELECT prompt FROM (
       (SELECT prompt, started_at AS at FROM rhyme_games
         WHERE user_id = ANY($1::uuid[]) AND dialect = $2 AND started_at > now() - interval '60 days'
         ORDER BY started_at DESC LIMIT $3)
       UNION ALL
       (SELECT m.prompt, p.joined_at AS at FROM rhyme_match_players p JOIN rhyme_matches m ON m.id = p.match_id
         WHERE p.user_id = ANY($1::uuid[]) AND m.dialect = $2 AND p.joined_at > now() - interval '60 days'
         ORDER BY p.joined_at DESC LIMIT $3)
     ) recent ORDER BY at DESC LIMIT $3`,
    [userIds, dialect, limit],
  );
  return [...new Set(res.rows.map((r) => r.prompt))];
}
