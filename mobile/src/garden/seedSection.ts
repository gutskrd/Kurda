import { useCallback, useEffect, useState } from 'react';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/**
 * The seed shop's section chosen last on this phone, to open on the next time. Best effort: a store that fails reads
 * as nothing chosen, and the stall opens on its first section.
 */

export const SEED_SECTION_KEY = 'hevalo_seed_section_v1';

export function useSeedSection(store: DeviceStore = deviceStore): { ready: boolean; remembered: string | null; remember: (section: string) => void } {
  const [read, setRead] = useState<{ value: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    void store.get(SEED_SECTION_KEY).then((value) => {
      if (live) setRead({ value });
    });
    return () => {
      live = false;
    };
  }, [store]);
  const remember = useCallback((section: string) => void store.set(SEED_SECTION_KEY, section), [store]);
  return { ready: read !== null, remembered: read?.value ?? null, remember };
}
