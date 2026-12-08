/**
 * A tab opened before a release asks for page code the new release has replaced, and the fetch fails for good. One
 * reload brings the new build; the guard keeps a failure that a reload cannot fix from looping.
 */

/** Whether an error is a page's code failing to arrive, as each browser words it. */
export function isStaleBuild(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(message);
}

const KEY = 'hevalo_reloaded_at';
/** A second failure this soon after a reload is not a stale tab, so it is shown rather than reloaded again. */
const QUIET_MS = 60_000;

/** Reloads the page once for a new release; false when offline or just reloaded, so the caller shows the error instead. */
export function reloadForNewBuild(now: number = Date.now()): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (now - last < QUIET_MS) return false;
    sessionStorage.setItem(KEY, String(now));
  } catch {
    // Without storage there is no guard, so nothing reloads by itself.
    return false;
  }
  window.location.reload();
  return true;
}
