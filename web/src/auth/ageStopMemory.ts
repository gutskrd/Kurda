import { AGE_STOP_DAYS, DAY_MS, MIN_SIGNUP_AGE, type SignupRefusal } from '@kurda/shared';

/**
 * Remembers in this browser for AGE_STOP_DAYS that sign-up stopped on age, so a reload, a new tab or a return next week
 * keeps the explanation rather than offering an empty form to retry with another year. A stop older than that is
 * forgotten, so a different person later is asked afresh; without storage the stop lasts as long as the page. Apart
 * from the AgeStop page, so the birthday prompt every page can show does not bring that page's code with it.
 */
const STOP_KEY = 'hevalo.ageStop';

export type AgeStopKind = 'refused' | 'closed';

/** The line most places draw: 13, with a parent's child profile below it. */
const PLAIN_LINE: SignupRefusal = { minimumAge: MIN_SIGNUP_AGE, parentMakes: true };
/** The line of the stop made in this page, for a browser that keeps nothing. */
let lastLine: SignupRefusal | null = null;

/** `line` is the age the refusal named, which some countries set above 13 (shared/src/country-rules.ts). */
export function rememberAgeStop(kind: AgeStopKind, now: number = Date.now(), line: SignupRefusal = PLAIN_LINE): void {
  lastLine = line;
  try {
    localStorage.setItem(STOP_KEY, JSON.stringify({ kind, at: now, minimumAge: line.minimumAge, parentMakes: line.parentMakes }));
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

/** The age line of the stop remembered, so the page names the age that applied; the plain line when none was kept. */
export function ageStopLine(): SignupRefusal {
  if (lastLine) return lastLine;
  try {
    const raw = localStorage.getItem(STOP_KEY);
    const stop = raw ? (JSON.parse(raw) as { minimumAge?: unknown; parentMakes?: unknown }) : null;
    const age = stop?.minimumAge;
    if (typeof age !== 'number' || !Number.isInteger(age) || age <= MIN_SIGNUP_AGE || age > 21) return PLAIN_LINE;
    return { minimumAge: age, parentMakes: stop?.parentMakes !== false };
  } catch {
    return PLAIN_LINE;
  }
}
