import { useCallback, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { ApiError, ApiResult } from '../api/types';
import { useIsOnline } from '../net/useNetworkStatus';

/**
 * Older messages of a thread, read a page at a time as it is scrolled back (ChatScreen, groups/GroupThreadScreen). The
 * ref, not state, guards a page in flight, since two scroll events can land before a render; a page is merged by id,
 * so a message already held is never shown twice.
 */

/** A page of older messages put before those held, without any already held. */
export function mergeOlder<T extends { id: string }>(held: T[], older: readonly T[]): T[] {
  const ids = new Set(held.map((m) => m.id));
  const fresh = older.filter((m) => !ids.has(m.id));
  return fresh.length === 0 ? held : [...fresh, ...held];
}

export function useOlderPages<T extends { id: string; createdAt: string }>({
  messages,
  setMessages,
  readBefore,
  isLastPage,
  refused,
}: {
  messages: readonly T[];
  setMessages: Dispatch<SetStateAction<T[]>>;
  /** The page of messages before this time. */
  readBefore: (before: string) => Promise<ApiResult<{ messages: T[] }>>;
  /** Whether a page this long is the thread's first. */
  isLastPage: (count: number) => boolean;
  /** A refusal the screen deals with itself (true), rather than offering Try again. */
  refused?: (error: ApiError) => boolean;
}) {
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [exhausted, setExhausted] = useState(false);
  const [olderFailed, setOlderFailed] = useState(false);
  const paging = useRef(false);
  const online = useIsOnline();

  /** The next older page; one that did not come waits for Try again (`again`). None is asked for without a connection, which the page says itself. */
  const loadOlder = useCallback(
    async (again = false) => {
      const oldest = messages[0];
      if (paging.current || exhausted || !oldest || (!again && (olderFailed || !online))) return;
      paging.current = true;
      setLoadingOlder(true);
      setOlderFailed(false);
      const res = await readBefore(oldest.createdAt);
      paging.current = false;
      setLoadingOlder(false);
      if (!res.ok) {
        if (!refused?.(res.error)) setOlderFailed(true);
        return;
      }
      if (isLastPage(res.data.messages.length)) setExhausted(true);
      setMessages((prev) => mergeOlder(prev, res.data.messages));
    },
    [messages, exhausted, olderFailed, online, readBefore, isLastPage, refused, setMessages],
  );

  return { loadOlder, loadingOlder, olderFailed, exhausted, setExhausted };
}
