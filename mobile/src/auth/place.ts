import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { asksSubdivision, PLACE_PATH } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { SITE_URL } from '../api/env';
import type { SessionUser } from './AuthContext';
import { useNewest } from '../theme/useNewest';

/**
 * Where a country rule names states (shared/src/country-rules.ts), the server's edge does not say which state the phone
 * is in, so the app asks the website's edge (web/src/worker.ts) and passes the answer on. Only an account in such a
 * country asks, and the server keeps a state only when a rule names it.
 */

/** How long a state stays fresh before coming back to the app asks again: a trip can cross a state line. */
const RECHECK_MS = 3_600_000;

/** The state the website's edge places this phone in: a code, null for none, or undefined when it could not say. */
export async function askPlace(): Promise<string | null | undefined> {
  try {
    const res = await fetch(`${SITE_URL}${PLACE_PATH}`, { headers: { accept: 'application/json', 'cache-control': 'no-store' } });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { subdivision?: unknown };
    return typeof body.subdivision === 'string' || body.subdivision === null ? body.subdivision : undefined;
  } catch {
    return undefined;
  }
}

/** The account as the server has it after hearing the state, or null when there was nothing to tell it. */
export async function reportPlace(client: ApiClient, user: SessionUser, ask: () => Promise<string | null | undefined> = askPlace): Promise<SessionUser | null> {
  if (!asksSubdivision(user.here?.country)) return null;
  const subdivision = await ask();
  if (subdivision === undefined || subdivision === (user.here?.subdivision ?? null)) return null;
  const res = await client.put<{ user: SessionUser }>('/me/place', { subdivision });
  return res.ok ? res.data.user : null;
}

/** Asks on signing in, and again on coming back to the app once the last answer is an hour old. */
export function usePlaceReport(client: ApiClient, signedIn: boolean, user: SessionUser | null, show: (next: SessionUser) => void): void {
  const latest = useRef(user);
  useNewest(latest, user);
  const country = user?.here?.country ?? null;
  useEffect(() => {
    if (!signedIn || !asksSubdivision(country)) return;
    let live = true;
    let askedAt = 0;
    const check = (): void => {
      const current = latest.current;
      if (!current || Date.now() - askedAt < RECHECK_MS) return;
      askedAt = Date.now();
      void reportPlace(client, current).then((next) => {
        if (live && next) show(next);
      });
    };
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [client, signedIn, country, show]);
}
