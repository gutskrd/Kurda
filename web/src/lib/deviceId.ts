/**
 * This browser's device id, sent as `X-Device-Id` with account actions only (lib/api.ts `forAccount`). Sign-in
 * protection keys on it (api/src/auth/known-devices.ts): a known device keeps its own budget of failed attempts, and a
 * sign-in from a new one emails the owner. Someone who only reads the public pages is never given one.
 *
 * It is a random UUID kept in localStorage; where that fails it lasts for this tab. Earlier versions also kept a cookie
 * copy, which is read once to keep the device recognised and then removed. Send it only as a header, never in a URL or
 * a log.
 */
const KEY = 'hevalo_device_id';
/** The API's limit (api/src/auth/routes.ts `deviceIdOf`). */
const MAX = 200;

let current: string | null = null;

function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // randomUUID needs a secure context; getRandomValues does not. The id must not be guessable.
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function stored(): string | null {
  try {
    const value = localStorage.getItem(KEY);
    return value && value.length <= MAX ? value : null;
  } catch {
    return null;
  }
}

/** The old cookie copy, taken once and removed, so the site keeps no cookie. */
function takeOldCookie(): string | null {
  try {
    for (const part of document.cookie.split('; ')) {
      if (!part.startsWith(`${KEY}=`)) continue;
      document.cookie = `${KEY}=; Max-Age=0; Path=/`;
      const value = decodeURIComponent(part.slice(KEY.length + 1));
      return value && value.length <= MAX ? value : null;
    }
  } catch {
    // No cookies here, so there is nothing to take.
  }
  return null;
}

function keep(id: string): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Kept in memory for this tab.
  }
}

/** The id, made on first use and stable for the life of the tab. Call it only for an account action. */
export function deviceId(): string {
  if (current) return current;
  const old = takeOldCookie();
  current = stored() ?? old ?? newId();
  keep(current);
  return current;
}
