/**
 * Reactions on chat messages, in direct chats and groups: reading a page's chips for one reader, and setting or taking off
 * one person's reaction. Who may react is each chat's own rule (ChatService, GroupChatService); this is the storage both
 * share. Reactions are never pushed to phones: they arrive live in an open chat, and wait for the next read otherwise.
 */
import type pg from 'pg';
import { orderReactions, type MessageReaction, type MessageReactionCount } from '@kurda/shared';
import { notBlockedSql } from '../friends/blocked.js';

/** The two reaction tables, literals, so they are safe to put in SQL. */
export type ReactionTable = 'dm_message_reactions' | 'group_message_reactions';

type Db = Pick<pg.Pool, 'query'>;

/** SQL: the message behind `alias` can take a reaction: words, a sticker or a card, not a one-tap thanks, which is a quiet line rather than a bubble. */
export function reactableSql(alias: string): string {
  return `${alias}.kind IN ('text', 'sticker', 'gift', 'game')`;
}

/** Each message's chips as `reader` sees them, leaving out anyone across a block from the reader. */
export async function reactionsFor(db: Db, table: ReactionTable, messageIds: readonly string[], reader: string): Promise<Map<string, MessageReactionCount[]>> {
  const out = new Map<string, MessageReactionCount[]>();
  if (messageIds.length === 0) return out;
  const rows = await db.query<{ message_id: string; emoji: string; count: number; mine: boolean }>(
    `SELECT r.message_id, r.emoji, count(*)::int AS count, bool_or(r.user_id = $2) AS mine
       FROM ${table} r
      WHERE r.message_id = ANY($1::uuid[]) AND ${notBlockedSql('r.user_id', '$2::uuid')}
      GROUP BY r.message_id, r.emoji`,
    [messageIds, reader],
  );
  const byMessage = new Map<string, typeof rows.rows>();
  for (const r of rows.rows) byMessage.set(r.message_id, [...(byMessage.get(r.message_id) ?? []), r]);
  for (const [id, list] of byMessage) out.set(id, orderReactions(list));
  return out;
}

/**
 * Puts `emoji` on the message for `userId`, replacing what they had, or takes theirs off when null. One statement, so
 * two quick taps cannot leave two rows; `was` is what they had before, which the live event carries to other readers.
 */
export async function setReaction(db: Db, table: ReactionTable, messageId: string, userId: string, emoji: MessageReaction | null): Promise<{ was: MessageReaction | null }> {
  const res = emoji
    ? await db.query<{ was: MessageReaction | null }>(
        `WITH old AS (SELECT emoji FROM ${table} WHERE message_id = $1 AND user_id = $2)
         INSERT INTO ${table} (message_id, user_id, emoji) VALUES ($1, $2, $3)
         ON CONFLICT (message_id, user_id) DO UPDATE SET emoji = EXCLUDED.emoji, created_at = now()
         RETURNING (SELECT emoji FROM old) AS was`,
        [messageId, userId, emoji],
      )
    : await db.query<{ was: MessageReaction | null }>(`DELETE FROM ${table} WHERE message_id = $1 AND user_id = $2 RETURNING emoji AS was`, [messageId, userId]);
  return { was: res.rows[0]?.was ?? null };
}

/** One message's chips for `reader`, as the answer to their own change. */
export async function reactionsOf(db: Db, table: ReactionTable, messageId: string, reader: string): Promise<MessageReactionCount[]> {
  return (await reactionsFor(db, table, [messageId], reader)).get(messageId) ?? [];
}
