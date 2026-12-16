import { AGE_STOP_DAYS, DAY_MS } from '@kurda/shared';

/**
 * Remembers in this browser for AGE_STOP_DAYS that sign-up stopped on age, so a reload, a new tab or a return next week
 * keeps the explanation rather than offering an empty form to retry with another year. A stop older than that is
 * forgotten, so a different person later is asked afresh; without storage the stop lasts as long as the page. Apart
 * from the AgeStop page, so the birthday prompt every page can show does not bring that page's code with it.
 */
const STOP_KEY = 'hevalo.ageStop';

export type AgeStopKind = 'refused' | 'closed';

export function rememberAgeStop(kind: AgeStopKind, now: number = Date.now()): void {
  try {
    localStorage.setItem(STOP_KEY, JSON.stringify({ kind, at: now }));
  } catch {
    // Private mode or storage disabled: the in-page state is enough.
  }
}

export function ageStopRemembered(now: number = Date.now()): AgeStopKind | null {
  try {
    const raw = localStorage.getItem(STOP_KEY);
    const stop = raw ? (JSON.parse(raw) as { kind?: unknown; at?: unknown }) : null;
    if (!stop || (stop.kind !== 'refused' && stop.kind !== 'closed') || typeof stop.at !== 'number') return null;
    if (now - stop.at >= AGE_STOP_DAYS * DAY_MS) {
      localStorage.removeItem(STOP_KEY);
      return null;
    }
    return stop.kind;
  } catch {
    return null;
  }
}
