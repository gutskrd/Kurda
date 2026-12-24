/**
 * A chat message that answers a Roj: who may write one, and the small card a message carries of it. A reader's card is
 * read with their page and by their own right to open it, so once the day is over, or the two are no longer friends, it
 * says no more than that there was one.
 */
import type pg from 'pg';
import type { ChatRoj, RojCard, RojGround, RojKind } from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { pictureStateSql } from '../media/postMedia.js';
import { inMemorySql, liveSql, openToSql, shownSql, takenDownSql } from './access.js';

type Executor = Pick<pg.Pool, 'query'>;

/**
 * `authorId` shared Roj `rojId`, takes answers on it, and `senderId` may open it. With `blocked`, a block between them is left out of the
 * question, so a message that is dropped for it is refused exactly where one that is sent would be.
 */
export async function canAnswerRoj(db: Executor, input: { rojId: string; authorId: string; senderId: string; blocked?: boolean }): Promise<boolean> {
  const open = input.blocked ? `${shownSql('r')} AND (${liveSql('r')} OR ${inMemorySql('r')}) AND $3::uuid IS NOT NULL` : openToSql('r', '$3::uuid');
  const found = await db.query(`SELECT 1 FROM roj_items r WHERE r.id = $1::uuid AND r.author_id = $2::uuid AND r.answers <> 'nobody' AND ${open}`, [input.rojId, input.authorId, input.senderId]);
  return (found.rowCount ?? 0) > 0;
}

/** What is left of one that is over or gone. */
export const closedRoj = (id: string): ChatRoj => ({ id, kind: null, picture: null, ground: null, card: null, open: false, memoryId: null });

/** The card of each Roj the messages of a page answer, as `readerId` may see it, from one read. */
export async function rojRefs(db: Executor, readerId: string, rojIds: readonly string[], publicUrl: PublicUrl): Promise<Map<string, ChatRoj>> {
  if (rojIds.length === 0) return new Map();
  const ids = [...new Set(rojIds)];
  const open = await db.query<{ id: string; kind: RojKind; ground: RojGround | null; card: RojCard | null; picture_key: string | null; memory_id: string | null }>(
    `SELECT r.id, r.kind, r.ground, r.card, CASE WHEN ${pictureStateSql('m')} = 'clear' THEN r.picture_key END AS picture_key,
            CASE WHEN NOT ${liveSql('r')} THEN (SELECT mi.memory_id FROM roj_memory_items mi WHERE mi.roj_id = r.id ORDER BY mi.memory_id LIMIT 1) END AS memory_id
       FROM roj_items r LEFT JOIN media_uploads m ON m.key = r.picture_key
      WHERE r.id = ANY($1::uuid[])
        AND ((r.author_id = $2::uuid AND NOT ${takenDownSql('r')} AND (${liveSql('r')} OR ${inMemorySql('r')})) OR ${openToSql('r', '$2::uuid')})`,
    [ids, readerId],
  );
  const refs = new Map(ids.map((id) => [id, closedRoj(id)]));
  for (const r of open.rows) {
    refs.set(r.id, { id: r.id, kind: r.kind, picture: r.picture_key ? publicUrl(r.picture_key) : null, ground: r.ground, card: r.card, open: true, memoryId: r.memory_id });
  }
  return refs;
}
