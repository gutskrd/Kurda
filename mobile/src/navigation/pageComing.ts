import { startTransition, useEffect, useState, useSyncExternalStore } from 'react';

/**
 * A page about to open over the tabs as they start: behind a tapped notification or a shared link, or a new account's
 * first lesson. Until it lies there the opening stays, the page comes without sliding in, and the tab under it is not
 * built. Somebody who taps "Baran wrote to you" wants Baran, not two seconds of Home first.
 */
let coming = false;
const listeners = new Set<() => void>();

function tell(next: boolean): void {
  if (coming === next) return;
  coming = next;
  for (const listener of [...listeners]) listener();
}

export const expectPage = (): void => tell(true);

/** The page lies there, or none could be opened after all. */
export const pageIsThere = (): void => tell(false);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const usePageComing = (): boolean => useSyncExternalStore(subscribe, () => coming);

/** How long a page lies over the tabs before the one under it is built, in ms: past what its own building takes. */
export const UNDER_MS = 1000;

/**
 * Whether the tab under a coming page is still to be built: once the page has lain there for a moment, in the pauses of
 * whatever else the phone does, or at once when somebody is back on the tabs or no page came.
 */
export function useTabToBuild(tabsInFront: boolean, expected = true): boolean {
  const waits = usePageComing();
  const [built, setBuilt] = useState(!waits || !expected);
  useEffect(() => {
    if (built || waits) return;
    if (tabsInFront) return setBuilt(true);
    const timer = setTimeout(() => startTransition(() => setBuilt(true)), UNDER_MS);
    return () => clearTimeout(timer);
  }, [built, tabsInFront, waits]);
  return !built;
}
