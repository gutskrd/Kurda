import type { TokenStorage } from '../lib/tokenStorage';
import type { TokenPair } from '../lib/types';

/**
 * A visitor's guest session, for a first lesson before an account (try/GuestScope.tsx). It has its own key, so the
 * browser's account session is never touched until the guest claims an account and hands the session over. Kept in
 * local storage, since the server keeps an untouched guest for weeks (api/src/auth/guest.ts) and a reload should not
 * lose the lesson.
 */
const KEY = 'hevalo_guest';

function read(): TokenPair | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TokenPair>;
    return typeof parsed.accessToken === 'string' && typeof parsed.refreshToken === 'string'
      ? { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken }
      : null;
  } catch {
    return null;
  }
}

export const guestStorage: TokenStorage = {
  get: read,
  set(tokens) {
    try {
      localStorage.setItem(KEY, JSON.stringify(tokens));
    } catch {
      // Storage refused: the guest lasts as long as the page, which is enough for the lesson in front of them.
    }
  },
  clear() {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing was kept to forget.
    }
  },
};

/** Whether this browser has a guest's lesson to go back to, for the front page's way in. */
export function hasGuestSession(): boolean {
  return read() !== null;
}

/** The browser's time zone, so a guest's day, streak and goal turn over at their own midnight. */
export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}
