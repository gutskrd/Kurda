/**
 * Memories: days someone keeps on their profile under a name. They and their friends open one, nobody else learns that
 * there are any. While a Roj is in a memory it outlives its thirty days (roj/cleanup.ts).
 */
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import {
  ROJ_MEMORIES_MAX,
  ROJ_MEMORY_ITEMS_MAX,
  ROJ_MEMORY_TITLE_MAX,
  cleanNoteText,
  type RojMemory,
  type RojMemoryOpen,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { askOften } from '../db/often.js';
import { limitReached, lockPersonFor } from '../limits/limits.js';
import type { PictureReviewService } from '../moderation/pictures-service.js';
import { inTransaction, type Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import { rojGone, sharesWithSql, shownSql, takenDownSql } from './access.js';
import type { RojGate } from './gate.js';
import { itemColumnsSql, itemJoinsSql, toItems, toPerson, type ItemRow, type PersonRow, type PictureLinks } from './items.js';

/** The lock one person's memories change under, so a day deleted and a memory made of it never pass each other. */
export const MEMORIES_LOCK = 'roj_memories';

function memoryGone(): AppError {
  return new AppError('ROJ_MEMORY_NOT_FOUND', 404, 'no such memory');
}

/** A memory's name as kept; 422 when nothing is left of it or it is too long. */
export function memoryTitle(raw: string): string {
  const title = cleanNoteText(raw).trim();
  if (title === '' || [...title].length > ROJ_MEMORY_TITLE_MAX) {
    throw new AppError('INVALID_ROJ_MEMORY', 422, `a name of 1 to ${ROJ_MEMORY_TITLE_MAX} characters`, { problem: 'title', max: ROJ_MEMORY_TITLE_MAX });
  }
  return title;
}

/** Takes away a person's memories with nothing in them, which the last of their days leaving one makes. */
export async function dropEmptyMemories(db: Executor, userId: string): Promise<void> {
  await db.query(`DELETE FROM roj_memories m WHERE m.user_id = $1 AND NOT EXISTS (SELECT 1 FROM roj_memory_items i WHERE i.memory_id = m.id)`, [userId]);
}

/** SQL: Roj `r` in a memory of `owner` as `viewer` may see it: the owner all but what was taken down, a friend what is shown. */
const itemShownSql = (r: string, owner: string, viewer: string): string =>
  `(CASE WHEN ${owner} = ${viewer} THEN NOT ${takenDownSql(r)} ELSE ${shownSql(r)} END)`;
const memoryOpenSql = (owner: string, viewer: string): string => `(${owner} = ${viewer} OR ${sharesWithSql(owner, viewer)})`;

type CoverRow = { [K in keyof ItemRow]: ItemRow[K] | null } & { memory_id: string; title: string; days: number };

export class RojMemories {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: { gate: RojGate; pictures: Pick<PictureReviewService, 'ownerLinks'> },
  ) {}

  private links(publicUrl: PublicUrl): PictureLinks {
    return { publicUrl, ownerLinks: (keys) => this.deps.pictures.ownerLinks(keys) };
  }

  /** A person's memories, oldest first, for them and their friends; an empty list for anyone else. */
  async list(viewerId: string, ownerId: string, publicUrl: PublicUrl, holding?: string): Promise<RojMemory[]> {
    const memories = await this.read(this.pool, `m.user_id = $2::uuid`, viewerId, ownerId, publicUrl);
    // Only the owner, choosing where to keep a day, is told which memories have it.
    if (!holding || viewerId !== ownerId || memories.length === 0) return memories;
    const having = await this.pool.query<{ memory_id: string }>(`SELECT memory_id FROM roj_memory_items WHERE roj_id = $1 AND memory_id = ANY($2)`, [
      holding,
      memories.map((m) => m.id),
    ]);
    const held = new Set(having.rows.map((r) => r.memory_id));
    return memories.map((m) => ({ ...m, holds: held.has(m.id) }));
  }

  /** The memories `where` picks (`$2`), each with its first shown day as the cover. A friend is not told of one with nothing to show. */
  private async read(db: Executor, where: string, viewerId: string, param: string, publicUrl: PublicUrl): Promise<RojMemory[]> {
    const res = await askOften<CoverRow>(
      db,
      `SELECT m.id AS memory_id, m.title, COALESCE(c.days, 0) AS days, c.*
         FROM roj_memories m
         LEFT JOIN LATERAL (
           SELECT count(*) OVER ()::int AS days, ${itemColumnsSql('$1::uuid')}
             FROM roj_memory_items i JOIN roj_items r ON r.id = i.roj_id
             ${itemJoinsSql('$1::uuid')}
            WHERE i.memory_id = m.id AND ${itemShownSql('r', 'm.user_id', '$1::uuid')}
            ORDER BY i.position, r.id LIMIT 1
         ) c ON true
        WHERE ${where} AND ${memoryOpenSql('m.user_id', '$1::uuid')} AND (m.user_id = $1::uuid OR c.id IS NOT NULL)
        ORDER BY m.created_at, m.id`,
      [viewerId, param],
    );
    const covers = res.rows.filter((r): r is CoverRow & ItemRow => r.id !== null);
    const items = new Map((await toItems(covers, viewerId, this.links(publicUrl))).map((item, i) => [covers[i]!.memory_id, item]));
    return res.rows.map((r) => {
      const cover = items.get(r.memory_id);
      return {
        id: r.memory_id,
        title: r.title,
        cover: cover ? { kind: cover.kind, picture: cover.picture, ground: cover.ground, card: cover.card, layers: cover.layers } : null,
        count: r.days ?? 0,
      };
    });
  }

  /** One opened, its days in the owner's order. */
  async open(viewerId: string, memoryId: string, publicUrl: PublicUrl): Promise<RojMemoryOpen> {
    const [memory] = await this.read(this.pool, `m.id = $2::uuid`, viewerId, memoryId, publicUrl);
    if (!memory) throw memoryGone();
    const owner = await this.pool.query<PersonRow & { id: string }>(
      `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
         FROM roj_memories m JOIN users u ON u.id = m.user_id WHERE m.id = $1`,
      [memoryId],
    );
    const days = await this.pool.query<ItemRow>(
      `SELECT ${itemColumnsSql('$1::uuid')}
         FROM roj_memory_items i JOIN roj_memories m ON m.id = i.memory_id JOIN roj_items r ON r.id = i.roj_id
         ${itemJoinsSql('$1::uuid')}
        WHERE i.memory_id = $2::uuid AND ${memoryOpenSql('m.user_id', '$1::uuid')} AND ${itemShownSql('r', 'm.user_id', '$1::uuid')}
        ORDER BY i.position, r.id`,
      [viewerId, memoryId],
    );
    const who = owner.rows[0];
    if (!who) throw memoryGone();
    return { memory, user: toPerson(who.id, who, publicUrl), items: await toItems(days.rows, viewerId, this.links(publicUrl)) };
  }

  /** Keeps the owner's own days under a name. */
  async create(userId: string, input: { title: string; items: readonly string[] }, publicUrl: PublicUrl): Promise<RojMemory> {
    const title = memoryTitle(input.title);
    const items = [...new Set(input.items)];
    const id = randomUUID();
    await this.deps.gate.words(userId, title, { type: 'roj_memory', ref: id });
    await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, MEMORIES_LOCK, userId);
      const have = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM roj_memories WHERE user_id = $1`, [userId]);
      if (have.rows[0]!.n >= ROJ_MEMORIES_MAX) throw limitReached('roj_memories', `at most ${ROJ_MEMORIES_MAX} memories`);
      await assertOwnDays(client, userId, items);
      await client.query(`INSERT INTO roj_memories (id, user_id, title) VALUES ($1, $2, $3)`, [id, userId, title]);
      await writeDays(client, id, items);
    });
    return (await this.read(this.pool, `m.id = $2::uuid`, userId, id, publicUrl))[0]!;
  }

  /** Renames one or changes its days; null when no day is left, which deletes it. */
  async update(userId: string, id: string, patch: { title?: string; items?: readonly string[] }, publicUrl: PublicUrl): Promise<RojMemory | null> {
    const title = patch.title === undefined ? undefined : memoryTitle(patch.title);
    const items = patch.items && [...new Set(patch.items)];
    if (title !== undefined) {
      const now = await this.pool.query<{ title: string }>(`SELECT title FROM roj_memories WHERE id = $1 AND user_id = $2`, [id, userId]);
      if (!now.rows[0]) throw memoryGone();
      // a name sent back unchanged was read before
      if (now.rows[0].title !== title) await this.deps.gate.words(userId, title, { type: 'roj_memory', ref: id });
    }
    const kept = await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, MEMORIES_LOCK, userId);
      const found = await client.query(`SELECT 1 FROM roj_memories WHERE id = $1 AND user_id = $2 FOR UPDATE`, [id, userId]);
      if (!found.rowCount) throw memoryGone();
      if (items?.length === 0) {
        await client.query(`DELETE FROM roj_memories WHERE id = $1`, [id]);
        return false;
      }
      if (items) {
        await assertOwnDays(client, userId, items);
        // a day moderation took down stays in its place out of sight, so an appeal that brings it back finds it kept
        await client.query(
          `DELETE FROM roj_memory_items i USING roj_items r WHERE i.memory_id = $1 AND r.id = i.roj_id AND NOT ${takenDownSql('r')}`,
          [id],
        );
        await writeDays(client, id, items);
      }
      await client.query(`UPDATE roj_memories SET title = COALESCE($2, title), updated_at = now() WHERE id = $1`, [id, title ?? null]);
      return true;
    });
    return kept ? (await this.read(this.pool, `m.id = $2::uuid`, userId, id, publicUrl))[0]! : null;
  }

  /** Forgets one. Its days stay with their owner until they are thirty days old, then go. */
  async remove(userId: string, id: string): Promise<void> {
    await inTransaction(this.pool, async (client) => {
      await lockPersonFor(client, MEMORIES_LOCK, userId);
      const gone = await client.query(`DELETE FROM roj_memories WHERE id = $1 AND user_id = $2`, [id, userId]);
      if (!gone.rowCount) throw memoryGone();
    });
  }
}

/** Every one is the person's own and still there; locked, so neither they nor the cleanup delete one meanwhile. */
async function assertOwnDays(db: Executor, userId: string, items: readonly string[]): Promise<void> {
  if (items.length === 0 || items.length > ROJ_MEMORY_ITEMS_MAX) {
    throw new AppError('INVALID_ROJ_MEMORY', 422, `1 to ${ROJ_MEMORY_ITEMS_MAX} days in a memory`, { problem: 'items', max: ROJ_MEMORY_ITEMS_MAX });
  }
  const own = await db.query(
    `SELECT r.id FROM roj_items r WHERE r.id = ANY($1::uuid[]) AND r.author_id = $2 AND NOT ${takenDownSql('r')} ORDER BY r.id FOR KEY SHARE OF r`,
    [items, userId],
  );
  if (own.rows.length !== items.length) throw rojGone();
}

async function writeDays(db: Executor, memoryId: string, items: readonly string[]): Promise<void> {
  await db.query(
    `INSERT INTO roj_memory_items (memory_id, roj_id, position)
     SELECT $1, d.id, d.n FROM unnest($2::uuid[]) WITH ORDINALITY AS d(id, n)
     ON CONFLICT (memory_id, roj_id) DO UPDATE SET position = EXCLUDED.position`,
    [memoryId, items],
  );
}
