import { useCallback, useEffect, useEffectEvent, useState, type Dispatch, type SetStateAction } from 'react';
import { onAccountChange } from '../auth/accountReset';
import { asBefore } from './asBefore';
import type { ApiError } from './types';

/**
 * What a screen last showed, held while the app runs, so opening the screen again shows it at once and the read behind
 * it only brings it up to date. All of it goes when the account changes. Only the chats are written to the phone
 * (messages/onPhone.ts).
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

/** All that is held, the one shown last at the end. */
export const heldNow = (): ReadonlyMap<string, unknown> => held;

/** Told when something was brought back, for screens that opened before it came. */
const waiting = new Set<() => void>();

/** Holds these again from an earlier time the app ran, never over what is held already. */
export function bringBack(earlier: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(earlier)) if (!held.has(key)) held.set(key, value);
  for (const look of waiting) look();
}

/** The server says this is not there, or not this reader's any more, so what was shown of it goes too. */
export function isGone(error: ApiError): boolean {
  return error.kind === 'client' && (error.status === 403 || error.status === 404 || error.status === 410);
}

/**
 * State that starts from what was last shown under `key`, or from `empty` the first time. Put back to that same
 * `empty`, it forgets what was held. What comes again just as it was stays the same object, so nothing is drawn again
 * for it. `hold` leaves out what only means something while the screen is open.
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
  useEffect(() => {
    const look = (): void => setState((was) => (was.key === key && was.value === nothing && held.has(key) ? { key, value: held.get(key) as T } : was));
    waiting.add(look);
    return () => void waiting.delete(look);
  }, [key, nothing]);
  const set = useCallback((next: SetStateAction<T>) => {
    setState((was) => {
      const to = typeof next === 'function' ? (next as (value: T) => T)(was.value) : next;
      // An empty list that came as an answer is not the same as none yet.
      const value = to === nothing || was.value === nothing ? to : asBefore(was.value, to);
      return Object.is(value, was.value) ? was : { ...was, value };
    });
  }, [nothing]);
  return [value, set];
}
