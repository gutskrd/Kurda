import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AGE_STOP_DAYS, DAY_MS } from '@kurda/shared';
import type { AgeStopKind } from './birthMonth';

/**
 * Remembers on this phone for AGE_STOP_DAYS that sign-up stopped on age, so opening the app again keeps the explanation
 * rather than offering the sign-up to try another year. One small value in the app's preference store, as the other
 * small flags are; a store that fails reads as no stop, and the screen then holds while the app is open.
 */

const KEY = 'hevalo_age_stop_v1';

export async function rememberAgeStop(kind: AgeStopKind, now: number = Date.now()): Promise<void> {
  const value = JSON.stringify({ kind, at: now });
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, value);
    else await SecureStore.setItemAsync(KEY, value);
  } catch {
    // Held in memory for as long as the app is open (auth/AuthContext.tsx).
  }
}

/** The stop remembered here, or null when there is none, it is too old, or the store cannot be read. */
export async function ageStopRemembered(now: number = Date.now()): Promise<AgeStopKind | null> {
  try {
    const raw = Platform.OS === 'web' ? (globalThis.localStorage?.getItem(KEY) ?? null) : await SecureStore.getItemAsync(KEY);
    const stop = raw ? (JSON.parse(raw) as { kind?: unknown; at?: unknown }) : null;
    if (!stop || (stop.kind !== 'refused' && stop.kind !== 'closed') || typeof stop.at !== 'number') return null;
    return now - stop.at < AGE_STOP_DAYS * DAY_MS ? stop.kind : null;
  } catch {
    return null;
  }
}
