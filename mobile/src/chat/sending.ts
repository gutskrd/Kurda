import type { AnySticker, ChatQuote } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import { sendVoice, type VoiceTake } from './voice/send';

/** What one message says: words, or a sticker or a voice instead of them, and the message it answers. */
export type Said = ({ body: string; sticker?: null; voice?: null } | { body: null; sticker: AnySticker; voice?: null } | { body: null; sticker?: null; voice: VoiceTake }) & {
  replyTo?: ChatQuote | null;
};

/** What a send tells the server. */
export type Saying = ({ body: string } | { sticker: AnySticker } | { voice: string }) & { replyTo?: string };

/** Sends `said` with `tell`; a recording goes into storage first, and the message names it there. */
export function deliver<T>(client: ApiClient, { body, sticker, voice, replyTo }: Said, tell: (saying: Saying) => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
  const answers = replyTo ? { replyTo: replyTo.id } : null;
  if (voice) return sendVoice(client, voice, (id) => tell({ voice: id, ...answers }));
  return tell({ ...(sticker ? { sticker } : { body: body! }), ...answers });
}

/** What tells one message from another before the server has named it; a voice by its bars. */
export type Told = { body: string | null; sticker?: AnySticker | null; voice?: { bars: string } | null };
export const same = (a: Said, b: Told): boolean => a.body === b.body && (a.sticker ?? null) === (b.sticker ?? null) && (a.voice?.bars ?? null) === (b.voice?.bars ?? null);

/** A message sent and not yet answered by the server (chat/outbox.ts). */
export type Outgoing = Said & {
  /** Its own, on this phone only: never one of the server's ids. */
  id: string;
  /** When it was sent from here, so it sorts and reads as the newest. */
  createdAt: string;
  /** When the newest message its thread then had was sent, by the server's clock. */
  after?: string;
  /** The server was not reached: it goes out by itself later, or on Try again. */
  failed?: boolean;
  /** Refused as it went out by itself: it stays until the writer tries again, and is told why, or cancels. */
  refused?: boolean;
};

/** The list without the oldest message saying the same: one echo answers one send, however many did. */
export function withoutFirst(list: readonly Outgoing[], said: Told): Outgoing[] {
  const at = list.findIndex((m) => same(m, said));
  return at < 0 ? [...list] : [...list.slice(0, at), ...list.slice(at + 1)];
}

/** What the field holds after a refused send: the words that did not go, then whatever was typed meanwhile, so neither is lost. */
export function restoredDraft(refused: string, now: string): string {
  return now.trim() ? `${refused}\n${now}` : refused;
}
