import { useSyncExternalStore } from 'react';

/**
 * What a page says of the time ("5 min ago", the day it is, whether something is over), kept right while it is on show.
 * All of them are asked again together as each minute begins, and a page is drawn again only when what it says changes.
 * A page that read the clock as it drew would go on saying what it first saw.
 */
const MINUTE_MS = 60_000;

const readers = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;

function wait(): void {
  timer = setTimeout(() => {
    wait();
    for (const reader of [...readers]) reader();
  }, MINUTE_MS - (Date.now() % MINUTE_MS));
}

function subscribe(reader: () => void): () => void {
  readers.add(reader);
  if (timer === null) wait();
  return () => {
    readers.delete(reader);
    if (readers.size > 0 || timer === null) return;
    clearTimeout(timer);
    timer = null;
  };
}

/** What `read` makes of the time: words, a day, a yes or no, never the milliseconds themselves. */
export function useClock<T extends string | number | boolean | null>(read: (now: number) => T): T {
  const get = (): T => read(Date.now());
  return useSyncExternalStore(subscribe, get, get);
}

/** The midnight today began with on this phone, in milliseconds. */
export const useDayStart = (): number => useClock((now) => new Date(now).setHours(0, 0, 0, 0));
