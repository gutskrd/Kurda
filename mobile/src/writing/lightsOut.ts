import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Whether the room is dark while writing (the carriage's lamp then lights the page), remembered on this phone. One
 * small value in the app's preference store, shared by every desk open at once; a failing store reads as lights on.
 */

export const LIGHTS_OUT_KEY = 'hevalo_lights_out_v1';

let cache: boolean | null = null;
let loading: Promise<boolean> | null = null;
const listeners = new Set<(on: boolean) => void>();

async function read(): Promise<boolean> {
  try {
    const raw = Platform.OS === 'web' ? (globalThis.localStorage?.getItem(LIGHTS_OUT_KEY) ?? null) : await SecureStore.getItemAsync(LIGHTS_OUT_KEY);
    return raw === '1';
  } catch {
    return false;
  }
}

async function write(on: boolean): Promise<void> {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(LIGHTS_OUT_KEY, on ? '1' : '0');
    else await SecureStore.setItemAsync(LIGHTS_OUT_KEY, on ? '1' : '0');
  } catch {
    // A preference is a nicety; the desk carries on with the lights as they are.
  }
}

/** Forgets what was read, for tests that start from a fresh phone. */
export function resetLightsOut(): void {
  cache = null;
  loading = null;
}

/** The room's lights and a switch for them; off until the store has been read. */
export function useLightsOut(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(cache ?? false);
  useEffect(() => {
    let live = true;
    listeners.add(setOn);
    loading ??= read().then((v) => (cache ??= v));
    void loading.then((v) => {
      if (live) setOn(cache ?? v);
    });
    return () => {
      live = false;
      listeners.delete(setOn);
    };
  }, []);
  const set = useCallback((next: boolean) => {
    cache = next;
    for (const l of listeners) l(next);
    void write(next);
  }, []);
  return [on, set];
}
