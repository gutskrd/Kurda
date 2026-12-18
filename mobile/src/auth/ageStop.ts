import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { AGE_STOP_DAYS, DAY_MS, MIN_SIGNUP_AGE, type SignupRefusal } from '@kurda/shared';
import type { AgeStopKind } from './birthMonth';

/**
 * Remembers on this phone for AGE_STOP_DAYS that sign-up stopped on age, and the age line the refusal named, so opening
 * the app again keeps the explanation rather than offering the sign-up to try another year. One small value in the app's
 * preference store, as the other small flags are; a store that fails reads as no stop, and the screen then holds while
 * the app is open.
 */

const KEY = 'hevalo_age_stop_v1';

/** The line most places draw: 13, with a parent's child profile below it. */
export const PLAIN_AGE_LINE: SignupRefusal = { minimumAge: MIN_SIGNUP_AGE, parentMakes: true };

/** `line` is the age the refusal named, which some countries set above 13 (shared/src/country-rules.ts). */
export async function rememberAgeStop(kind: AgeStopKind, now: number = Date.now(), line: SignupRefusal = PLAIN_AGE_LINE): Promise<void> {
  const value = JSON.stringify({ kind, at: now, minimumAge: line.minimumAge, parentMakes: line.parentMakes });
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, value);
    else await SecureStore.setItemAsync(KEY, value);
  } catch {
    // Held in memory for as long as the app is open (auth/AuthContext.tsx).
  }
}

interface Kept {
  kind?: unknown;
  at?: unknown;
  minimumAge?: unknown;
  parentMakes?: unknown;
}

async function readKept(): Promise<Kept | null> {
  const raw = Platform.OS === 'web' ? (globalThis.localStorage?.getItem(KEY) ?? null) : await SecureStore.getItemAsync(KEY);
  return raw ? (JSON.parse(raw) as Kept) : null;
}

/** The stop remembered here, or null when there is none, it is too old, or the store cannot be read. */
export async function ageStopRemembered(now: number = Date.now()): Promise<AgeStopKind | null> {
  try {
    const stop = await readKept();
    if (!stop || (stop.kind !== 'refused' && stop.kind !== 'closed') || typeof stop.at !== 'number') return null;
    return now - stop.at < AGE_STOP_DAYS * DAY_MS ? stop.kind : null;
  } catch {
    return null;
  }
}

/** The age line of the stop remembered, so the screen names the age that applied; the plain line when none was kept. */
export async function ageStopLineRemembered(): Promise<SignupRefusal> {
  try {
    const stop = await readKept();
    const age = stop?.minimumAge;
    if (typeof age !== 'number' || !Number.isInteger(age) || age <= MIN_SIGNUP_AGE || age > 21) return PLAIN_AGE_LINE;
    return { minimumAge: age, parentMakes: stop?.parentMakes !== false };
  } catch {
    return PLAIN_AGE_LINE;
  }
}
