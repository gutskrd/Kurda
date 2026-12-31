import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { onAccountChange } from '../auth/accountReset';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { useNewest } from '../theme/useNewest';
import { lastSeen } from './lastSeen';

/**
 * What Home stood on when the app was last left, kept on this phone, so that the app opens on it at once while Hevalo is
 * asked, and on more than an empty page where nobody answers. It is read before Home is drawn (auth/AuthContext.tsx)
 * and written as the app goes to the background; each part gives way to the server's answer.
 */
const KEY = 'hevalo_opening_v1';

interface Opening {
  at: number;
  parts: Record<string, unknown>;
}

const store = lastSeen<Opening>(KEY, (kept) => {
  const { at, parts } = kept as Partial<Opening>;
  return typeof at === 'number' && parts !== null && typeof parts === 'object' ? { at, parts } : null;
});

let last: Opening | null = null;
onAccountChange(() => {
  last = null;
});

/** Reads what this account's Home stood on; false when nothing was kept for it. */
export async function readOpening(userId: string | null, from: DeviceStore = deviceStore): Promise<boolean> {
  last = userId ? store.parse(await from.get(KEY), userId) : null;
  return last !== null;
}

/** For tests: a phone that kept nothing. */
export const forgetOpening = (): void => void (last = null);

const dayOf = (at: number): string => new Date(at).toDateString();

/** A part as it was last, from earlier today or at most `within` milliseconds ago; null when there is none. */
export function lastTime<T>(part: string, within: 'today' | number = 'today'): T | null {
  if (!last) return null;
  const now = Date.now();
  const fits = within === 'today' ? dayOf(last.at) === dayOf(now) : Math.abs(now - last.at) <= within;
  return fits ? ((last.parts[part] as T | undefined) ?? null) : null;
}

const parts = new Map<string, { userId: string; now: () => unknown }>();

function leave(): void {
  const [first] = parts.values();
  if (!first) return;
  const now = [...parts].map(([part, { now }]) => [part, now()] as const).filter(([, value]) => value !== null && value !== undefined);
  last = { at: Date.now(), parts: Object.fromEntries(now) };
  store.keep(first.userId, last);
}

let listening: { remove(): void } | undefined;

/** Leaves `now()` for the next opening, asked for only as the app goes to the background; null leaves nothing. */
export function useForNextTime(userId: string | null | undefined, part: string, now: () => unknown): void {
  const newest = useRef(now);
  useNewest(newest, now);
  useEffect(() => {
    if (!userId) return undefined;
    listening ??= AppState.addEventListener('change', (state) => {
      if (state === 'background') leave();
    });
    parts.set(part, { userId, now: () => newest.current() });
    return () => void parts.delete(part);
  }, [userId, part]);
}
