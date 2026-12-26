import { useCallback, useRef, useState } from 'react';
import type { ChatQuote, StickerKind } from '@kurda/shared';

/** What one message says: words, or a sticker instead of them, and the message it answers. */
export type Said = ({ body: string; sticker?: null } | { body: null; sticker: StickerKind }) & { replyTo?: ChatQuote | null };

/** What a send tells the server. */
export type Saying = ({ body: string } | { sticker: StickerKind }) & { replyTo?: string };

/** What of `said` the server is told. */
export const sayingOf = ({ body, sticker, replyTo }: Said): Saying => ({ ...(sticker ? { sticker } : { body: body! }), ...(replyTo ? { replyTo: replyTo.id } : null) });

const same = (a: Said, b: { body: string | null; sticker?: StickerKind | null }): boolean => a.body === b.body && (a.sticker ?? null) === (b.sticker ?? null);

/**
 * Messages sent and not yet answered by the server, as on the website (web chat/useOutbox.ts). A message appears in
 * the thread as on its way the moment it is sent and gives way to the server's copy when that arrives. One the server
 * was not reached for stays, marked "Not sent", for Try again or Cancel; one it refused is removed, so nothing
 * unaccepted looks sent, and the screen restores the words to the field with the reason.
 *
 * Kept apart from the thread's own messages because those are replaced wholesale when the thread catches up after
 * a dropped connection (`mergeLatest`), which would drop a pending one. Shared by DMs and group threads.
 */
export type Outgoing = Said & {
  /** Its own, on this phone only: never one of the server's ids. */
  id: string;
  /** When it was sent from here, so it sorts and reads as the newest. */
  createdAt: string;
  /** The server was not reached: it waits for Try again or Cancel. */
  failed?: boolean;
};

export function useOutgoing(): {
  outgoing: Outgoing[];
  /** This is on its way: shown at once, and named by what this returns. */
  begin: (said: Said) => string;
  /** The server answered for it, either way, so it is no longer pending; `as` is its id in the server's copy. */
  settle: (id: string, as?: string) => void;
  /** The server's copy of the same, `as`, arrived another way (a room's echo) before the send was answered. */
  echoed: (said: Pick<Outgoing, 'body' | 'sticker'>, as: string) => void;
  /** The key a message's row is drawn under: one sent from here keeps the key it had on its way, so it is not redrawn. */
  keyOf: (id: string) => string;
  /** The server was not reached for `id`: it stays, marked as not sent. */
  hold: (id: string) => void;
  /** Try again: `id` is on its way once more; what it says, or null if it is gone. */
  resend: (id: string) => Said | null;
  /** Cancel: `id` leaves the thread; what it said, its words for the field, or null if it is gone. */
  discard: (id: string) => Said | null;
} {
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const held = useRef(outgoing);
  held.current = outgoing;
  const count = useRef(0);
  const keys = useRef(new Map<string, string>());
  const begin = useCallback((said: Said): string => {
    count.current += 1;
    const id = `sending-${count.current}`;
    setOutgoing((list) => [...list, { ...said, id, createdAt: new Date().toISOString() }]);
    return id;
  }, []);
  const settle = useCallback((id: string, as?: string): void => {
    if (as) keys.current.set(as, id);
    setOutgoing((list) => list.filter((m) => m.id !== id));
  }, []);
  const echoed = useCallback(
    (said: Pick<Outgoing, 'body' | 'sticker'>, as: string): void =>
      setOutgoing((list) => {
        const first = list.find((m) => same(m, said));
        if (first) keys.current.set(as, first.id);
        return withoutFirst(list, said);
      }),
    [],
  );
  const keyOf = useCallback((id: string): string => keys.current.get(id) ?? id, []);
  const mark = (id: string, failed: boolean) => setOutgoing((list) => list.map((m) => (m.id === id ? { ...m, failed } : m)));
  const hold = useCallback((id: string): void => mark(id, true), []);
  const resend = useCallback((id: string): Said | null => {
    const message = held.current.find((m) => m.id === id && m.failed);
    if (!message) return null;
    mark(id, false);
    return message;
  }, []);
  const discard = useCallback((id: string): Said | null => {
    const message = held.current.find((m) => m.id === id);
    if (!message) return null;
    setOutgoing((list) => list.filter((m) => m.id !== id));
    return message;
  }, []);
  return { outgoing, begin, settle, echoed, keyOf, hold, resend, discard };
}

/** The list without the oldest message saying the same: one echo answers one send, however many did. */
export function withoutFirst(list: readonly Outgoing[], said: Pick<Outgoing, 'body' | 'sticker'>): Outgoing[] {
  const at = list.findIndex((m) => same(m, said));
  return at < 0 ? [...list] : [...list.slice(0, at), ...list.slice(at + 1)];
}

/** What the field holds after a refused send: the words that did not go, then whatever was typed meanwhile, so neither is lost. */
export function restoredDraft(refused: string, now: string): string {
  return now.trim() ? `${refused}\n${now}` : refused;
}
