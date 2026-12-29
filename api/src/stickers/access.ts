/** Who may use a sticker somebody made (own.ts), and where one is found when what it stands on is reported. */
import { z } from 'zod';
import { isAnySticker, isOwnSticker, ownStickerId, type AnySticker, type LetterDecor, type OwnSticker, type ReportTargetType } from '@kurda/shared';
import { pictureStateSql } from '../media/postMedia.js';
import type { Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import type { PictureState } from '../roj/items.js';
import { notKnownAdultSql } from '../users/age.js';

/** SQL: where own sticker `o` stands, from its upload `m` (LEFT JOINed): 'clear', 'held' or 'removed'. */
const stateSql = (o: string, m: string): string => `CASE WHEN ${o}.status = 'removed' OR ${m}.key IS NULL THEN 'removed' ELSE ${pictureStateSql(m)} END`;
export const OWN_SQL = `SELECT o.id, o.picture_key, ${stateSql('o', 'm')} AS state FROM own_stickers o LEFT JOIN media_uploads m ON m.key = o.picture_key`;

export interface OwnRow {
  id: string;
  picture_key: string;
  state: PictureState;
}

/** A sticker as a request names it: one of the app's, or one somebody made. */
export const anySticker = z.custom<AnySticker>(isAnySticker, 'no such sticker');

/** The ids of the stickers somebody made among `kinds`, once each. */
export const ownIdsIn = (kinds: Iterable<string | null | undefined>): string[] => [
  ...new Set([...kinds].filter((kind): kind is OwnSticker => isOwnSticker(kind)).map(ownStickerId)),
];

/** Every sticker on a post's pages. */
export const stickersOn = (decor: Pick<LetterDecor, 'stickers' | 'pages'> | null | undefined): string[] =>
  decor ? [decor, ...(decor.pages ?? [])].flatMap((page) => (page.stickers ?? []).map((s) => s.kind)) : [];

/**
 * Refuses what `userId` is about to share when it holds a sticker they did not make, or one that is gone or still being
 * checked. `standing` are the stickers already there before an edit, which may stay whatever became of them.
 */
export async function assertOwnStickers(db: Executor, userId: string, kinds: Iterable<string | null | undefined>, standing: Iterable<string> = []): Promise<void> {
  const there = new Set(ownIdsIn(standing));
  const ids = ownIdsIn(kinds).filter((id) => !there.has(id));
  if (ids.length === 0) return;
  const usable = await db.query(`${OWN_SQL} WHERE o.id = ANY($1::uuid[]) AND o.user_id = $2 AND ${stateSql('o', 'm')} = 'clear'`, [ids, userId]);
  if (usable.rowCount !== ids.length) throw new AppError('NO_STICKER', 404, 'one of the stickers is gone or still being checked');
}

/**
 * SQL: everybody in a chat is known to be an adult, so stickers people made can be sent in it: such a sticker is a picture of
 * theirs, as one put behind a chat is. `peopleSql` selects the ids of everybody in it.
 */
export const adultsAloneSql = (peopleSql: string): string => `NOT EXISTS (SELECT 1 FROM users au WHERE au.id IN (${peopleSql}) AND ${notKnownAdultSql('au')})`;

/** Refuses a sticker of the sender's own where not everybody is known to be an adult. */
export async function assertAdultsForOwn(db: Executor, sticker: string | null | undefined, peopleSql: string, params: unknown[]): Promise<void> {
  if (!isOwnSticker(sticker)) return;
  const alone = await db.query<{ ok: boolean }>(`SELECT ${adultsAloneSql(peopleSql)} AS ok`, params);
  if (!alone.rows[0]?.ok) throw new AppError('OWN_STICKER_ADULTS', 403, 'stickers of one’s own go into chats between adults');
}

/** SQL: the stickers on what a report can be about, by its id. */
const STUCK_ON: Readonly<Partial<Record<ReportTargetType, string>>> = {
  library_post: `SELECT jsonb_path_query(decor, '$.**.stickers[*].kind') #>> '{}' AS kind FROM library_posts WHERE id = $1::uuid`,
  roj: `SELECT jsonb_path_query(layers, '$.stickers[*].kind') #>> '{}' AS kind FROM roj_items WHERE id = $1::uuid`,
  library_comment: `SELECT sticker AS kind FROM library_comments WHERE id = $1::uuid`,
  image_comment: `SELECT sticker AS kind FROM image_comments WHERE id = $1::uuid`,
  dm_message: `SELECT sticker AS kind FROM dm_messages WHERE id = $1::uuid`,
  group_message: `SELECT sticker AS kind FROM group_messages WHERE id = $1::uuid`,
};

/** The uploads behind the stickers people made that are on something reported, for what a moderator is shown and takes down. */
export async function ownStickerKeysOn(db: Executor, type: ReportTargetType, targetId: string): Promise<string[]> {
  const sql = STUCK_ON[type];
  if (!sql) return [];
  const ids = ownIdsIn((await db.query<{ kind: string | null }>(sql, [targetId])).rows.map((r) => r.kind));
  if (ids.length === 0) return [];
  const rows = await db.query<{ picture_key: string }>(`SELECT picture_key FROM own_stickers WHERE id = ANY($1::uuid[]) ORDER BY created_at, id`, [ids]);
  return rows.rows.map((r) => r.picture_key);
}
