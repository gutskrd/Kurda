/**
 * What the Messages tab lists, and in what order. One-to-one chats come from `/chat/conversations` and group
 * rooms from `/me/groups`, with unread counts from `/me/groups/unread`. New followers get their own row above
 * the list.
 */
import { dateText, foldDiacritics, type ChatMessageKind } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';

/** Where the conversations last listed are held (api/kept.ts), for the list and for a chat opened from it. */
export const KEPT_CHATS = 'chats';
/** And the groups beside them. */
export const KEPT_GROUPS = 'chats:groups';

export interface DirectConversation {
  userId: string;
  username: string;
  /** The name they chose to be shown by, which the row shows over their username. */
  displayName?: string | null;
  lastMessage: string;
  /** A gift or a game card says so here, and the line is written from it. */
  lastKind?: ChatMessageKind;
  lastAt?: string | null;
  lastFromMe: boolean;
  unread: number;
  avatarUrl?: string | null;
  /** Whether they are in the app now, as the conversation's header shows. */
  online?: boolean;
  /** Set while they are a Hevalo+ member: the seal stands after their name. */
  member?: true;
}

export interface GroupConversation {
  id: string;
  name: string;
  memberCount: number;
  unread: number;
  /** The group's own picture, or none for its initials. */
  photoUrl?: string | null;
  /** The newest message the reader can see there, all null while there is none; the time sorts it among the chats. */
  lastMessage?: string | null;
  lastKind?: ChatMessageKind | null;
  lastAt?: string | null;
  lastFromMe?: boolean;
  /** Who wrote it: the name they chose, else their username. */
  lastSender?: string | null;
  /** The reader muted the group's notifications. */
  muted?: boolean;
}

/** One row of the list: a person, or a group. */
export type MessageRow =
  | { kind: 'direct'; key: string; name: string; unread: number; at: string | null; chat: DirectConversation }
  | { kind: 'group'; key: string; name: string; unread: number; at: string | null; group: GroupConversation };

export type MessageFilter = 'all' | 'unread' | 'groups';

/** In the order the chips show them; `all` first because it is where you land. */
export const MESSAGE_FILTERS: readonly MessageFilter[] = ['all', 'unread', 'groups'] as const;

export const FILTER_LABEL: Record<MessageFilter, TranslationKey> = {
  all: 'messages.filter.all',
  unread: 'messages.filter.unread',
  groups: 'messages.filter.groups',
};

/** Newest first by ISO timestamp (Postgres ISO strings compare correctly as strings), with undated rows last rather than first. */
export function newestFirst<T>(rows: readonly T[], at: (row: T) => string | null | undefined): T[] {
  return [...rows].sort((a, b) => {
    const x = at(a) ?? '';
    const y = at(b) ?? '';
    if (x === y) return 0;
    if (x === '') return 1;
    if (y === '') return -1;
    return x < y ? 1 : -1;
  });
}

/**
 * The list for a chip and the typed filter: chats and groups together, newest message first, as one list of
 * conversations. Groups where nothing can be read yet follow, any unread first, then by name.
 *
 * The filter matches loaded names and last lines, folded so "rojhat" finds "Rojhat" and "se" finds "sê"; a chat is
 * found by its username too.
 */
export function messageRows(input: {
  chats: readonly DirectConversation[];
  groups: readonly GroupConversation[];
  filter: MessageFilter;
  query?: string;
  /** The last line of a chat as the reader sees it (a gift says so in their language). */
  preview?: (chat: DirectConversation) => string;
}): MessageRow[] {
  const direct: MessageRow[] = input.chats.map((chat) => ({
    kind: 'direct',
    key: `dm:${chat.userId}`,
    name: chat.displayName?.trim() || chat.username,
    unread: chat.unread,
    at: chat.lastAt ?? null,
    chat,
  }));
  const groups: MessageRow[] = input.groups.map((g) => ({ kind: 'group', key: `group:${g.id}`, name: g.name, unread: g.unread, at: g.lastAt ?? null, group: g }));
  const chosen =
    input.filter === 'groups' ? groups : input.filter === 'unread' ? [...direct, ...groups].filter((r) => r.unread > 0) : [...direct, ...groups];
  const rows = byTime(chosen);

  const q = fold(input.query ?? '');
  if (!q) return rows;
  return rows.filter((row) => {
    if (fold(row.name).includes(q)) return true;
    if (row.kind === 'group') return fold(row.group.lastMessage ?? '').includes(q);
    return fold(row.chat.username).includes(q) || fold(input.preview ? input.preview(row.chat) : row.chat.lastMessage).includes(q);
  });
}

/** Newest first; rows with no message yet after them, any unread first, then by name. */
function byTime(rows: readonly MessageRow[]): MessageRow[] {
  const dated = newestFirst(
    rows.filter((r) => r.at),
    (r) => r.at,
  );
  const quiet = rows.filter((r) => !r.at).sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0) || a.name.localeCompare(b.name));
  return [...dated, ...quiet];
}

function fold(text: string): string {
  return foldDiacritics(text).toLowerCase().trim();
}

/**
 * The number on the Messages tab: unread messages, not conversations, so a backlog from one person is not "1".
 * Each new follower and each unopened notification counts as one, since both are looked at on this tab.
 */
export function messagesUnread(input: { chats: readonly number[]; groups: readonly number[]; followers: number; notifications: number }): number {
  const sum = (list: readonly number[]) => list.reduce((a, b) => a + Math.max(0, b), 0);
  return sum(input.chats) + sum(input.groups) + Math.max(0, input.followers) + Math.max(0, input.notifications);
}

/**
 * When a message arrived, as a list shows it: the time today, the weekday this week, a short date before that.
 * Formatted for the reader's locale, so Soranî gets its own digits and month names and hours follow the locale
 * ("3:49 PM"; "15:49" in German).
 */
export function listTime(iso: string | null | undefined, locale: string, now: number = Date.now()): string {
  if (!iso) return '';
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const today = new Date(now);
  const sameDay = at.toDateString() === today.toDateString();
  const days = (now - at.getTime()) / 86_400_000;
  if (sameDay) return dateText(at, locale, { hour: 'numeric', minute: '2-digit' });
  return dateText(at, locale, days < 6 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
}
