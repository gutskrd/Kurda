import { useCallback, useEffect, useRef, useState } from 'react';
import { readSeen, withSeen } from '@kurda/shared';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * What this phone remembers of the Shop between visits: the items it has already shown, so a section with new ones
 * wears a dot, and the section last chosen, to open on. Kept in the device store rather than the secure one, whose
 * values are too small for a list of items; a store that fails reads as nothing remembered.
 */

export const SHOP_SEEN_KEY = 'hevalo_shop_seen_v1';
export const SHOP_SECTION_KEY = 'hevalo_shop_section_v1';

export interface ShopMemory {
  /** False until the store has answered. */
  ready: boolean;
  /** The items seen before this visit, or null with nothing remembered (a first visit); it does not change during the visit. */
  seen: readonly string[] | null;
  /** The section chosen last, as stored; the screen checks it against the sections it has. */
  section: string | null;
  /** Adds what was just shown to the seen list. */
  markSeen: (skus: readonly string[]) => void;
  rememberSection: (section: string) => void;
}

export function useShopMemory(store: DeviceStore = deviceStore): ShopMemory {
  const [read, setRead] = useState<{ seen: string[] | null; section: string | null } | null>(null);
  // The list as it now stands, so marks made one after another build on each other.
  const latest = useRef<string[] | null>(null);

  useEffect(() => {
    let live = true;
    void Promise.all([store.get(SHOP_SEEN_KEY), store.get(SHOP_SECTION_KEY)]).then(([seen, section]) => {
      if (!live) return;
      latest.current = readSeen(seen);
      setRead({ seen: latest.current, section: section && section.length <= 40 ? section : null });
    });
    return () => {
      live = false;
    };
  }, [store]);

  const ready = read !== null;
  const markSeen = useCallback(
    (skus: readonly string[]) => {
      // Before the store has answered, a write would lose what it holds.
      if (!ready) return;
      const had = latest.current;
      if (had !== null && skus.every((sku) => had.includes(sku))) return;
      latest.current = withSeen(had, skus);
      void store.set(SHOP_SEEN_KEY, JSON.stringify(latest.current));
    },
    [ready, store],
  );
  const rememberSection = useCallback((section: string) => void store.set(SHOP_SECTION_KEY, section), [store]);

  return { ready, seen: read?.seen ?? null, section: read?.section ?? null, markSeen, rememberSection };
}
