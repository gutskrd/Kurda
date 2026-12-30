import { API_URL } from './config';

/**
 * Hevalo was once used in the browser too, and a browser that was signed in then still holds that session, its drafts
 * and its settings. They are cleared on the first visit since, and the session is ended on the server as well.
 */

/** What the site itself still keeps: the language, what a visitor told the front page (landing/visitor.ts), and its last reload (lib/staleBuild.ts). */
const KEPT = new Set(['hevalo_locale', 'mykurda_locale', 'hevalo_front_visitor', 'hevalo_in_app', 'hevalo_reloaded_at']);
const OURS = /^(hevalo|mykurda)/;

function clear(store: Storage): string | null {
  const session = store.getItem('hevalo_tokens') ?? store.getItem('mykurda_tokens');
  for (const key of Object.keys(store)) if (OURS.test(key) && !KEPT.has(key)) store.removeItem(key);
  return session;
}

/** Best effort: a browser that blocks storage held nothing, and offline the session runs out by itself. */
export function forgetOldSession(): void {
  try {
    const held = [clear(localStorage), clear(sessionStorage)].find(Boolean);
    const refreshToken = held ? (JSON.parse(held) as { refreshToken?: unknown }).refreshToken : null;
    if (typeof refreshToken !== 'string') return;
    void fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Nothing readable to forget.
  }
}
