import { useCallback, useEffect, useRef, useState } from 'react';
import type { FollowList, FollowPage, FollowPerson, FriendStatus } from '@kurda/shared';
import { keep, kept } from '../api/kept';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import type { PageState } from '../theme/PageFoot';

/** The pause in typing a search waits for. */
const TYPING_MS = 250;

/** What is shown of one list, and where its next page starts. */
interface Shown {
  /** The list and search this answers. */
  of: string;
  people: FollowPerson[];
  next: string | null;
}

/** `more` after `before`, nobody twice: somebody may have moved up while the list was read. */
function joined(before: readonly FollowPerson[], more: readonly FollowPerson[]): FollowPerson[] {
  const known = new Set(before.map((p) => p.userId));
  return [...before, ...more.filter((p) => !known.has(p.userId))];
}

export interface PeopleRead {
  /** Null until the first answer. */
  people: FollowPerson[] | null;
  error: ApiError | null;
  foot: PageState;
  more: () => void;
  /** Reads the list from its start again, keeping what is shown until it answers. */
  reload: () => Promise<void>;
  /** Somebody in the list now stands somewhere else with the reader. */
  mark: (userId: string, status: FriendStatus) => void;
}

/**
 * One of somebody's lists of people, or whoever asked to follow the reader, a page at a time, narrowed by `query` once typing pauses. A list seen before shows
 * what it last held while it is read again.
 */
export function usePeople(userId: string, list: FollowList | 'requests', query: string): PeopleRead {
  const { client } = useAuth();
  const [typed, setTyped] = useState(query);
  useEffect(() => {
    if (query === typed) return;
    // A cleared search goes back to the whole list at once.
    const timer = setTimeout(() => setTyped(query), query === '' ? 0 : TYPING_MS);
    return () => clearTimeout(timer);
  }, [query, typed]);

  const of = `people:${userId}:${list}${typed === '' ? '' : `:${typed}`}`;
  const [shown, setShown] = useState<Shown | null>(() => kept<Shown>(of) ?? null);
  const [error, setError] = useState<ApiError | null>(null);
  const [foot, setFoot] = useState<PageState>('more');
  // Counts reads, so an answer to an earlier list or search is let go.
  const read = useRef(0);
  const asking = useRef(false);

  const ask = useCallback(
    async (cursor: string | null): Promise<void> => {
      const mine = cursor === null ? ++read.current : read.current;
      if (cursor === null) setError(null);
      asking.current = true;
      setFoot(cursor === null ? 'more' : 'loading');
      const params = [typed && `q=${encodeURIComponent(typed)}`, cursor && `cursor=${encodeURIComponent(cursor)}`].filter(Boolean).join('&');
      const res = await client.get<FollowPage>(`${list === 'requests' ? '/me/follow-requests' : `/users/${encodeURIComponent(userId)}/people/${list}`}${params ? `?${params}` : ''}`);
      if (mine !== read.current) return;
      asking.current = false;
      if (!res.ok) {
        if (cursor === null) setError(res.error);
        else setFoot('failed');
        return;
      }
      const { people: got, next: after } = res.data;
      setShown((was) => {
        const had = was?.of === of ? was : null;
        if (cursor !== null) return { of, people: joined(had?.people ?? [], got), next: after };
        // Read again from the start, what had been read past this page stays, so the list does not shrink under a thumb.
        const last = got.at(-1);
        const at = had && last ? had.people.findIndex((p) => p.userId === last.userId) : -1;
        return had && after && at >= 0 && at < had.people.length - 1 ? { of, people: joined(got, had.people.slice(at + 1)), next: had.next } : { of, people: got, next: after };
      });
    },
    [client, userId, list, typed, of],
  );

  useEffect(() => {
    setShown((was) => (was?.of === of ? was : (kept<Shown>(of) ?? null)));
    void ask(null);
  }, [ask, of]);
  useEffect(() => {
    if (shown && typed === '') keep(shown.of, shown);
  }, [shown, typed]);

  const current = shown?.of === of ? shown : null;
  const next = current?.next ?? null;
  return {
    people: current?.people ?? null,
    error,
    foot: foot === 'more' && current !== null && next === null ? 'end' : foot,
    more: useCallback(() => {
      if (next && !asking.current) void ask(next);
    }, [next, ask]),
    reload: useCallback(() => ask(null), [ask]),
    mark: useCallback((id, status) => setShown((was) => was && { ...was, people: was.people.map((p) => (p.userId === id ? { ...p, status } : p)) }), []),
  };
}
