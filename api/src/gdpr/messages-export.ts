import type pg from 'pg';
import { chatVoiceExpired, type MessageMark } from '@kurda/shared';
import { notBlockedSql } from '../friends/blocked.js';
import { CLEARED_BEFORE } from '../groups/chat-service.js';

/**
 * Chat messages for someone's data export: their direct messages both ways, everything they wrote in groups (ones
 * they left included), and what others wrote in the groups they are in, as far as their chat shows it. Each message
 * names its sender by handle and display name. Their reactions to messages are listed apart. The newest EXPORT_MESSAGES_MAX of each kind are kept, and `complete`
 * says whether that was all of them. The voice messages they recorded come as links that work as long as the export is kept,
 * or as the recording is (chat/voices.ts).
 */

export const EXPORT_MESSAGES_MAX = 20_000;

type Executor = Pick<pg.Pool, 'query'>;

export interface ExportedMessages<T> {
  complete: boolean;
  messages: T[];
}

export interface ExportedDirectMessage {
  at: Date;
  /** the other person in the conversation */
  withHandle: string;
  withName: string | null;
  fromHandle: string;
  fromName: string | null;
  sent: boolean;
  kind: string;
  body: string | null;
  sticker: string | null;
  /** how long a voice message runs, in seconds, and for one they recorded and have not taken back, a link to it */
  voiceSeconds: number | null;
  voice: string | null;
  game: string | null;
  /** it answered a Roj (roj/replies.ts) */
  answeredRoj: boolean;
  /** it answered a message of this chat */
  answeredMessage: boolean;
  readAt: Date | null;
  /** when they unsent one of their own */
  unsentAt: Date | null;
  removedByModeration: boolean;
}

export interface ExportedGroupMessage {
  at: Date;
  group: string;
  fromHandle: string;
  fromName: string | null;
  sent: boolean;
  kind: string;
  body: string | null;
  sticker: string | null;
  /** how long a voice message runs, in seconds, and for one they recorded and have not taken back, a link to it */
  voiceSeconds: number | null;
  voice: string | null;
  game: string | null;
  /** it answered a message of this group */
  answeredMessage: boolean;
  /** when they deleted one of their own */
  deletedAt: Date | null;
  removedByModeration: boolean;
}

/** A reaction they gave to a message; the face behind it is among their faces. */
export interface ExportedMessageReaction {
  message: string;
  /** the other person's handle, or null in a group */
  withHandle: string | null;
  group: string | null;
  reaction: MessageMark;
  at: Date;
}

/** The newest `max` rows, and whether there were no more. */
function bounded<T>(rows: T[], max: number): ExportedMessages<T> {
  return { complete: rows.length <= max, messages: rows.slice(0, max) };
}

export async function exportMessages(
  db: Executor,
  userId: string,
  max: number = EXPORT_MESSAGES_MAX,
  /** makes a link to one of their own recordings */
  voiceUrl: (key: string) => Promise<string | null> = async () => null,
): Promise<{ direct: ExportedMessages<ExportedDirectMessage>; groups: ExportedMessages<ExportedGroupMessage>; reactions: ExportedMessages<ExportedMessageReaction> }> {
  // One branch per side of the pair, so each reads its own index. What the other person unsent is gone from the chat,
  // so it is gone from here too; the member's own unsent messages are still theirs, marked when.
  const direct = await db.query<ExportedDirectMessage>(
    `SELECT m.created_at AS "at", o.username AS "withHandle", o.display_name AS "withName",
            s.username AS "fromHandle", s.display_name AS "fromName", m.sender_id = $1 AS "sent",
            m.kind, m.body, m.sticker, round(m.voice_ms / 1000.0)::int AS "voiceSeconds", CASE WHEN m.sender_id = $1 AND m.deleted_at IS NULL AND m.moderated_at IS NULL THEN m.voice_key END AS "voice", m.game, m.roj_id IS NOT NULL AS "answeredRoj", m.reply_to_id IS NOT NULL AS "answeredMessage", m.read_at AS "readAt", m.deleted_at AS "unsentAt", m.moderated_at IS NOT NULL AS "removedByModeration"
       FROM (SELECT * FROM dm_messages WHERE user_lo = $1 UNION ALL SELECT * FROM dm_messages WHERE user_hi = $1) m
       JOIN users s ON s.id = m.sender_id
       JOIN users o ON o.id = CASE WHEN m.user_lo = $1 THEN m.user_hi ELSE m.user_lo END
      WHERE m.sender_id = $1 OR m.deleted_at IS NULL
      ORDER BY m.created_at DESC LIMIT $2`,
    [userId, max + 1],
  );
  // Others' messages only as the member's chat shows them: not deleted, after the clears, and none across a block.
  const groups = await db.query<ExportedGroupMessage>(
    `SELECT * FROM (
       SELECT m.created_at AS "at", g.name AS "group", s.username AS "fromHandle", s.display_name AS "fromName", true AS "sent",
              m.kind, m.body, m.sticker, round(m.voice_ms / 1000.0)::int AS "voiceSeconds", CASE WHEN m.deleted_at IS NULL AND m.moderated_at IS NULL THEN m.voice_key END AS "voice", m.game, m.reply_to_id IS NOT NULL AS "answeredMessage", m.deleted_at AS "deletedAt", m.moderated_at IS NOT NULL AS "removedByModeration"
         FROM group_messages m JOIN groups g ON g.id = m.group_id JOIN users s ON s.id = m.sender_id
        WHERE m.sender_id = $1
       UNION ALL
       SELECT m.created_at, g.name, s.username, s.display_name, false,
              m.kind, m.body, m.sticker, round(m.voice_ms / 1000.0)::int AS "voiceSeconds", NULL AS "voice", m.game, m.reply_to_id IS NOT NULL, NULL, m.moderated_at IS NOT NULL
         FROM group_members me JOIN groups g ON g.id = me.group_id
         JOIN group_messages m ON m.group_id = me.group_id JOIN users s ON s.id = m.sender_id
        WHERE me.user_id = $1 AND m.sender_id <> $1 AND m.deleted_at IS NULL AND m.created_at > ${CLEARED_BEFORE}
          AND ${notBlockedSql('m.sender_id', '$1::uuid')}
     ) both_ways
     ORDER BY "at" DESC LIMIT $2`,
    [userId, max + 1],
  );
  const reactions = await db.query<ExportedMessageReaction>(
    `SELECT * FROM (
       SELECT r.message_id AS "message", o.username AS "withHandle", NULL::text AS "group", r.emoji AS "reaction", r.created_at AS "at"
         FROM dm_message_reactions r JOIN dm_messages m ON m.id = r.message_id
         JOIN users o ON o.id = CASE WHEN m.user_lo = $1 THEN m.user_hi ELSE m.user_lo END WHERE r.user_id = $1
       UNION ALL
       SELECT r.message_id, NULL, g.name, r.emoji, r.created_at
         FROM group_message_reactions r JOIN group_messages m ON m.id = r.message_id JOIN groups g ON g.id = m.group_id WHERE r.user_id = $1
     ) given
     ORDER BY "at" DESC LIMIT $2`,
    [userId, max + 1],
  );
  const linked = async <T extends { voice: string | null; at: Date }>(rows: T[]): Promise<T[]> =>
    Promise.all(rows.map(async (r) => ({ ...r, voice: r.voice && !chatVoiceExpired(r.at) ? await voiceUrl(r.voice) : null })));
  return { direct: bounded(await linked(direct.rows), max), groups: bounded(await linked(groups.rows), max), reactions: bounded(reactions.rows, max) };
}
