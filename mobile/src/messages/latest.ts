import { useEffect, useEffectEvent } from 'react';
import type { ChatMessageKind, GiftChatRef } from '@kurda/shared';
import type { RealtimeEvent } from '../realtime/RealtimeClient';

/**
 * The newest line of a conversation, put on its row in the list of conversations without the list being read again: as
 * it arrives, and from the chat on screen, so that the list behind it is right the moment it is come back to.
 */
export interface LatestLine {
  text: string;
  kind: ChatMessageKind;
  at: string;
  fromMe: boolean;
  /** Who wrote it, for a group's row. */
  sender: string | null;
}

/** A message as either thread holds it. */
interface Said {
  senderId: string | null;
  body: string | null;
  createdAt: string;
  kind?: ChatMessageKind;
  deleted?: boolean;
  username?: string | null;
  displayName?: string | null;
}

type Listener = (chat: GiftChatRef, line: LatestLine) => void;
const listeners = new Set<Listener>();

function lineOf(said: Said, me: string): LatestLine {
  return { text: said.body ?? '', kind: said.kind ?? 'text', at: said.createdAt, fromMe: said.senderId === me, sender: said.displayName?.trim() || said.username || null };
}

/** The line a direct message brings as it arrives (`dm`), and whose conversation it is. */
export function arrivedLine(event: RealtimeEvent): { from: string; line: LatestLine } | null {
  const said = event.message as Said | undefined;
  return event.type === 'dm' && typeof event.from === 'string' && said?.createdAt ? { from: event.from, line: { ...lineOf(said, ''), fromMe: false } } : null;
}

/** Tells the list what the newest message of `messages` (oldest first) says, each time that changes. */
export function useTellLatest(chat: GiftChatRef, messages: readonly Said[], me: string): void {
  let last: Said | undefined;
  for (let i = messages.length - 1; i >= 0 && !last; i--) if (!messages[i]!.deleted) last = messages[i];
  const id = chat.kind === 'dm' ? chat.userId : chat.groupId;
  const tell = useEffectEvent((said: Said) => {
    const line = lineOf(said, me);
    listeners.forEach((listener) => listener(chat, line));
  });
  useEffect(() => {
    if (last) tell(last);
  }, [id, last]);
}

export function useLatestLines(listener: Listener): void {
  const hear = useEffectEvent(listener);
  useEffect(() => {
    const listen: Listener = (chat, line) => hear(chat, line);
    listeners.add(listen);
    return () => void listeners.delete(listen);
  }, []);
}

/** `rows` with the line put on its own row, unread or read in the open chat; the same rows when it says nothing newer. */
export function withLatest<T extends { lastAt?: string | null; unread: number }>(rows: T[], isIt: (row: T) => boolean, line: LatestLine, unread: boolean): T[] {
  const row = rows.find(isIt);
  if (!row || (row.lastAt ?? '') >= line.at) return rows;
  return rows.map((r) => (r === row ? { ...r, lastMessage: line.text, lastKind: line.kind, lastAt: line.at, lastFromMe: line.fromMe, lastSender: line.sender, unread: unread ? r.unread + 1 : 0 } : r));
}
