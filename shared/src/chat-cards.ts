/**
 * Chat messages that are more than text: a sticker, a gift, and a game card with its live state. Stored as a message kind with a
 * reference, never as text to parse, so a card can change state without editing the message. Old text messages holding an
 * invite link still render as cards through `parseInvite`.
 */
import type { GiftCard } from './gifts.js';
import type { Mention } from './mentions.js';
import { isMissingRoute, type LobbyCard, type PlayGame } from './play.js';
import type { ChatRoj } from './roj.js';
import type { StickerKind } from './letter-paper.js';

export const CHAT_MESSAGE_KINDS = ['text', 'gift', 'game', 'thanks', 'sticker'] as const;
export type ChatMessageKind = (typeof CHAT_MESSAGE_KINDS)[number];

/**
 * The gift a one-tap thanks answers (kind 'thanks'). The apps draw it as a quiet line under the gift rather than a
 * bubble, so nobody mistakes it for words the person typed; its stored text is a fixed stand-in for older apps.
 */
export interface ChatThanksRef {
  batchId: string;
  /** the gift's name, as its card shows it */
  name: string;
}

/** The text a one-tap thanks is stored with, which an app that does not know the kind shows as it is. */
export const THANKS_FALLBACK_BODY = 'Spas!';

/** The lobby a game card points at; its state is fetched live. */
export interface ChatGameRef {
  game: PlayGame;
  lobbyId: string;
}

/** How much of the answered message's words a quote carries: the few lines the apps draw. */
export const QUOTE_MAX = 200;

/** The message another one answers, small, as its reader may see it. */
export interface ChatQuote {
  id: string;
  /** false once it was taken back, removed or cleared, or for a reader who does not see its writer: the rest is null then */
  open: boolean;
  senderId: string | null;
  username: string | null;
  displayName: string | null;
  kind: ChatMessageKind | null;
  /** its first QUOTE_MAX characters; null for a sticker, a gift or a game card */
  body: string | null;
  sticker: StickerKind | null;
}

/** What is left of an answered message that its reader may not see, or no longer. */
export const closedQuote = (id: string): ChatQuote => ({ id, open: false, senderId: null, username: null, displayName: null, kind: null, body: null, sticker: null });

/** What a message carries besides its text, by kind. `body` is null for 'sticker', 'gift' and 'game'; clients write the list line ("🎁 Gift") from the kind. */
export interface ChatMessageExtras {
  kind: ChatMessageKind;
  gift: GiftCard | null;
  game: ChatGameRef | null;
  /** for a one-tap thanks, the gift it answers; absent from an API older than thanks */
  thanks?: ChatThanksRef | null;
  /** for a sticker, which one; null once a moderator took it down, whose words then stand in `body` */
  sticker?: StickerKind | null;
  /** the friend's Roj this message answers; absent from an API older than Roj */
  roj?: ChatRoj | null;
  /** the message this one answers; absent from an API older than answers */
  replyTo?: ChatQuote | null;
  /** whom its words mention, as its reader may see them; absent when nobody */
  mentions?: Mention[];
}

/** The most cards one read asks for (GET /play/cards); more are split into further reads. */
export const PLAY_CARDS_PER_READ = 30;

/** The read of several cards at once: `GET /play/cards?cards=<game>:<lobbyId>,…`, answered `{ cards }` in the same order. */
export function playCardsPath(refs: readonly ChatGameRef[]): string {
  return `/play/cards?cards=${refs.map((r) => `${r.game}:${encodeURIComponent(r.lobbyId)}`).join(',')}`;
}

type Answer<T, E> = { ok: true; data: T } | { ok: false; error: E };

/** What the card reads need of an app's API client. */
export interface CardClient<E> {
  get<T>(path: string): Promise<Answer<T, E>>;
}

const cardKey = (ref: ChatGameRef): string => `${ref.game}:${ref.lobbyId}`;

/**
 * Game cards asked for in the same moment, read in one request: a chat opening on several cards, or reading them all
 * again on reconnect, asks once. A card asked for twice before the read shares it. A card the answer leaves out reads
 * as unavailable, as a game that is gone does. An API from before this read is asked card by card.
 */
export function batchedCardReads<E extends { code?: string; message?: string }>(
  client: CardClient<E>,
  waitMs = 0,
): (ref: ChatGameRef) => Promise<Answer<LobbyCard, E>> {
  type Waiting = Array<(answer: Answer<LobbyCard, E>) => void>;
  let queued = new Map<string, { ref: ChatGameRef; waiting: Waiting }>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const settle = (waiting: Waiting, answer: Answer<LobbyCard, E>): void => {
    for (const done of waiting) done(answer);
  };
  const flush = (): void => {
    const asked = [...queued.values()];
    queued = new Map();
    timer = null;
    for (let i = 0; i < asked.length; i += PLAY_CARDS_PER_READ) {
      const part = asked.slice(i, i + PLAY_CARDS_PER_READ);
      void client.get<{ cards: LobbyCard[] }>(playCardsPath(part.map((p) => p.ref))).then((res) => {
        if (!res.ok && isMissingRoute(res.error)) {
          for (const { ref, waiting } of part) {
            void client.get<LobbyCard>(`/play/cards/${ref.game}/${encodeURIComponent(ref.lobbyId)}`).then((one) => settle(waiting, one));
          }
          return;
        }
        const read = res.ok ? new Map(res.data.cards.map((c) => [cardKey(c), c])) : null;
        for (const { ref, waiting } of part) {
          if (!res.ok) settle(waiting, res);
          else settle(waiting, { ok: true, data: read!.get(cardKey(ref)) ?? { ...ref, status: 'unavailable', players: 0, maxPlayers: 0, summary: {}, canJoin: false, isMember: false } });
        }
      });
    }
  };
  return (ref) =>
    new Promise((resolve) => {
      const entry = queued.get(cardKey(ref)) ?? { ref, waiting: [] };
      entry.waiting.push(resolve);
      queued.set(cardKey(ref), entry);
      timer ??= setTimeout(flush, waitMs);
    });
}
