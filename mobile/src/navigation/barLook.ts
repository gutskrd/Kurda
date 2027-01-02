import { useEffect } from 'react';
import { front } from '../../modules/hevalo-front';
import type { TabName } from './tabs';

/** What a page is where the tab bar lies over it. */
export type Ground = 'light' | 'dark';

/** The tabs whose page is lighter or darker than the app there, as each last said, and the tab in front. */
const grounds = new Map<TabName, Ground>();
let inFront: TabName | null = null;

function dress(): void {
  if (inFront) void front?.dressBarAsync(grounds.get(inFront) ?? null);
}

/** Told by the tabs as one of them comes to the front, and as a new bar is laid out. */
export function noteTabInFront(tab: TabName): void {
  inFront = tab;
  dress();
}

/**
 * Says how light a tab's page is under the tab bar, or null while it is as the app is. An iPhone's glass keeps the look it is
 * told from iOS 27 on, so over a white page in a dark app its white words would be lost.
 */
export function useGroundUnderBar(tab: TabName | null, ground: Ground | null): void {
  useEffect(() => {
    if (!tab || (grounds.get(tab) ?? null) === ground) return;
    if (ground) grounds.set(tab, ground);
    else grounds.delete(tab);
    if (tab === inFront) dress();
  }, [tab, ground]);
}
