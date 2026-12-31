import { useEffect, useState } from 'react';
import { batchedSharedReads, type PostLink, type SharedCard } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiError, ApiResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useBackOnline } from '../net/backOnline';

/**
 * What the links in chats lead to: a post, or somebody's day, as this reader may see it. Those on screen are read together,
 * and kept for a while, so a row that scrolls back or is lifted into its menu is there at once.
 */

/** How long one is shown again without asking: a post can be taken down and a day ends. */
const FRESH_MS = 60_000;
/** Past this many the oldest are let go. */
const KEEP_MAX = 200;

interface Kept {
  read: (link: PostLink) => Promise<ApiResult<SharedCard>>;
  cards: Map<string, { card: SharedCard; at: number }>;
}
const byClient = new WeakMap<ApiClient, Kept>();
function keptFor(client: ApiClient): Kept {
  let kept = byClient.get(client);
  if (!kept) byClient.set(client, (kept = { read: batchedSharedReads<ApiError>(client), cards: new Map() }));
  return kept;
}

/** The card behind a link: null while it is read, and `unread` where it could not be, as from an older API. Give what draws it the link's id as its key. */
export function useShared(link: PostLink): SharedCard | 'unread' | null {
  const { client, user } = useAuth();
  const { read, cards } = keptFor(client);
  // Whose it is goes into the key: what one account may open says nothing about another's on the same phone.
  const key = `${user?.id ?? ''}:${link.id}`;
  // A picture post has no card of this kind.
  const asked = link.type !== 'image';
  const [card, setCard] = useState<SharedCard | 'unread' | null>(() => (asked ? (cards.get(key)?.card ?? null) : 'unread'));
  const { type, id } = link;
  // One that could not be read is asked for again once Hevalo can be reached.
  const [round, setRound] = useState(0);
  useBackOnline(() => setRound((n) => n + 1), asked && card === 'unread');
  useEffect(() => {
    const had = cards.get(key);
    if (!asked || (had && Date.now() - had.at < FRESH_MS)) return;
    let live = true;
    void read({ type, id }).then((res) => {
      if (res.ok) {
        cards.delete(key);
        cards.set(key, { card: res.data, at: Date.now() });
        for (const old of cards.keys()) if (cards.size > KEEP_MAX) cards.delete(old);
      }
      if (live) setCard((now) => (res.ok ? res.data : (now ?? 'unread')));
    });
    return () => {
      live = false;
    };
  }, [asked, cards, read, key, type, id, round]);
  return card;
}
