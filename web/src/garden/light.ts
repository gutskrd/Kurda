import { useEffect, useMemo, useState } from 'react';
import { gardenLight, type GardenLight, type GardenThemeKey } from '@kurda/shared';

/** How often the light looks at the clock again; it turns slowly enough that a step this size never shows. */
const LIGHT_EVERY_MS = 2 * 60_000;

/** The garden's light on this device's clock, turning with the day while the garden stays open. */
export function useGardenLight(theme: GardenThemeKey): GardenLight | null {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), LIGHT_EVERY_MS);
    return () => window.clearInterval(timer);
  }, []);
  return useMemo(() => gardenLight(now, theme), [now, theme]);
}
