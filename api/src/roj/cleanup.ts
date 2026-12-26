/**
 * The end of a Roj: thirty days after it was shared it is deleted with who saw it and its pictures, unless its owner
 * keeps it in a memory or a report about it is still open. The faces friends took on the spot for it follow. Run by
 * jobs/roj-jobs.ts; safe to run twice at once.
 */
import type pg from 'pg';
import { ROJ_KEEP_DAYS, ROJ_NOW } from '@kurda/shared';
import type { MediaStorage } from '../media/storage.js';
import { OPEN_CASE_PREDICATE } from '../moderation/reports-service.js';
import { inTransaction } from '../moderation/tx.js';
import { inMemorySql } from './access.js';
import { dropFaces } from './faces.js';
import { finishPictures, letGoOfPictures, lockPictures, pictureKeys } from './pictures.js';

/** How many go in one transaction. */
const BATCH = 200;

/** SQL: Roj `r` is past its days and nothing keeps it. `$1` is ROJ_KEEP_DAYS. */
const overSql = (r: string): string => `(${r}.created_at < now() - make_interval(days => $1::int) AND NOT ${inMemorySql(r)}
       AND NOT EXISTS (SELECT 1 FROM moderation_cases c WHERE c.source = 'report' AND c.source_ref = 'roj:' || ${r}.id::text AND c.${OPEN_CASE_PREDICATE}))`;

/**
 * SQL: face `f` was taken on the spot and its reaction is gone, or the chat message under it, with an hour for one being put on. One taken down by a ban
 * waits for that to be settled.
 */
const looseSql = (f: string): string => `(${f}.reaction = '${ROJ_NOW}' AND ${f}.status = 'published' AND ${f}.updated_at < now() - interval '1 hour'
       AND NOT EXISTS (SELECT 1 FROM roj_seen s WHERE s.face_id = ${f}.id)
       AND NOT EXISTS (SELECT 1 FROM post_engagements e WHERE e.face_id = ${f}.id)
       AND NOT EXISTS (SELECT 1 FROM dm_message_reactions d JOIN dm_messages dm ON dm.id = d.message_id WHERE d.face_id = ${f}.id AND dm.deleted_at IS NULL)
       AND NOT EXISTS (SELECT 1 FROM group_message_reactions g JOIN group_messages gm ON gm.id = g.message_id WHERE g.face_id = ${f}.id AND gm.deleted_at IS NULL)
       AND NOT EXISTS (SELECT 1 FROM moderation_cases c
                        WHERE c.source = 'report' AND c.source_ref = 'roj_face:' || ${f}.id::text AND c.${OPEN_CASE_PREDICATE}))`;

/** Deletes every Roj whose days are over, and the faces taken for them, and says how many Roj. */
export async function deleteEndedRoj(
  pool: pg.Pool,
  storage: MediaStorage | null,
  opts: { batch?: number; log?: { warn(obj: unknown, msg: string): void } } = {},
): Promise<number> {
  const batch = opts.batch ?? BATCH;
  let deleted = 0;
  for (;;) {
    const { found, gone, letGo } = await inTransaction(pool, async (client) => {
      const due = await client.query<{ id: string }>(
        `SELECT r.id FROM roj_items r WHERE ${overSql('r')} ORDER BY r.created_at, r.id LIMIT $2 FOR UPDATE SKIP LOCKED`,
        [ROJ_KEEP_DAYS, batch],
      );
      // asked again now they are locked: one may have gone into a memory, or been reported, while the first read ran
      const over = await client.query<{ picture_key: string | null; face_key: string | null }>(
        `DELETE FROM roj_items r WHERE r.id = ANY($2::uuid[]) AND ${overSql('r')} RETURNING r.picture_key, r.face_key`,
        [ROJ_KEEP_DAYS, due.rows.map((r) => r.id)],
      );
      return { found: due.rows.length, gone: over.rows.length, letGo: await letGoOfPictures(client, over.rows.flatMap(pictureKeys)) };
    });
    await finishPictures(pool, storage, letGo, opts.log);
    deleted += gone;
    if (found < batch || gone === 0) break;
  }
  await deleteLooseFaces(pool, storage, batch, opts.log);
  // a day's count is asked about on its own day only; and a memory whose last day moderation deleted has nothing left
  await pool.query(`DELETE FROM roj_day_counts WHERE day < (now() AT TIME ZONE 'UTC')::date - 2`);
  await pool.query(
    `DELETE FROM roj_memories m WHERE m.updated_at < now() - interval '1 day' AND NOT EXISTS (SELECT 1 FROM roj_memory_items i WHERE i.memory_id = m.id)`,
  );
  return deleted;
}

async function deleteLooseFaces(pool: pg.Pool, storage: MediaStorage | null, batch: number, log?: { warn(obj: unknown, msg: string): void }): Promise<void> {
  for (;;) {
    const { gone, letGo } = await inTransaction(pool, async (client) => {
      const due = await client.query<{ id: string; picture_key: string }>(
        `SELECT f.id, f.picture_key FROM roj_faces f WHERE ${looseSql('f')} ORDER BY f.id LIMIT $1`,
        [batch],
      );
      await lockPictures(client, due.rows.map((f) => f.picture_key));
      // asked again once their pictures are locked: a report may have come in
      const over = await client.query<{ id: string; picture_key: string }>(
        `SELECT f.id, f.picture_key FROM roj_faces f WHERE f.id = ANY($1::uuid[]) AND ${looseSql('f')} FOR UPDATE`,
        [due.rows.map((f) => f.id)],
      );
      return { gone: over.rows.length, letGo: await dropFaces(client, over.rows) };
    });
    await finishPictures(pool, storage, letGo, log);
    if (gone < batch) break;
  }
}
