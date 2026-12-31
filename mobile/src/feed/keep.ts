import { useCallback, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useNewest } from '../theme/useNewest';

/**
 * Keeps a list's place when its screen is returned to (the wall, the library, pictures, saved posts), refreshing
 * it silently from a re-read first page: shown posts are updated in place, nothing is removed unless the read was
 * the whole list, and new posts go on top only while the list is at its top; otherwise they wait, and the screen can
 * offer them. A failed silent read shows nothing. First loads, and loads for another filter or order, stay the
 * screen's own.
 */

/**
 * A showing list refreshed from its re-read first page. `items` is what to show now; `waiting` holds new posts
 * kept back because the list was not at its top (`onTop` false).
 */
export function mergeFresh<T>(
  shown: readonly T[],
  fresh: readonly T[],
  { keyOf, pageSize, onTop }: { keyOf: (item: T) => string; pageSize: number; onTop: boolean },
): { items: T[]; waiting: T[] } {
  // Shorter than a page: the read is all there is, so it is the list.
  if (fresh.length < pageSize) return { items: [...fresh], waiting: [] };
  const read = new Map(fresh.map((i) => [keyOf(i), i]));
  const have = new Set(shown.map(keyOf));
  const kept = shown.map((i) => read.get(keyOf(i)) ?? i);
  const unseen = fresh.filter((i) => !have.has(keyOf(i)));
  return onTop ? { items: [...unseen, ...kept], waiting: [] } : { items: kept, waiting: unseen };
}

/** `arrived` on top of `shown`, leaving out any the list has taken on since. */
export function withOnTop<T>(shown: readonly T[], arrived: readonly T[], keyOf: (item: T) => string): T[] {
  const have = new Set(shown.map(keyOf));
  return [...arrived.filter((i) => !have.has(keyOf(i))), ...shown];
}

export function useQuietRefocus<T>(opts: {
  /** The list has had its first answer; until then the screen's own first load is under way. */
  loaded: boolean;
  /** What the list shows now, to tell which posts of a re-read are new to it. */
  shown: readonly T[] | null;
  /** The first page, read again; null when it could not be read. */
  readFirst: () => Promise<readonly T[] | null>;
  /** Which list this is (its filter, its order): an answer to the one before is let go. */
  list: unknown;
  keyOf: (item: T) => string;
  pageSize: number;
  /** Change the list shown, from what it holds now; not called while it is empty. */
  apply: (update: (shown: T[]) => T[]) => void;
  /** Come back to with nothing loaded: the first load failed, and is asked for again. */
  retry?: () => void;
}): {
  /** The list's own scroll, so new posts held back go on when it is at its top again. */
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** The list was read afresh (a pull, another filter), so nothing is held back for it any more. */
  forget: () => void;
  /** How many new posts are held back until the list is at its top. */
  waiting: number;
  /** Puts the held-back posts on top now, for the screen to scroll up to them. */
  showWaiting: () => void;
} {
  const latest = useRef(opts);
  useNewest(latest, opts);
  const atTop = useRef(true);
  const waiting = useRef<T[]>([]);
  const [held, setHeld] = useState(0);
  const hold = useCallback((posts: T[]) => {
    waiting.current = posts;
    setHeld(posts.length);
  }, []);

  useFocusEffect(
    useCallback(() => {
      const now = latest.current;
      if (!now.loaded) {
        now.retry?.();
        return;
      }
      let active = true;
      const asked = now.list;
      void now.readFirst().then((fresh) => {
        // Left again, not read, or answered after the reader chose another list: not this list's posts.
        if (!active || fresh === null || latest.current.list !== asked) return;
        const { keyOf, pageSize, shown } = latest.current;
        const how = { keyOf, pageSize, onTop: atTop.current };
        latest.current.apply((now) => mergeFresh(now, fresh, how).items);
        if (shown) hold(mergeFresh(shown, fresh, how).waiting);
      });
      return () => {
        active = false;
      };
    }, [hold]),
  );

  const showWaiting = useCallback(() => {
    if (waiting.current.length === 0) return;
    const arrived = waiting.current;
    hold([]);
    latest.current.apply((shown) => withOnTop(shown, arrived, latest.current.keyOf));
  }, [hold]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      atTop.current = e.nativeEvent.contentOffset.y <= 0;
      if (atTop.current) showWaiting();
    },
    [showWaiting],
  );

  const forget = useCallback(() => hold([]), [hold]);

  return { onScroll, forget, waiting: held, showWaiting };
}
