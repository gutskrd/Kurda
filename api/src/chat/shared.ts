/**
 * The posts and days passed on in chats, as cards. A message carries only a link (shared post-links.ts), so what it shows is
 * read by each reader's own right: a post or a day somebody may not open is `gone` or closed for them, whoever sent it.
 */
import type pg from 'pg';
import type { RojPerson, SharedCards } from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { quotesFor } from '../library/answers.js';
import { toPerson, type PersonRow } from '../roj/items.js';
import { rojRefs } from '../roj/replies.js';

async function authorsOf(db: pg.Pool, dayIds: readonly string[], publicUrl: PublicUrl): Promise<Map<string, RojPerson>> {
  if (dayIds.length === 0) return new Map();
  const res = await db.query<PersonRow & { roj_id: string; author_id: string }>(
    `SELECT r.id AS roj_id, r.author_id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
       FROM roj_items r JOIN users u ON u.id = r.author_id WHERE r.id = ANY($1::uuid[])`,
    [dayIds],
  );
  return new Map(res.rows.map((r) => [r.roj_id, toPerson(r.author_id, r, publicUrl)]));
}

export async function sharedCards(db: pg.Pool, readerId: string, of: { posts: readonly string[]; days: readonly string[] }, publicUrl: PublicUrl): Promise<SharedCards> {
  const [posts, days] = await Promise.all([quotesFor(db, of.posts, readerId, publicUrl), rojRefs(db, readerId, of.days, publicUrl)]);
  const authors = await authorsOf(db, [...days.values()].filter((d) => d.open).map((d) => d.id), publicUrl);
  return {
    posts: of.posts.map((id) => posts.get(id) ?? { gone: true, id }),
    days: [...days.values()].map((day) => ({ ...day, by: authors.get(day.id) ?? null })),
  };
}
