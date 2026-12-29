/** What a picture's or a recording's check decides about it on boards still open (joint/boards.ts). */
import type { Executor } from '../moderation/tx.js';
import { tellBoardAfter } from './news.js';

/**
 * Files a check has decided (moderation/picture-release.ts, content-removal.ts): on every open board they are on, the
 * phones ask for what changed, and find one others may now see or hear, or one taken down gone.
 */
export async function picturesDecided(db: Executor, keys: readonly string[], as: 'clear' | 'removed'): Promise<void> {
  if (keys.length === 0) return;
  const boards = await db.query<{ id: string }>(
    `SELECT id FROM joint_boards WHERE status = 'open'
        AND id IN (SELECT board_id FROM joint_things WHERE media_key = ANY($1::text[]) UNION SELECT board_id FROM joint_people WHERE voice_key = ANY($1::text[])) ORDER BY id FOR UPDATE`,
    [keys],
  );
  for (const { id } of boards.rows) {
    const { seq } = (await db.query<{ seq: number }>(`UPDATE joint_boards SET seq = seq + 1 WHERE id = $1 RETURNING seq`, [id])).rows[0]!;
    await db.query(`UPDATE joint_things SET seq = $3${as === 'removed' ? ', gone = true, data = NULL, media_key = NULL' : ''} WHERE board_id = $1 AND media_key = ANY($2::text[])`, [id, keys, seq]);
    if (as === 'removed') await db.query(`UPDATE joint_people SET voice_key = NULL WHERE board_id = $1 AND voice_key = ANY($2::text[])`, [id, keys]);
    tellBoardAfter(db, id, { type: 'joint_behind', seq });
  }
}
