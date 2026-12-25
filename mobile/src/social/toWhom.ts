import { foldDiacritics } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { keep, kept } from '../api/kept';
import { KEPT_CHATS, type DirectConversation } from '../messages/list';
import { peopleQuery } from '../search/scope';

/**
 * The "to whom?" lists: who you write with lately comes first, and a name is found however it is typed, without its
 * accents ("ruken" finds Rûken) or with the "@" of a handle.
 */

interface Named {
  userId: string;
  username: string;
  displayName?: string | null;
}

const fold = (text: string): string => foldDiacritics(text).toLowerCase();

export function findsPerson(query: string): (person: Named) => boolean {
  const wanted = fold(peopleQuery(query));
  return (person) => !wanted || fold(person.username).includes(wanted) || fold(person.displayName ?? '').includes(wanted);
}

/** The same people with these first, in this order; everyone else stays as they stood. */
export function thoseFirst<T extends Named>(people: readonly T[], first: readonly string[]): T[] {
  const place = new Map(first.map((id, i) => [id, i]));
  const at = (p: T): number => place.get(p.userId) ?? first.length;
  return [...people].sort((a, b) => at(a) - at(b));
}

/** The reader's chats, newest first: as last listed, or asked for. None when they cannot be read. */
export async function listedChats(client: Pick<ApiClient, 'get'>): Promise<DirectConversation[]> {
  const held = kept<DirectConversation[]>(KEPT_CHATS);
  if (held) return held;
  const res = await client.get<{ conversations: DirectConversation[] }>('/chat/conversations');
  if (!res.ok) return [];
  keep(KEPT_CHATS, res.data.conversations);
  return res.data.conversations;
}

/** Who they are with. */
export const recentChats = async (client: Pick<ApiClient, 'get'>): Promise<string[]> => (await listedChats(client)).map((c) => c.userId);
