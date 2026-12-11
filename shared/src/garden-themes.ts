/**
 * The garden's looks: the green hill of summer every garden starts with, and seasons and styles bought with gems, or by
 * an adult with Zêr, that repaint the hill, its sky and its clouds and set something drifting over them. A look once
 * bought is kept, the learner switches between theirs whenever they like, and friends see the one chosen.
 */
import { zerForGems } from './garden.js';

export const GARDEN_THEMES = ['default', 'spring', 'autumn', 'winter', 'candy', 'volcano', 'night', 'diamond'] as const;
export type GardenThemeKey = (typeof GARDEN_THEMES)[number];

export function isGardenTheme(key: unknown): key is GardenThemeKey {
  return typeof key === 'string' && (GARDEN_THEMES as readonly string[]).includes(key);
}

/** What drifts over a look in the apps; nothing travels for a learner who asks for less motion. */
export type GardenDrift = 'petals' | 'leaves' | 'snow' | 'sugar' | 'embers' | 'fireflies' | 'glints';

export interface GardenTheme {
  /** a season of the year or a style of its own; the default is neither */
  family: 'season' | 'style' | null;
  /** its price in gems, 0 for the default every garden has */
  gewher: number;
  drift: GardenDrift | null;
}

/** Seasons cost about two weeks of a daily learner's gems, styles a little more, and diamond most. */
export const GARDEN_THEME_KINDS: Readonly<Record<GardenThemeKey, GardenTheme>> = {
  default: { family: null, gewher: 0, drift: null },
  spring: { family: 'season', gewher: 1000, drift: 'petals' },
  autumn: { family: 'season', gewher: 1000, drift: 'leaves' },
  winter: { family: 'season', gewher: 1000, drift: 'snow' },
  candy: { family: 'style', gewher: 1500, drift: 'sugar' },
  volcano: { family: 'style', gewher: 1500, drift: 'embers' },
  night: { family: 'style', gewher: 1500, drift: 'fireflies' },
  diamond: { family: 'style', gewher: 2000, drift: 'glints' },
};

/** What a look costs in Zêr instead of gems, a tenth as decorations are, or null for the default, which is never sold. */
export const themeZerPrice = (key: GardenThemeKey): number | null => (key === 'default' ? null : zerForGems(GARDEN_THEME_KINDS[key].gewher));
