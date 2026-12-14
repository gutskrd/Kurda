import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';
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

/** Android blends layers from version 10; before it the light is laid on plainly and lighter, so it never fogs the painting. */
const BLENDS = Platform.OS !== 'android' || (typeof Platform.Version === 'number' && Platform.Version >= 29);

/** How a layer of the light is laid on: multiplied, or added for a glow, where the screen can blend; plainly and lighter where not. */
export function lightOn(mode: 'multiply' | 'screen', strength: number): { opacity: number; mixBlendMode?: 'multiply' | 'screen' } {
  return BLENDS ? { opacity: strength, mixBlendMode: mode } : { opacity: strength * 0.55 };
}
