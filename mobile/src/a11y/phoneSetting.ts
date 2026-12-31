import { useSyncExternalStore } from 'react';

type Tell<T> = (value: T) => void;

export interface PhoneSetting<T> {
  /** Asks the phone now, for what comes later. */
  ask(): void;
  now(): T;
  subscribe(changed: () => void): () => void;
}

/**
 * A setting of the phone for everything that goes by it: asked once and listened to once, for as long as anything does.
 * Each button of a page goes by one or two, so a page that asked for each would ask the phone some seventy times.
 * `first` stands until the phone has answered. What it said last is where the next page starts, unless `anew`: then that
 * page waits for the answer again.
 */
export function phoneSetting<T>(
  first: T,
  ask: (tell: Tell<T>) => void,
  listen: (tell: Tell<T>) => { remove(): void } | undefined,
  { anew = false }: { anew?: boolean } = {},
): PhoneSetting<T> {
  let value = first;
  let heard: { remove(): void } | undefined;
  const users = new Set<() => void>();
  const tell: Tell<T> = (next) => {
    if (next === value) return;
    value = next;
    for (const changed of [...users]) changed();
  };
  return {
    ask: () => ask(tell),
    now: () => value,
    subscribe(changed) {
      users.add(changed);
      if (users.size === 1) {
        heard = listen(tell);
        ask(tell);
      }
      return () => {
        users.delete(changed);
        if (users.size > 0) return;
        heard?.remove();
        heard = undefined;
        if (anew) value = first;
      };
    },
  };
}

export const usePhoneSetting = <T>(setting: PhoneSetting<T>): T => useSyncExternalStore(setting.subscribe, setting.now, setting.now);
