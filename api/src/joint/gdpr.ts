/**
 * Posts made together in a data export and an erasure (joint/service.ts): the boards somebody is on and what they laid,
 * the posts they are in, and their part taken out of all of it when their account closes.
 */
import type { Executor } from '../moderation/tx.js';
import { dropBoards, lockBoard, takeOut } from './boards.js';

/**
 * Takes a closing account out of everything it made with others, inside the caller's transaction, and answers with the
 * others' pictures and recordings on what it had started, which goes with it: its open boards here, its posts with the account's own.
 */
export async function eraseJoint(db: Executor, userId: string): Promise<string[]> {
  const boards = await db.query<{ id: string; starter_id: string; status: string }>(
    `SELECT b.id, b.starter_id, b.status FROM joint_boards b JOIN joint_people p ON p.board_id = b.id WHERE p.user_id = $1 ORDER BY b.id`,
    [userId],
  );
  const started = boards.rows.filter((b) => b.starter_id === userId);
  const theirs = await db.query<{ key: string }>(
    `SELECT media_key AS key FROM joint_things WHERE board_id = ANY($1::uuid[]) AND media_key IS NOT NULL
     UNION SELECT voice_key FROM joint_people WHERE board_id = ANY($1::uuid[]) AND voice_key IS NOT NULL`,
    [started.map((b) => b.id)],
  );
  await dropBoards(db, started.filter((b) => b.status === 'open').map((b) => b.id));
  for (const { id } of boards.rows.filter((b) => b.starter_id !== userId)) {
    const board = await lockBoard(db, id);
    if (board) await takeOut(db, board, userId);
  }
  return theirs.rows.map((t) => t.key);
}

/** What somebody made with others, for their data export: only their own things, and who else is in it by name. */
export async function exportJoint(db: Executor, userId: string): Promise<unknown[]> {
  const boards = await db.query(
    `SELECT b.id, b.status, b.post_id, b.starter_id = $1 AS started_it, p.asked_at, p.joined_at, p.ready_at, p.voice_key AS voice,
            (SELECT array_agg(u.username ORDER BY o.asked_at) FROM joint_people o JOIN users u ON u.id = o.user_id WHERE o.board_id = b.id AND o.user_id <> $1) AS with_people,
            (SELECT json_agg(json_build_object('kind', t.kind, 'page', t.page_id, 'what', t.data, 'picture', t.media_key) ORDER BY t.n)
               FROM joint_things t WHERE t.board_id = b.id AND t.user_id = $1 AND NOT t.gone) AS laid
       FROM joint_people p JOIN joint_boards b ON b.id = p.board_id WHERE p.user_id = $1 ORDER BY b.created_at`,
    [userId],
  );
  return boards.rows;
}
