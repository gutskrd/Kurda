/**
 * The garden's light through the learner's own day: a colour the painting is multiplied by, rosy at dawn, warm in the
 * evening and blue at night, so it darkens and tints while keeping its depth, and the lamps and the village fire that
 * glow as it darkens. Looks that bring their own night keep it.
 */
import { BUILD_STONES } from './garden-asks.js';
import { GARDEN_PLACES_LAID, gardenBuildsLaid, gardenPlacesLaid, type GardenBox } from './garden-scene.js';
import type { NewrozStage } from './garden-festival.js';
import type { GardenThemeKey } from './garden-themes.js';

export type GardenDaypart = 'dawn' | 'day' | 'evening' | 'dusk' | 'night';

export interface GardenLight {
  part: GardenDaypart;
  /** the colour the painting is multiplied by, as #rrggbb, at `alpha`; none at all in the plain light of day */
  color: string;
  alpha: number;
  /** how brightly windows and fires glow, from 0 by day to 1 at night */
  glow: number;
}

/** The light at each turn of the day, by minutes after the learner's midnight; between two, it passes from one to the next. */
const TURNS: ReadonlyArray<readonly [number, GardenLight]> = [
  [0, { part: 'night', color: '#17386f', alpha: 0.66, glow: 1 }],
  [5 * 60, { part: 'night', color: '#17386f', alpha: 0.66, glow: 1 }],
  [6 * 60 + 15, { part: 'dawn', color: '#ff8f7a', alpha: 0.26, glow: 0.3 }],
  [7 * 60 + 45, { part: 'day', color: '#ffffff', alpha: 0, glow: 0 }],
  [17 * 60, { part: 'day', color: '#ffffff', alpha: 0, glow: 0 }],
  [18 * 60 + 30, { part: 'evening', color: '#ff9a3a', alpha: 0.32, glow: 0.35 }],
  [19 * 60 + 45, { part: 'dusk', color: '#4f6d96', alpha: 0.44, glow: 0.75 }],
  [21 * 60, { part: 'night', color: '#17386f', alpha: 0.66, glow: 1 }],
  [24 * 60, { part: 'night', color: '#17386f', alpha: 0.66, glow: 1 }],
];

/** Looks painted with a light of their own, which the day leaves as they are. */
const OWN_LIGHT: ReadonlySet<GardenThemeKey> = new Set<GardenThemeKey>(['night', 'volcano']);

const channels = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const hex = (c: readonly number[]): string => `#${c.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('')}`;
const round = (n: number): number => Math.round(n * 1000) / 1000;

/** The light `minutes` after midnight. Colours pass over by how much of them is laid on, so a wash never flashes white on its way in. */
export function gardenLightAt(minutes: number): GardenLight {
  const m = ((minutes % 1440) + 1440) % 1440;
  let i = 0;
  while (i < TURNS.length - 2 && TURNS[i + 1]![0] <= m) i++;
  const [fromAt, from] = TURNS[i]!;
  const [toAt, to] = TURNS[i + 1]!;
  const t = toAt === fromAt ? 0 : (m - fromAt) / (toAt - fromAt);
  const alpha = from.alpha + (to.alpha - from.alpha) * t;
  const [a, b] = [channels(from.color), channels(to.color)];
  const color = alpha === 0 ? to.color : hex(a.map((c, k) => (c * from.alpha * (1 - t) + b[k]! * to.alpha * t) / alpha));
  return { part: t < 0.5 ? from.part : to.part, color, alpha: round(alpha), glow: round(from.glow + (to.glow - from.glow) * t) };
}

/** The garden's light at `now` on the learner's own clock, or null for a look that keeps its own. */
export function gardenLight(now: Date, theme: GardenThemeKey = 'default'): GardenLight | null {
  if (OWN_LIGHT.has(theme)) return null;
  return gardenLightAt(now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60);
}

/** A colour seen in the light, as the painting is: multiplied by the light's colour, as much as it is laid on. */
export function litColor(color: string, light: GardenLight | null): string {
  if (!light || light.alpha === 0) return color;
  const [base, wash] = [channels(color), channels(light.color)];
  return hex(base.map((c, k) => c * (1 - light.alpha + (light.alpha * wash[k]!) / 255)));
}

/** A glow on the scene, in its units: where, how far it reaches, and how bright at the full of night. */
export interface GardenLamp {
  x: number;
  y: number;
  r: number;
  strength: number;
}

/** Where the hut's window and the lantern by its door are painted, as shares of the hut's picture. */
const HUT_LAMPS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.71, 0.73, 26, 0.85],
  [0.335, 0.7, 18, 0.7],
];

/** Where the fire shows in the oven's mouth, as shares of the oven's picture. */
const OVEN_LAMP: readonly [number, number, number, number] = [0.5, 0.5, 30, 0.8];

/** The lamps on the meadow: the hut's window and lantern, the village fire while it burns, a glowing fire less, and the oven while it bakes. */
export function gardenLamps(fire: NewrozStage | null = null, baking = false): readonly GardenLamp[] {
  const laid = fire === null ? GARDEN_PLACES_LAID : gardenPlacesLaid(fire);
  const lamps: GardenLamp[] = [];
  for (const spot of laid) {
    const { left, top, width, height } = spot.box;
    if (spot.place === 'hut') for (const [fx, fy, r, strength] of HUT_LAMPS) lamps.push({ x: left + width * fx, y: top + height * fy, r, strength });
    if (spot.place === 'fire' && fire !== 0) lamps.push({ x: left + width * 0.5, y: top + height * 0.78, r: fire === 1 ? 92 : 58, strength: fire === 1 ? 1 : 0.75 });
  }
  const oven = baking ? gardenBuildsLaid(BUILD_STONES.oven).find((p) => p.place === 'oven') : undefined;
  if (oven) {
    const [fx, fy, r, strength] = OVEN_LAMP;
    lamps.push({ x: oven.box.left + oven.box.width * fx, y: oven.box.top + oven.box.height * fy, r, strength });
  }
  return lamps;
}

/** Where the lamps' light reaches on the meadow, or null with none lit: as large as a phone's drawing of them has to be. */
export function gardenLampLight(lamps: readonly GardenLamp[]): GardenBox | null {
  if (lamps.length === 0) return null;
  const left = Math.min(...lamps.map((l) => l.x - l.r));
  const top = Math.min(...lamps.map((l) => l.y - l.r));
  return { left, top, width: Math.max(...lamps.map((l) => l.x + l.r)) - left, height: Math.max(...lamps.map((l) => l.y + l.r)) - top };
}
