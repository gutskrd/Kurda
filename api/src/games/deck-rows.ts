/**
 * Putting a deck file's rows into `game_content`: new ones published as starter content, and ones already there brought
 * in line with the file, so a corrected card reaches every database. A row a person edited or reviewed is theirs and is
 * never changed.
 */
import type pg from 'pg';
import type { GameContentKind, GameDialect } from '@kurda/shared';

export interface DeckContentRow {
  kind: GameContentKind;
  level: number;
  payload: unknown;
  /** where the row came from, one of its own in its kind and variety */
  origin: string;
}

type Client = Pick<pg.PoolClient, 'query'>;

/** Inserts the rows, or refreshes the ones nobody has touched. Says how many were made and how many changed. */
export async function putDeckRows(client: Client, dialect: GameDialect, rows: readonly DeckContentRow[]): Promise<{ made: number; refreshed: number }> {
  const res = await client.query<{ made: boolean }>(
    `INSERT INTO game_content (kind, dialect, level, payload, source, origin, status, review_status, reviewed_at, published_at)
     SELECT d.kind, $1::text, d.level, d.payload, 'starter', d.origin, 'published', 'approved', now(), now()
       FROM jsonb_to_recordset($2::jsonb) AS d(kind text, level smallint, payload jsonb, origin text)
     ON CONFLICT (kind, dialect, origin) WHERE origin IS NOT NULL DO UPDATE
        SET level = EXCLUDED.level, payload = EXCLUDED.payload, status = 'published', review_status = 'approved',
            reviewed_at = COALESCE(game_content.reviewed_at, now()), published_at = COALESCE(game_content.published_at, now()),
            lock_version = game_content.lock_version + 1
      WHERE game_content.source = 'starter' AND game_content.updated_by IS NULL AND game_content.reviewed_by IS NULL
        AND (game_content.payload IS DISTINCT FROM EXCLUDED.payload OR game_content.level IS DISTINCT FROM EXCLUDED.level
             OR game_content.status <> 'published')
     RETURNING (xmax = 0) AS made`,
    [dialect, JSON.stringify(rows.map(({ kind, level, payload, origin }) => ({ kind, level, payload, origin })))],
  );
  const made = res.rows.filter((r) => r.made).length;
  return { made, refreshed: res.rows.length - made };
}

/**
 * Archives the untouched rows a deck once put in (their origins start with `prefix`) and its file no longer holds. A
 * `kind` keeps it to that kind, for a prefix other kinds' rows have too.
 */
export async function archiveGoneDeckRows(
  client: Client,
  dialect: GameDialect,
  prefix: string,
  rows: readonly DeckContentRow[],
  kind: GameContentKind | null = null,
): Promise<number> {
  const res = await client.query(
    `UPDATE game_content SET status = 'archived', lock_version = lock_version + 1
      WHERE dialect = $1 AND source = 'starter' AND status <> 'archived' AND starts_with(origin, $2)
        AND updated_by IS NULL AND reviewed_by IS NULL AND ($5::text IS NULL OR kind = $5)
        AND (kind, origin) NOT IN (SELECT * FROM unnest($3::text[], $4::text[]))`,
    [dialect, prefix, rows.map((r) => r.kind), rows.map((r) => r.origin), kind],
  );
  return res.rowCount ?? 0;
}
