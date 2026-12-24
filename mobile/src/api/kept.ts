import { useCallback, useEffect, useEffectEvent, useState, type Dispatch, type SetStateAction } from 'react';
import { onAccountChange } from '../auth/accountReset';
import type { ApiError } from './types';

/**
 * What a screen last showed, held while the app runs, so opening the screen again shows it at once and the read behind
 * it only brings it up to date. None of it is written to the phone, and all of it goes when the account changes.
 */

/** How many are held; the one shown longest ago makes room for a new one. */
const ROOM = 60;
const held = new Map<string, unknown>();

export function forgetKept(): void {
  held.clear();
}
onAccountChange(forgetKept);

/** Holds `value` for a screen about to open, from one that already knows it. */
export function keep(key: string, value: unknown): void {
  held.delete(key);
  held.set(key, value);
  if (held.size > ROOM) held.delete(held.keys().next().value!);
}

/** What was last shown under `key`; undefined when nothing was. */
export function kept<T>(key: string): T | undefined {
  return held.get(key) as T | undefined;
}

/** The server says this is not there, or not this reader's any more, so what was shown of it goes too. */
export function isGone(error: ApiError): boolean {
  return error.kind === 'client' && (error.status === 403 || error.status === 404 || error.status === 410);
}

/**
 * State that starts from what was last shown under `key`, or from `empty` the first time. Put back to that same
 * `empty`, it forgets what was held. `hold` leaves out what only means something while the screen is open.
 */
export function useKept<T>(key: string, empty: T, hold?: (value: T) => T): [T, Dispatch<SetStateAction<T>>] {
  const [nothing] = useState(() => empty);
  const start = (): { key: string; value: T } => ({ key, value: held.has(key) ? (held.get(key) as T) : nothing });
  const [state, setState] = useState(start);
  // Another person's page in the same screen starts from its own.
  const now = state.key === key ? state : start();
  if (now !== state) setState(now);
  const { value } = now;
  const holds = useEffectEvent((shown: T) => keep(key, hold ? hold(shown) : shown));
  useEffect(() => {
    if (value === nothing) held.delete(key);
    else holds(value);
  }, [key, value, nothing]);
  const set = useCallback((next: SetStateAction<T>) => {
    setState((was) => {
      const to = typeof next === 'function' ? (next as (value: T) => T)(was.value) : next;
      return Object.is(to, was.value) ? was : { ...was, value: to };
    });
  }, []);
  return [value, set];
}
