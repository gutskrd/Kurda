/**
 * Roj in a data export and an erasure. Accounts are anonymised rather than deleted, so erasing removes these rows by
 * hand; their pictures go with every other file of the account (gdpr/service.ts).
 */
import type pg from 'pg';
import type { RojCard, RojLayers } from '@kurda/shared';
import { namedToSql, reactedJoinSql } from './access.js';

type Executor = Pick<pg.PoolClient, 'query'>;

/**
 * Everything a person shared, their memories, the faces they react with, and what they opened of others'. A face a friend
 * took on the spot for a day of theirs goes with the next cleanup (cleanup.ts).
 */
export async function eraseRoj(db: Executor, userId: string): Promise<void> {
  await db.query(`DELETE FROM roj_memories WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM roj_items WHERE author_id = $1`, [userId]);
  await db.query(`DELETE FROM roj_seen WHERE viewer_id = $1`, [userId]);
  await db.query(`DELETE FROM roj_shares WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM roj_faces WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM roj_day_counts WHERE user_id = $1`, [userId]);
}

/**
 * What is stored about a person's Roj: their own with who opened them, their memories, the faces they react with, and whose
 * they opened, how far they watched, how they reacted and which they passed on. A friend's face on one of theirs is the friend's, so it is not in here.
 */
export async function exportRoj(db: Executor, userId: string, publicUrl: (key: string) => string | null): Promise<Record<string, unknown>> {
  const shared = await db.query<{
    id: string; kind: string; picture_key: string | null; face_key: string | null; video_key: string | null; ground: string | null; card: RojCard | null; layers: RojLayers; status: string; audience: string; answers: string;
    created_at: Date; expires_at: Date; opened_by: Array<{ username: string; at: string; reaction: string | null }>;
  }>(
    `SELECT r.id, r.kind, r.picture_key, r.face_key, r.video_key, r.ground, r.card, r.layers, r.status, r.audience, r.answers, r.created_at, r.expires_at,
            COALESCE((SELECT json_agg(json_build_object('username', u.username, 'at', s.seen_at, 'reaction', shown.reaction) ORDER BY s.seen_at)
                        FROM roj_seen s JOIN users u ON u.id = s.viewer_id ${reactedJoinSql('s', 'shown')}
                       WHERE s.roj_id = r.id AND ${namedToSql('u', '$1::uuid')}), '[]'::json) AS opened_by
       FROM roj_items r WHERE r.author_id = $1::uuid ORDER BY r.created_at`,
    [userId],
  );
  const memories = await db.query(
    `SELECT m.title, m.created_at, (SELECT array_agg(i.roj_id ORDER BY i.position) FROM roj_memory_items i WHERE i.memory_id = m.id) AS days
       FROM roj_memories m WHERE m.user_id = $1 ORDER BY m.created_at`,
    [userId],
  );
  const faces = await db.query<{ reaction: string; picture_key: string; status: string; created_at: Date; updated_at: Date }>(
    `SELECT reaction, picture_key, status, created_at, updated_at FROM roj_faces WHERE user_id = $1 ORDER BY created_at`,
    [userId],
  );
  const opened = await db.query(
    `SELECT u.username AS of_person, s.seen_at, s.reaction, s.reacted_at, s.watched_ms, s.ended
       FROM roj_seen s JOIN roj_items r ON r.id = s.roj_id JOIN users u ON u.id = r.author_id
      WHERE s.viewer_id = $1 ORDER BY s.seen_at`,
    [userId],
  );
  const passedOn = await db.query(
    `SELECT u.username AS of_person, h.shared_at FROM roj_shares h JOIN roj_items r ON r.id = h.roj_id JOIN users u ON u.id = r.author_id
      WHERE h.user_id = $1 ORDER BY h.shared_at`,
    [userId],
  );
  const url = (key: string | null) => (key ? publicUrl(key) : null);
  return {
    shared: shared.rows.map((r) => ({
      id: r.id, kind: r.kind, pictureUrl: url(r.picture_key), faceUrl: url(r.face_key), videoUrl: url(r.video_key), ground: r.ground, card: r.card, layers: r.layers, status: r.status,
      sharedWith: r.audience, reactionsFrom: r.answers, createdAt: r.created_at, expiresAt: r.expires_at, openedBy: r.opened_by,
    })),
    memories: memories.rows,
    faces: faces.rows.map((f) => ({ reaction: f.reaction, pictureUrl: url(f.picture_key), status: f.status, createdAt: f.created_at, updatedAt: f.updated_at })),
    opened: opened.rows,
    passedOn: passedOn.rows,
  };
}
