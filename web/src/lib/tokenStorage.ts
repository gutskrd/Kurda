import type { TokenPair } from './types';
import { readRenamed } from './renamedKey';

/**
 * Token persistence. "Remember me" picks localStorage (survives a restart) over sessionStorage (cleared with the tab).
 * Writes clear both stores so switching the choice leaves no stale copy. No security decision is made here.
 */
const KEY = 'hevalo_tokens';
/* The key's name before the rename; see `readRenamed`. */
const LEGACY_KEY = 'mykurda_tokens';

/*
 * Even reaching for a store throws when the browser blocks site data, so every access is guarded, and tokens no store
 * would take are kept here instead: the session then lasts as long as the page.
 */
let unstored: TokenPair | null = null;

export interface TokenStorage {
  get(): TokenPair | null;
  set(tokens: TokenPair): void;
  clear(): void;
  /** Keeps tokens a refresh just issued in the store the session already lives in; without it, `set` does. */
  renew?(tokens: TokenPair): void;
}

function readFrom(store: () => Storage): TokenPair | null {
  try {
    const raw = readRenamed(store(), KEY, LEGACY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TokenPair>;
    if (typeof parsed.accessToken === 'string' && typeof parsed.refreshToken === 'string') {
      return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    }
    return null;
  } catch {
    return null;
  }
}

function removeFrom(store: () => Storage): void {
  try {
    store().removeItem(KEY);
  } catch {
    // Blocked storage holds nothing to remove.
  }
}

const local = (): Storage => localStorage;
const tab = (): Storage => sessionStorage;

export function createTokenStorage(): TokenStorage {
  return {
    get() {
      // Tokens held in memory are newer than anything the stores refused; then a persistent session, then a tab-only one.
      return unstored ?? readFrom(local) ?? readFrom(tab);
    },
    set(tokens) {
      // Writes persist by default; persistTokens re-homes them.
      persistTokens(tokens, true);
    },
    clear() {
      unstored = null;
      removeFrom(local);
      removeFrom(tab);
    },
    renew(tokens) {
      persistTokens(tokens, readFrom(local) !== null);
    },
  };
}

/** Stores the tokens in the chosen store, right after sign-in, or in memory when the browser refuses both. */
export function persistTokens(tokens: TokenPair, remember: boolean): void {
  removeFrom(local);
  removeFrom(tab);
  try {
    (remember ? local : tab)().setItem(KEY, JSON.stringify(tokens));
    unstored = null;
  } catch {
    unstored = tokens;
  }
}
