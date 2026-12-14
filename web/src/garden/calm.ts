import { useSyncExternalStore } from 'react';
import { prefersReducedMotion } from '../lib/motion';

/**
 * Settings → Calm garden: whether the garden keeps still on this device, as it does for a device asking for less motion.
 * Nothing drifts or falls over it, its fire and its signs hold still, and the bee and the sparrow only fade in and out
 * where they sit; what the learner does still answers as before.
 * Off by default and kept per device, stored only when turned on.
 */
const KEY = 'hevalo_garden_motion';
const listeners = new Set<() => void>();
/** The choice held for the page, for a browser without storage. */
let held = false;

export function calmGarden(): boolean {
  try {
    return localStorage.getItem(KEY) === 'off';
  } catch {
    return held;
  }
}

export function setCalmGarden(calm: boolean): void {
  held = calm;
  try {
    if (calm) localStorage.setItem(KEY, 'off');
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing without storage: the choice lasts as long as the page.
  }
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** The switch as it stands, kept current when it changes elsewhere on the page. */
export function useCalmGarden(): boolean {
  return useSyncExternalStore(subscribe, calmGarden, () => false);
}

/** Whether the garden keeps still: asked for here, or by the device. */
export function useGardenStill(): boolean {
  return useCalmGarden() || prefersReducedMotion();
}
