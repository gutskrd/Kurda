import type pg from 'pg';
import type { ExerciseType } from './repository.js';

/**
 * What spoken lines mean, in English, for a learner to say one from memory. The course already holds it: beside almost
 * every spoken line stands an item that asks what that line means, and its right answer is the meaning. An item that
 * names its own is left as it is, and a line nobody asks about has none and is repeated after its speaker as ever.
 */

/** Whether another item of the course gives this spoken item's line a meaning (index `exercises_line_meaning_idx`). */
export const hasMeaningSql = (alias: string): string =>
  `(${alias}.payload ? 'meaning' OR EXISTS (SELECT 1 FROM exercises m WHERE m.type = 'multiple_choice' AND m.payload->>'ask' = 'meaning' AND m.payload->>'prompt' = ${alias}.payload->>'prompt'))`;

/** The payloads in order, those of spoken lines the learner has met (`met`) with their meaning. */
export async function withMeanings(
  db: Pick<pg.Pool, 'query'>,
  exercises: ReadonlyArray<{ type: ExerciseType; payload: unknown; met?: boolean }>,
): Promise<unknown[]> {
  const lineOf = (ex: (typeof exercises)[number]): string | null => {
    const said = ex.payload as { prompt?: string; meaning?: string };
    return ex.type === 'speaking' && ex.met && !said.meaning ? (said.prompt ?? null) : null;
  };
  const lines = [...new Set(exercises.map(lineOf).filter((line) => line !== null))];
  const found = new Map<string, string>();
  if (lines.length > 0) {
    const { rows } = await db.query<{ line: string; meaning: string | null }>(
      `SELECT DISTINCT ON (e.payload->>'prompt') e.payload->>'prompt' AS line, e.payload->'options'->>(e.payload->>'correctIndex')::int AS meaning
         FROM exercises e
        WHERE e.type = 'multiple_choice' AND e.payload->>'ask' = 'meaning' AND e.payload->>'prompt' = ANY($1::text[])
        ORDER BY e.payload->>'prompt', e.id`,
      [lines],
    );
    for (const { line, meaning } of rows) if (meaning) found.set(line, meaning);
  }
  return exercises.map((ex) => {
    if (ex.type !== 'speaking') return ex.payload;
    // The meaning is sent only to be said from memory, so a line met for the first time goes without one it names itself.
    const { meaning: own, ...rest } = ex.payload as { prompt?: string; meaning?: string };
    const meaning = ex.met ? (own ?? found.get(rest.prompt ?? '')) : undefined;
    return meaning ? { ...rest, meaning } : rest;
  });
}
