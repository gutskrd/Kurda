import { useSyncExternalStore } from 'react';
import { logoOn, type LogoMood, type LogoTime } from '@kurda/shared';
import { localDay } from '../garden/visits';
import { deviceStore } from '../keyboard/deviceStore';

/**
 * Which face Hevalo's logo wears today (@kurda/shared logo-days.ts). The account brings the times to come each time it is
 * read, and the phone keeps the last it heard, so the opening, before anything is loaded, and an app without a
 * connection wear the right one too.
 */

const KEY = 'hevalo_logo_v1';
let times: readonly LogoTime[] = [];
let known = false;
const listeners = new Set<() => void>();

function set(next: readonly LogoTime[]): void {
  known = true;
  times = next;
  for (const l of [...listeners]) l();
}

/** The times as an account's answer names them; an answer without them, as from signing in, changes nothing. */
export function noteLogoTimes(next: readonly LogoTime[] | undefined): void {
  if (!Array.isArray(next)) return;
  const text = JSON.stringify(next);
  if (known && text === JSON.stringify(times)) return;
  set(next);
  void deviceStore.set(KEY, text);
}

async function readKept(): Promise<void> {
  const text = await deviceStore.get(KEY).catch(() => null);
  if (known || !text) return;
  try {
    const kept: unknown = JSON.parse(text);
    if (Array.isArray(kept)) set(kept as LogoTime[]);
  } catch {
    // Unreadable means nothing kept.
  }
}

let asked = false;
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!asked) {
    asked = true;
    void readKept();
  }
  return () => {
    listeners.delete(listener);
  };
}

const today = (): LogoMood | null => logoOn(times, localDay());

/** The face worn today; null for the usual one. */
export function useDayLogo(): LogoMood | null {
  return useSyncExternalStore(subscribe, today, () => null);
}

/** For tests: a phone that has heard nothing yet. */
export function forgetLogoTimes(): void {
  [times, known, asked] = [[], false, false];
}
