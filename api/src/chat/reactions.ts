/**
 * Reactions on chat messages, in direct chats and groups, with the faces people keep for friends' days (roj/faces.ts):
 * reading them for one reader, and putting one on. Who may react is each chat's own rule (ChatService, GroupChatService),
 * brought here as a `MessageSpot`. Reactions are never pushed to phones: they arrive live in an open chat, and wait for the
 * next read otherwise.
 */
import type pg from 'pg';
import {
  MESSAGE_FACES_SHOWN,
  MESSAGE_REACTORS_SHOWN,
  orderReactions,
  ROJ_NOW,
  type MessageFace,
  type MessageMark,
  type MessageReactionCount,
  type MessageReactionPut,
  type MessageReactor,
  type NewMessageReaction,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { notBlockedSql } from '../friends/blocked.js';
import { availableSql } from '../moderation/availability.js';
import type { Executor } from '../moderation/tx.js';
import { AppError } from '../plugins/errors.js';
import { faceStateSql } from '../roj/access.js';
import { FACE_SQL, type FaceRow, type FaceSpot, type RojFaces } from '../roj/faces.js';
import { toPerson, type PersonRow } from '../roj/items.js';
import { areFriendsSql, notKnownAdultSql } from '../users/age.js';

/** The two reaction tables, literals, so they are safe to put in SQL. */
export type ReactionTable = 'dm_message_reactions' | 'group_message_reactions';

/** SQL: the message behind `alias` can take a reaction and be answered: words, a sticker or a card, not a one-tap thanks, which is a quiet line rather than a bubble. */
export function reactableSql(alias: string): string {
  return `${alias}.kind IN ('text', 'sticker', 'gift', 'game')`;
}

/** SQL: in a chat both are in, `viewer` is shown the face the person `u` reacts with: a friend's, and otherwise only between two known adults. */
export function faceToSql(u: string, viewer: string): string {
  return `(${u}.id = ${viewer} OR (${u}.deleted_at IS NULL AND ${availableSql(u)}
       AND (${areFriendsSql(`${u}.id`, viewer)}
            OR (NOT ${notKnownAdultSql(u)} AND EXISTS (SELECT 1 FROM users fv WHERE fv.id = ${viewer} AND NOT ${notKnownAdultSql('fv')})))))`;
}

/** SQL: `viewer` is shown face `f` on a message in one of their chats, which is what lets them report it. */
export const chatFaceSeenSql = (f: string, viewer: string): string => `(
         EXISTS (SELECT 1 FROM dm_message_reactions r JOIN dm_messages m ON m.id = r.message_id JOIN users ru ON ru.id = r.user_id
                  WHERE r.face_id = ${f}.id AND m.deleted_at IS NULL AND ${viewer} IN (m.user_lo, m.user_hi) AND ${notBlockedSql('r.user_id', viewer)} AND ${faceToSql('ru', viewer)})
         OR EXISTS (SELECT 1 FROM group_message_reactions r JOIN group_messages m ON m.id = r.message_id JOIN users ru ON ru.id = r.user_id
                     JOIN group_members gm ON gm.group_id = m.group_id AND gm.user_id = ${viewer}
                    WHERE r.face_id = ${f}.id AND m.deleted_at IS NULL AND ${notBlockedSql('r.user_id', viewer)} AND ${faceToSql('ru', viewer)}))`;

/**
 * SQL: the reactions on the messages `$1` as reader `$2` gets them, the newest first: nobody across a block, a face only
 * while it is clear and theirs to see, and one taken on the spot not at all without it, but for the reader's own while it is checked.
 */
const shownSql = (table: ReactionTable): string => `
  SELECT r.message_id, r.user_id, r.emoji, r.created_at, seen.face_id, seen.face_key, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key
    FROM ${table} r JOIN users u ON u.id = r.user_id
    LEFT JOIN LATERAL (
      SELECT CASE WHEN x.open THEN x.id END AS face_id, CASE WHEN x.open THEN x.picture_key END AS face_key, x.state
        FROM (SELECT f.id, f.picture_key, s.state, s.state = 'clear' AND ${faceToSql('u', '$2::uuid')} AS open
                FROM roj_faces f LEFT JOIN media_uploads m ON m.key = f.picture_key CROSS JOIN LATERAL (SELECT ${faceStateSql('f', 'm')} AS state) s
               WHERE f.id = r.face_id) x
    ) seen ON true
   WHERE r.message_id = ANY($1::uuid[]) AND ${notBlockedSql('r.user_id', '$2::uuid')}
     AND (r.emoji <> '${ROJ_NOW}' OR seen.face_id IS NOT NULL OR (r.user_id = $2::uuid AND seen.state = 'held'))
   ORDER BY r.created_at DESC, r.user_id`;

interface ShownRow extends PersonRow {
  message_id: string;
  user_id: string;
  emoji: MessageMark;
  created_at: Date;
  face_id: string | null;
  face_key: string | null;
}

/** What stands under one message for its reader. */
export interface ShownReactions {
  reactions: MessageReactionCount[];
  faces: MessageFace[];
}

export const noReactions = (): ShownReactions => ({ reactions: [], faces: [] });

const faceOf = (r: ShownRow, publicUrl: PublicUrl) => ({ reaction: r.emoji, face: r.face_key === null ? null : publicUrl(r.face_key), faceId: r.face_id });

/** What stands under each of the messages as `reader` sees it; one without a reaction is left out. */
export async function reactionsFor(
  db: Executor,
  table: ReactionTable,
  messageIds: readonly string[],
  reader: string,
  publicUrl: PublicUrl,
): Promise<Map<string, ShownReactions>> {
  if (messageIds.length === 0) return new Map();
  const rows = await db.query<ShownRow>(shownSql(table), [messageIds, reader]);
  const byMessage = new Map<string, ShownRow[]>();
  for (const r of rows.rows) byMessage.set(r.message_id, [...(byMessage.get(r.message_id) ?? []), r]);
  const out = new Map<string, ShownReactions>();
  for (const [id, list] of byMessage) {
    const withFace = list.filter((r) => r.face_key !== null);
    // the reader's own is always among them, so their app can say which face it was
    const shown = [...withFace.filter((r) => r.user_id !== reader).slice(0, MESSAGE_FACES_SHOWN), ...withFace.filter((r) => r.user_id === reader)];
    out.set(id, {
      reactions: orderReactions(list.map((r) => ({ emoji: r.emoji, count: 1, mine: r.user_id === reader }))),
      faces: withFace.filter((r) => shown.includes(r)).map((r) => ({ ...faceOf(r, publicUrl), userId: r.user_id })),
    });
  }
  return out;
}

/** A reaction that has just changed, as the live events tell it. */
export interface ReactionTold {
  emoji: MessageMark | null;
  was: MessageMark | null;
  /** the face with it, once it may be shown to others */
  face: string | null;
  faceId: string | null;
}

/** One message as a place to react, opened by its chat, which has asked everything about the person already. */
export interface MessageSpot extends FaceSpot<MessageMark> {
  table: ReactionTable;
  messageId: string;
  /** what the last `put` replaced */
  was: { emoji: MessageMark | null; faceId: string | null };
  /** tells the chat's open apps; `own` is the same as the person's other devices get it */
  tell(told: ReactionTold, own: ReactionTold): Promise<void>;
}

/** `open` refuses, or keeps the message there until the transaction ends. */
export function messageSpot(
  table: ReactionTable,
  messageId: string,
  how: { open: (db: Executor) => Promise<void>; tell: MessageSpot['tell'] },
): MessageSpot {
  const spot: MessageSpot = {
    table,
    messageId,
    was: { emoji: null, faceId: null },
    tell: how.tell,
    nowFaces: async (db, userId) => {
      const res = await db.query<FaceRow>(
        `${FACE_SQL} JOIN ${table} r ON r.face_id = f.id WHERE r.message_id = $1 AND r.user_id = $2 AND f.reaction = '${ROJ_NOW}'`,
        [messageId, userId],
      );
      return res.rows;
    },
    open: (db) => how.open(db),
    put: async (db, userId, emoji, faceId) => {
      const old = await db.query<{ emoji: MessageMark; face_id: string | null }>(`SELECT emoji, face_id FROM ${table} WHERE message_id = $1 AND user_id = $2`, [messageId, userId]);
      spot.was = { emoji: old.rows[0]?.emoji ?? null, faceId: old.rows[0]?.face_id ?? null };
      if (emoji === null) {
        await db.query(`DELETE FROM ${table} WHERE message_id = $1 AND user_id = $2`, [messageId, userId]);
        return;
      }
      await db.query(
        `INSERT INTO ${table} (message_id, user_id, emoji, face_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji, face_id = EXCLUDED.face_id, created_at = now()`,
        [messageId, userId, emoji, faceId],
      );
    },
  };
  return spot;
}

/** A message that is not in this chat, is taken back, or cannot be reached across a block: all read the same. */
export function messageGone(): AppError {
  return new AppError('MESSAGE_NOT_FOUND', 404, 'message not found');
}

/**
 * Puts the reader's reaction on a message, swaps it, or takes it off, and answers with what stands under it now. `count` is
 * asked once nothing else can refuse one, since it counts toward a day's ceiling. An app hears of it only if it changed.
 */
export async function reactToMessage(
  db: Executor,
  faces: RojFaces,
  userId: string,
  spot: MessageSpot,
  input: NewMessageReaction,
  publicUrl: PublicUrl,
  count: () => Promise<void> = async () => undefined,
): Promise<MessageReactionPut> {
  await faces.check(userId, spot, input);
  if (input.emoji !== null) await count();
  const put = await faces.react(userId, spot, input, publicUrl);
  const shown = (await reactionsFor(db, spot.table, [spot.messageId], userId, publicUrl)).get(spot.messageId) ?? noReactions();
  const mine = shown.faces.find((f) => f.userId === userId);
  const { emoji } = input;
  const was = spot.was.emoji;
  if (was !== emoji || spot.was.faceId !== (mine?.faceId ?? null) || input.pictureKey !== undefined) {
    // one still being checked is told to nobody else, and without a face `now` is no reaction
    const told = { emoji: emoji === ROJ_NOW && !mine ? null : emoji, was, face: mine?.face ?? null, faceId: mine?.faceId ?? null };
    await spot.tell(told, { ...told, emoji, face: put.reactionFace }).catch(() => undefined);
  }
  return { ...put, ...shown };
}

/** Who reacted to a message, as the reader may see it, the newest first. */
export async function reactorsOf(db: Executor, table: ReactionTable, messageId: string, reader: string, publicUrl: PublicUrl): Promise<MessageReactor[]> {
  const rows = await db.query<ShownRow>(`${shownSql(table)} LIMIT ${MESSAGE_REACTORS_SHOWN}`, [[messageId], reader]);
  return rows.rows.map((r) => ({ user: toPerson(r.user_id, r, publicUrl), reacted: faceOf(r, publicUrl) }));
}
