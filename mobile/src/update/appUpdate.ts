import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { UPDATE_OFFER_AGAIN_DAYS, appUpdateOf, type AppUpdate } from '@kurda/shared';

/**
 * What the server last said about updating this app (shared app-update.ts). It lives in a module, as the maintenance
 * notice does, because the API client sets it: a 426 UPDATE_REQUIRED puts a required update here (api/client.ts
 * `onUpdateRequired`) and `GET /status` sets whatever it says. While one is required the update screen is all there is;
 * when that is lifted, everything waiting on it retries (`onUpdateLifted`).
 */

let update: AppUpdate | null = null;
const listeners = new Set<() => void>();
const liftedListeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function currentAppUpdate(): AppUpdate | null {
  return update;
}

/** Take what the server said: an update this app must or may install, or none. */
export function noteAppUpdate(next: AppUpdate | null): void {
  if (next?.required === update?.required && next?.latest === update?.latest) return;
  const lifted = update?.required === true && next?.required !== true;
  update = next;
  for (const l of [...listeners]) l();
  if (lifted) for (const l of [...liftedListeners]) l();
}

/** Hear when an update that was required no longer is (the oldest allowed version lowered again). Returns how to stop. */
export function onUpdateLifted(listener: () => void): () => void {
  liftedListeners.add(listener);
  return () => {
    liftedListeners.delete(listener);
  };
}

/** The update the server last spoke of, null when there is none; re-renders as it changes. */
export function useAppUpdate(): AppUpdate | null {
  return useSyncExternalStore(subscribe, currentAppUpdate, () => null);
}

/** Read the update out of a `GET /status` answer; an answer that says nothing of updates (the web preview's) changes nothing. */
export function noteStatusUpdate(body: unknown): void {
  if (typeof body === 'object' && body !== null && 'update' in body) noteAppUpdate(appUpdateOf(body));
}

const OFFER_KEY = 'hevalo_update_offer_v1';
const DAY_MS = 86_400_000;

/** "Not now" on the offer of `version`, until when; best-effort, a store that fails reads as never asked. */
interface Snooze {
  version: string;
  until: number;
}

async function readSnooze(): Promise<Snooze | null> {
  try {
    const raw = Platform.OS === 'web' ? (globalThis.localStorage?.getItem(OFFER_KEY) ?? null) : await SecureStore.getItemAsync(OFFER_KEY);
    const value = raw ? (JSON.parse(raw) as Partial<Snooze>) : null;
    return value && typeof value.version === 'string' && typeof value.until === 'number' ? { version: value.version, until: value.until } : null;
  } catch {
    return null;
  }
}

/** Whether the offer of `latest` may be shown now: not after "Not now" for that same version within the week. */
export async function mayOffer(latest: string | null, now: number = Date.now()): Promise<boolean> {
  const snooze = await readSnooze();
  return !snooze || snooze.version !== (latest ?? '') || snooze.until <= now;
}

/** "Not now": the offer of this version rests for a week; a newer one is offered at once. */
export async function snoozeOffer(latest: string | null, now: number = Date.now()): Promise<void> {
  const value = JSON.stringify({ version: latest ?? '', until: now + UPDATE_OFFER_AGAIN_DAYS * DAY_MS } satisfies Snooze);
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(OFFER_KEY, value);
    else await SecureStore.setItemAsync(OFFER_KEY, value);
  } catch {
    // The offer comes back next launch: harmless.
  }
}
