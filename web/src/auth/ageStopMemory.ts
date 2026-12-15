/**
 * Remembers for this browser session that sign-up stopped on age, so a reload or Back keeps the explanation rather
 * than offering an empty form to retry with another year. Session storage, so a different person tomorrow is asked
 * afresh; without storage the stop lasts as long as the page. Apart from the AgeStop page, so the birthday prompt
 * every page can show does not bring that page's code with it.
 */
const STOP_KEY = 'hevalo.ageStop';

export type AgeStopKind = 'refused' | 'closed';

export function rememberAgeStop(kind: AgeStopKind): void {
  try {
    sessionStorage.setItem(STOP_KEY, kind);
  } catch {
    // Private mode or storage disabled: the in-page state is enough.
  }
}

export function ageStopRemembered(): AgeStopKind | null {
  try {
    const kind = sessionStorage.getItem(STOP_KEY);
    return kind === 'refused' || kind === 'closed' ? kind : null;
  } catch {
    return null;
  }
}
