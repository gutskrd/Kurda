import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/** How someone last came in on this phone: the sign-in page marks that way again, so a returning learner finds it at once. */
export type WayIn = 'apple' | 'google' | 'email';

const KEY = 'kurda_last_way_in_v1';
const WAYS: readonly string[] = ['apple', 'google', 'email'] satisfies WayIn[];

const isWayIn = (v: unknown): v is WayIn => typeof v === 'string' && WAYS.includes(v);

/** Keystore on device, localStorage on web; best-effort, so a failure reads as never signed in here. */
export async function getLastWayIn(): Promise<WayIn | null> {
  try {
    const raw = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    return isWayIn(raw) ? raw : null;
  } catch {
    return null;
  }
}

export async function setLastWayIn(way: WayIn): Promise<void> {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, way);
    else await SecureStore.setItemAsync(KEY, way);
  } catch {
    // A hint for next time; a failure to keep it costs nothing.
  }
}

/** The way in kept from the last sign-in on this phone, once read; null before that or when there is none. */
export function useLastWayIn(): WayIn | null {
  const [way, setWay] = useState<WayIn | null>(null);
  useEffect(() => {
    let active = true;
    void getLastWayIn().then((w) => active && setWay(w));
    return () => {
      active = false;
    };
  }, []);
  return way;
}
