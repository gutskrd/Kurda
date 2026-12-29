import { chatVoiceExpired, isPlayGame, isAnySticker, isOwnSticker, isStickerKind, stickerLabel, type AnySticker, type ChatGameRef, type ChatMessageKind, type ChatVoice } from '@kurda/shared';

/** Message kinds shared by direct messages and group chat, whose tables carry the same kind columns. */

/** The kind columns a message row carries. */
export interface KindColumns {
  kind: ChatMessageKind;
  gift_batch_id: string | null;
  game: string | null;
  game_lobby_id: string | null;
  sticker: string | null;
  voice_ms: number | null;
  voice_bars: string | null;
}

/** A game card's reference from its columns; only games the shared contract knows, since clients draw no other. */
export function gameRef(row: KindColumns): ChatGameRef | null {
  if (row.kind !== 'game' || !row.game_lobby_id || !isPlayGame(row.game)) return null;
  return { game: row.game, lobbyId: row.game_lobby_id };
}

/** A sticker message's sticker, or null once a moderator's words stand in its place (`body`). */
export function stickerRef(row: Pick<KindColumns, 'kind' | 'sticker'> & { body: string | null }): AnySticker | null {
  return row.kind === 'sticker' && row.body === null && isAnySticker(row.sticker) ? row.sticker : null;
}

/** A voice message as it is drawn, or null once a moderator's words stand in its place (`body`). */
export function voiceRef(row: Pick<KindColumns, 'kind' | 'voice_ms' | 'voice_bars'> & { body: string | null; created_at: Date }): ChatVoice | null {
  if (row.kind !== 'voice' || row.body !== null || row.voice_ms === null) return null;
  return { ms: row.voice_ms, bars: row.voice_bars ?? '', ...(chatVoiceExpired(row.created_at) ? { gone: true as const } : {}) };
}

/** A voice message as it is drawn, just sent. */
export const drawnVoice = (voice: { ms: number; bars: string } | null): ChatVoice | null => voice && { ms: voice.ms, bars: voice.bars };

/** SQL: beside `ins`, the message just stored, keeps the file it speaks with; one that no message took is swept a day later. */
export const KEEP_VOICE_SQL = `kept AS (UPDATE media_uploads f SET confirmed_at = now() FROM ins WHERE f.key = ins.voice_key)`;

/** What a moderator reads for a message without words of its own, in the console's English: which sticker, or how long a voice message runs. */
export function wordless(message: { sticker?: string | null; voice_ms?: number | null }): string | null {
  if (message.voice_ms) {
    const seconds = Math.max(1, Math.round(message.voice_ms / 1000));
    return `Voice message, ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
  return stickerWords(message.sticker ?? null);
}

/** What a moderator reads for a sticker someone sent: which one, in the console's English; the picture of one they made stands beside it. */
export function stickerWords(sticker: string | null): string | null {
  return sticker === null ? null : isOwnSticker(sticker) ? 'A sticker they made' : `Sticker: ${isStickerKind(sticker) ? stickerLabel(sticker) : sticker}`;
}

/**
 * Conversation-list previews for a voice message, a sticker, a gift or a game card. The apps write their own localized line from the kind;
 * these are for older phone builds, which print the preview as it is and cannot show a null.
 */
export const PREVIEW_FALLBACK: Readonly<Record<Exclude<ChatMessageKind, 'text' | 'thanks'>, string>> = {
  voice: 'Voice message',
  sticker: 'Sticker',
  gift: '🎁 Gift',
  game: '🎮 Game invite',
};

/** The last-message line for a conversation list: the text (a thanks keeps its stand-in text), or the stand-in for its kind. */
export function previewText(kind: ChatMessageKind, body: string | null): string {
  return kind === 'text' || kind === 'thanks' ? body ?? '' : ((kind === 'sticker' || kind === 'voice') && body) || PREVIEW_FALLBACK[kind];
}
