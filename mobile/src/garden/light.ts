import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { contrastRatio, gardenLight, litColor, type GardenLight, type GardenThemeKey } from '@kurda/shared';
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

/** How much lighter the light is laid on where the screen cannot blend it. */
const UNBLENDED = 0.55;

/** How a layer of the light is laid on: multiplied, or added for a glow, where the screen can blend; plainly and lighter where not. */
export function lightOn(mode: 'multiply' | 'screen', strength: number): { opacity: number; mixBlendMode?: 'multiply' | 'screen' } {
  return BLENDS ? { opacity: strength, mixBlendMode: mode } : { opacity: strength * UNBLENDED };
}

/** A plain colour of the page as the painting beside it looks in the light, so the two meet without an edge. */
export function seenIn(color: string, light: GardenLight | null): string {
  if (!light || BLENDS) return litColor(color, light);
  const channel = (hex: string, at: number): number => parseInt(hex.slice(at, at + 2), 16);
  const a = light.alpha * UNBLENDED;
  return `#${[1, 3, 5].map((at) => Math.round(channel(color, at) * (1 - a) + channel(light.color, at) * a).toString(16).padStart(2, '0')).join('')}`;
}

/** The inks words over the painting are set in, and the least contrast at which large white words stay on a sky. */
const WHITE_INK = '#ffffff';
const DARK_INK = '#17242b';
const LARGE_WORDS = 3;

/** The ink for large words on a sky: white, as light as its clouds, unless the sky is too pale for it. */
export const skyInk = (sky: string): string => (contrastRatio(WHITE_INK, sky) >= LARGE_WORDS ? WHITE_INK : DARK_INK);
export const isLightInk = (ink: string): boolean => ink === WHITE_INK;
