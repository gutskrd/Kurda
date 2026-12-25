import { isPlayGame, isStickerKind, STICKER_LABELS, type ChatGameRef, type ChatMessageKind, type StickerKind } from '@kurda/shared';

/** Message kinds shared by direct messages and group chat, whose tables carry the same kind columns. */

/** The kind columns a message row carries. */
export interface KindColumns {
  kind: ChatMessageKind;
  gift_batch_id: string | null;
  game: string | null;
  game_lobby_id: string | null;
  sticker: string | null;
}

/** A game card's reference from its columns; only games the shared contract knows, since clients draw no other. */
export function gameRef(row: KindColumns): ChatGameRef | null {
  if (row.kind !== 'game' || !row.game_lobby_id || !isPlayGame(row.game)) return null;
  return { game: row.game, lobbyId: row.game_lobby_id };
}

/** A sticker message's sticker, or null once a moderator's words stand in its place (`body`). */
export function stickerRef(row: Pick<KindColumns, 'kind' | 'sticker'> & { body: string | null }): StickerKind | null {
  return row.kind === 'sticker' && row.body === null && isStickerKind(row.sticker) ? row.sticker : null;
}

/** What a moderator reads for a sticker someone sent: which one, in the console's English. */
export function stickerWords(sticker: string | null): string | null {
  return sticker === null ? null : `Sticker: ${isStickerKind(sticker) ? STICKER_LABELS[sticker] : sticker}`;
}

/**
 * Conversation-list previews for a sticker, a gift or a game card. The apps write their own localized line from the kind;
 * these are for older phone builds, which print the preview as it is and cannot show a null.
 */
export const PREVIEW_FALLBACK: Readonly<Record<Exclude<ChatMessageKind, 'text' | 'thanks'>, string>> = {
  sticker: 'Sticker',
  gift: '🎁 Gift',
  game: '🎮 Game invite',
};

/** The last-message line for a conversation list: the text (a thanks keeps its stand-in text), or the stand-in for its kind. */
export function previewText(kind: ChatMessageKind, body: string | null): string {
  return kind === 'text' || kind === 'thanks' ? body ?? '' : (kind === 'sticker' && body) || PREVIEW_FALLBACK[kind];
}
