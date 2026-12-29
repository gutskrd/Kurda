/**
 * The message a chat message answers, read with it as a small quote (shared chat-cards.ts `ChatQuote`), in direct chats and
 * groups alike. Whether its reader may see it is the join's to say: where nothing is joined, only that there was one is left.
 */
import { closedQuote, QUOTE_MAX, type ChatMessageKind, type ChatQuote } from '@kurda/shared';
import { stickerRef } from './kinds.js';

/** The answer's own column and those of `quoteJoinSql`. */
export interface QuoteColumns {
  reply_to_id: string | null;
  quote_id: string | null;
  quote_sender: string;
  quote_username: string;
  quote_name: string | null;
  quote_kind: ChatMessageKind;
  quote_body: string | null;
  quote_sticker: string | null;
  quote_voice_ms: number | null;
}

/** SQL: the columns of the quoted message `q` and its writer `qu`. */
export const QUOTE_COLUMNS = `q.id AS quote_id, q.sender_id AS quote_sender, qu.username AS quote_username, qu.display_name AS quote_name, q.kind AS quote_kind,
              left(q.body, ${QUOTE_MAX}) AS quote_body, q.sticker AS quote_sticker, q.voice_ms AS quote_voice_ms`;

/** SQL: joins the message that row `m` answers, unless it was taken back or `seen`, SQL about `q`, keeps it from the reader. */
export const quoteJoinSql = (table: 'dm_messages' | 'group_messages', m: string, seen = 'true'): string =>
  `LEFT JOIN ${table} q ON q.id = ${m}.reply_to_id AND q.deleted_at IS NULL AND ${seen} LEFT JOIN users qu ON qu.id = q.sender_id`;

export function toQuote(r: QuoteColumns): ChatQuote | null {
  if (r.reply_to_id === null) return null;
  if (r.quote_id === null) return closedQuote(r.reply_to_id);
  return {
    id: r.quote_id,
    open: true,
    senderId: r.quote_sender,
    username: r.quote_username,
    displayName: r.quote_name,
    kind: r.quote_kind,
    body: r.quote_body,
    sticker: stickerRef({ kind: r.quote_kind, body: r.quote_body, sticker: r.quote_sticker }),
    ...(r.quote_kind === 'voice' && r.quote_body === null && r.quote_voice_ms !== null ? { voiceMs: r.quote_voice_ms } : {}),
  };
}
