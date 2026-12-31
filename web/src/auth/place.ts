import { asksSubdivision, PLACE_PATH } from '@kurda/shared';
import type { ApiClient } from '../lib/api';
import type { SessionUser } from '../lib/types';

/**
 * Where a country rule names states (shared/src/country-rules.ts), the server's edge does not say which state a visit
 * comes from, so the app asks the website's own edge (worker.ts) and passes the answer on. Only an account in such a
 * country asks, and the server keeps a state only when a rule names it.
 */

/** The state the website's edge places this visit in: a code, null for none, or undefined when it could not say. */
export async function askPlace(): Promise<string | null | undefined> {
  try {
    const res = await fetch(PLACE_PATH, { cache: 'no-store', headers: { accept: 'application/json' } });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { subdivision?: unknown };
    return typeof body.subdivision === 'string' || body.subdivision === null ? body.subdivision : undefined;
  } catch {
    // a development server answers the page here, and a dropped connection says nothing either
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
