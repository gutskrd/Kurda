import { isAppLocale, type AppLocale } from '@kurda/shared';

/**
 * Whether this tab is showing pages the phone app opened over itself (mobile/src/legal/links.tsx marks them `?in=app`,
 * with the app's language as `l`). Such a tab leaves out what only a website visitor needs, such as the apps still to
 * come to the stores, and reads in the app's language. Remembered for the tab, so the pages reached from the first one
 * keep that view after a reload; this module's own copy covers a browser whose storage is blocked.
 */
const KEY = 'hevalo_in_app';
/** What the tab remembers when the app named no language of its own. */
const NO_LANGUAGE = 'app';

let seen: string | null = null;

/** The remembered mark: the app's language, `NO_LANGUAGE`, or null for a visit the app did not open. */
function mark(): string | null {
  if (typeof window === 'undefined') return null;
  const query = new URLSearchParams(window.location.search);
  if (query.get('in') === 'app') {
    const language = query.get('l');
    seen = isAppLocale(language) ? language : NO_LANGUAGE;
    try {
      sessionStorage.setItem(KEY, seen);
    } catch {
      // Storage can be blocked; `seen` still covers the pages reached without a reload.
    }
    return seen;
  }
  if (seen) return seen;
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Whether the phone app opened this tab. */
export function openedInApp(): boolean {
  return mark() !== null;
}

/** The app's language, when the phone app opened this tab and named one. */
export function appLocale(): AppLocale | null {
  const value = mark();
  return isAppLocale(value) ? value : null;
}
