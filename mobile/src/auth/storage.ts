import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { pendingLogoutsIn, type PendingLogouts, type TokenPair, type TokenStorage } from '../api/types';
import { newDeviceId, type DeviceIdStore } from './deviceId';
import { checkInstall, type InstallKeychain, type InstallLocalStore } from './install';

const KEY = 'kurda_tokens_v1';
const DEVICE_KEY = 'kurda_device_id_v1';
const PENDING_LOGOUT_KEY = 'kurda_pending_logout_v1';

// Loaded lazily, as onboarding/storage.ts does: the web bundle must never evaluate the native module, whose web entry
// throws on import.
let localStore: InstallLocalStore | null = null;
function appStorage(): InstallLocalStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  localStore ??= require('@react-native-async-storage/async-storage').default as InstallLocalStore;
  return localStore;
}

const keychain: InstallKeychain = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  remove: (key) => SecureStore.deleteItemAsync(key),
};

let installChecked: Promise<unknown> | null = null;

/**
 * Once per start, before the session or device id is first read or written on a phone: those an earlier install left in
 * the Keychain are forgotten (install.ts).
 */
function afterInstallCheck(): Promise<unknown> {
  // A missing native module is a check that could not be made, not a session that cannot be read.
  installChecked ??= Promise.resolve()
    .then(() => checkInstall({ local: appStorage(), keychain }, [KEY, DEVICE_KEY], newDeviceId))
    .catch(() => 'unknown');
  return installChecked;
}

/**
 * Keeps the token pair in the platform keystore (iOS Keychain, Android Keystore via expo-secure-store), never in plain
 * AsyncStorage. Every request asks for it, two dozen of them as the app opens, and a phone's keystore answers one at a
 * time: so once read or written it is remembered for as long as the app runs.
 */
export class SecureTokenStorage implements TokenStorage {
  private held: TokenPair | null = null;
  /** Counts what was written, so that a read begun before a sign-out does not bring the session back. */
  private written = 0;

  async get(): Promise<TokenPair | null> {
    if (this.held) return this.held;
    const before = this.written;
    const kept = await this.read();
    if (before !== this.written) return this.held;
    this.held = kept;
    return kept;
  }

  private async read(): Promise<TokenPair | null> {
    await afterInstallCheck();
    // A keystore that cannot be read just now holds no session for this start, rather than a start that never ends. What it
    // holds stays there for the next.
    const raw = await SecureStore.getItemAsync(KEY).catch(() => null);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as TokenPair;
    } catch {
      await SecureStore.deleteItemAsync(KEY);
      return null;
    }
  }

  async set(tokens: TokenPair): Promise<void> {
    await afterInstallCheck();
    await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
    this.written += 1;
    this.held = tokens;
  }

  async clear(): Promise<void> {
    await afterInstallCheck();
    this.written += 1;
    this.held = null;
    await SecureStore.deleteItemAsync(KEY);
  }
}

/**
 * Web fallback: browsers have no Keychain and expo-secure-store throws on web; localStorage carries the usual web
 * session-token threat model for this secondary target.
 */
export class WebTokenStorage implements TokenStorage {
  async get(): Promise<TokenPair | null> {
    try {
      const raw = globalThis.localStorage?.getItem(KEY);
      return raw ? (JSON.parse(raw) as TokenPair) : null;
    } catch {
      return null;
    }
  }

  async set(tokens: TokenPair): Promise<void> {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(tokens));
  }

  async clear(): Promise<void> {
    globalThis.localStorage?.removeItem(KEY);
  }
}

export function createTokenStorage(): TokenStorage {
  return Platform.OS === 'web' ? new WebTokenStorage() : new SecureTokenStorage();
}

/** Where sign-outs the server has not heard wait (api/types.ts): beside the tokens, in the keystore on a phone. */
export function createPendingLogouts(): PendingLogouts {
  if (Platform.OS === 'web') {
    return pendingLogoutsIn({
      get: async () => globalThis.localStorage?.getItem(PENDING_LOGOUT_KEY) ?? null,
      set: async (value) => (value === null ? globalThis.localStorage?.removeItem(PENDING_LOGOUT_KEY) : globalThis.localStorage?.setItem(PENDING_LOGOUT_KEY, value)),
    });
  }
  return pendingLogoutsIn({
    get: () => SecureStore.getItemAsync(PENDING_LOGOUT_KEY),
    set: (value) => (value === null ? SecureStore.deleteItemAsync(PENDING_LOGOUT_KEY) : SecureStore.setItemAsync(PENDING_LOGOUT_KEY, value)),
  });
}

/**
 * Where this install's device id is kept (auth/deviceId.ts): the keystore on a phone, localStorage on the web. Either
 * may throw; the caller falls back to an id held in memory.
 */
export function createDeviceIdStore(): DeviceIdStore {
  if (Platform.OS === 'web') {
    return {
      get: async () => globalThis.localStorage?.getItem(DEVICE_KEY) ?? null,
      set: async (id) => globalThis.localStorage?.setItem(DEVICE_KEY, id),
    };
  }
  return {
    get: () => afterInstallCheck().then(() => SecureStore.getItemAsync(DEVICE_KEY)),
    set: (id) => afterInstallCheck().then(() => SecureStore.setItemAsync(DEVICE_KEY, id)),
  };
}
