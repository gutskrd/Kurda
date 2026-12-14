import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { gardenLight, type GardenLight, type GardenThemeKey } from '@kurda/shared';
import { onBackFromBackground } from '../net/backFromBackground';

/** How often the light looks at the clock again; it turns slowly enough that a step this size never shows. */
const LIGHT_EVERY_MS = 2 * 60_000;

/** The garden's light on this phone's clock, turning with the day while the garden stays open and caught up on return. */
export function useGardenLight(theme: GardenThemeKey): GardenLight | null {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), LIGHT_EVERY_MS);
    const stop = onBackFromBackground(AppState, () => setNow(new Date()));
    return () => {
      clearInterval(timer);
      stop();
    };
  }, []);
  return useMemo(() => gardenLight(now, theme), [now, theme]);
}
