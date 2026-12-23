/**
 * Roj in a data export and an erasure. Accounts are anonymised rather than deleted, so erasing removes these rows by
 * hand; their pictures go with every other file of the account (gdpr/service.ts).
 */
import type pg from 'pg';
import type { RojLayers } from '@kurda/shared';
import { namedToSql } from './access.js';

type Executor = Pick<pg.PoolClient, 'query'>;

/** Everything a person shared, their memories, and what they opened of others'. */
export async function eraseRoj(db: Executor, userId: string): Promise<void> {
  await db.query(`DELETE FROM roj_memories WHERE user_id = $1`, [userId]);
  await db.query(`DELETE FROM roj_items WHERE author_id = $1`, [userId]);
  await db.query(`DELETE FROM roj_seen WHERE viewer_id = $1`, [userId]);
  await db.query(`DELETE FROM roj_day_counts WHERE user_id = $1`, [userId]);
}

/** What is stored about a person's Roj: their own with who opened them, their memories, and whose they opened. */
export async function exportRoj(db: Executor, userId: string, publicUrl: (key: string) => string | null): Promise<Record<string, unknown>> {
  const shared = await db.query<{
    id: string; kind: string; picture_key: string | null; face_key: string | null; ground: string | null; layers: RojLayers; status: string;
    created_at: Date; expires_at: Date; opened_by: Array<{ username: string; at: string; reaction: string | null }>;
  }>(
    `SELECT r.id, r.kind, r.picture_key, r.face_key, r.ground, r.layers, r.status, r.created_at, r.expires_at,
            COALESCE((SELECT json_agg(json_build_object('username', u.username, 'at', s.seen_at, 'reaction', s.reaction) ORDER BY s.seen_at)
                        FROM roj_seen s JOIN users u ON u.id = s.viewer_id
                       WHERE s.roj_id = r.id AND ${namedToSql('u', '$1::uuid')}), '[]'::json) AS opened_by
       FROM roj_items r WHERE r.author_id = $1::uuid ORDER BY r.created_at`,
    [userId],
  );
  const memories = await db.query(
    `SELECT m.title, m.created_at, (SELECT array_agg(i.roj_id ORDER BY i.position) FROM roj_memory_items i WHERE i.memory_id = m.id) AS days
       FROM roj_memories m WHERE m.user_id = $1 ORDER BY m.created_at`,
    [userId],
  );
  const opened = await db.query(
    `SELECT u.username AS of_person, s.seen_at, s.reaction
       FROM roj_seen s JOIN roj_items r ON r.id = s.roj_id JOIN users u ON u.id = r.author_id
      WHERE s.viewer_id = $1 ORDER BY s.seen_at`,
    [userId],
  );
  const url = (key: string | null) => (key ? publicUrl(key) : null);
  return {
    shared: shared.rows.map((r) => ({
      id: r.id, kind: r.kind, pictureUrl: url(r.picture_key), faceUrl: url(r.face_key), ground: r.ground, layers: r.layers, status: r.status,
      createdAt: r.created_at, expiresAt: r.expires_at, openedBy: r.opened_by,
    })),
    memories: memories.rows,
    opened: opened.rows,
  };
}
