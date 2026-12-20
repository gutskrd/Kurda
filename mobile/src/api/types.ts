import type { PictureRejection } from '@kurda/shared';

/** Every API call returns a result — screens never try/catch fetch. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

export interface ApiError {
  kind: 'network' | 'unauthorized' | 'rate_limited' | 'client' | 'server';
  /** Envelope code from the server (VALIDATION_ERROR, EMAIL_TAKEN, ...). */
  code?: string;
  message: string;
  /** Present on rate_limited results (from Retry-After). */
  retryAfterSec?: number;
  requestId?: string;
  status?: number;
  /**
   * The envelope's `details`. Refusals that say until when carry them, 403 MUTED (shared `MutedErrorDetails`) and
   * 403 ACCOUNT_SUSPENDED (`SuspendedErrorDetails`), and a calm answer needs them (see `reports/sendErrors.ts`).
   */
  details?: unknown;
  /** A picture refused at upload (422 `PictureRejection`): why, and whether a person can be asked to look again. */
  rejection?: PictureRejection;
  /** Which rule a refused post broke, beside its code (422 POLL_INVALID's `problem`). */
  problem?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** Token storage. The app uses expo-secure-store (Keychain / Keystore); MemoryTokenStorage backs tests and development. */
export interface TokenStorage {
  get(): Promise<TokenPair | null>;
  set(tokens: TokenPair): Promise<void>;
  clear(): Promise<void>;
}

export class MemoryTokenStorage implements TokenStorage {
  private tokens: TokenPair | null = null;

  async get(): Promise<TokenPair | null> {
    return this.tokens;
  }
  async set(tokens: TokenPair): Promise<void> {
    this.tokens = tokens;
  }
  async clear(): Promise<void> {
    this.tokens = null;
  }
}

/**
 * Sign-outs the server has not yet heard, kept beside the tokens until it does (ApiClient `endSession`). A session
 * signed out offline would otherwise stay open on the server, with its pushes still reaching this phone.
 */
export interface PendingLogouts {
  list(): Promise<string[]>;
  add(refreshToken: string): Promise<void>;
  remove(refreshToken: string): Promise<void>;
}

/** The most sign-outs kept waiting; older ones end with their tokens' own lifetime. */
export const PENDING_LOGOUTS_MAX = 5;

/** Sign-outs waiting for the server, kept in a string the platform stores (keystore or localStorage). */
export function pendingLogoutsIn(store: { get(): Promise<string | null>; set(value: string | null): Promise<void> }): PendingLogouts {
  const read = async (): Promise<string[]> => {
    try {
      const list: unknown = JSON.parse((await store.get()) ?? '[]');
      return Array.isArray(list) ? list.filter((t): t is string => typeof t === 'string') : [];
    } catch {
      return [];
    }
  };
  return {
    list: read,
    add: async (token) => {
      const next = [...(await read()).filter((t) => t !== token), token].slice(-PENDING_LOGOUTS_MAX);
      await store.set(JSON.stringify(next));
    },
    remove: async (token) => {
      const next = (await read()).filter((t) => t !== token);
      await store.set(next.length > 0 ? JSON.stringify(next) : null);
    },
  };
}

/** In memory, for tests and development. */
export function memoryPendingLogouts(): PendingLogouts {
  let value: string | null = null;
  return pendingLogoutsIn({ get: async () => value, set: async (next) => void (value = next) });
}
