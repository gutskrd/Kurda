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
  /** the colour at the top of its painted sky, which fills any edge the painting leaves */
  sky: string;
  /** the middle colour of its painted clouds, which carries on under them where a page is taller than the painting */
  clouds: string;
}

/** Seasons cost about two weeks of a daily learner's gems, styles a little more, and diamond most. */
export const GARDEN_THEME_KINDS: Readonly<Record<GardenThemeKey, GardenTheme>> = {
  default: { family: null, gewher: 0, drift: null, sky: '#1592c3', clouds: '#e1eaef' },
  spring: { family: 'season', gewher: 1000, drift: 'petals', sky: '#2a9fd0', clouds: '#e1eaef' },
  autumn: { family: 'season', gewher: 1000, drift: 'leaves', sky: '#2f88b8', clouds: '#e1eaef' },
  winter: { family: 'season', gewher: 1000, drift: 'snow', sky: '#5f95c2', clouds: '#e1eaef' },
  candy: { family: 'style', gewher: 1500, drift: 'sugar', sky: '#8cc2ec', clouds: '#f1eef8' },
  volcano: { family: 'style', gewher: 1500, drift: 'embers', sky: '#25101f', clouds: '#b6795f' },
  night: { family: 'style', gewher: 1500, drift: 'fireflies', sky: '#0a1230', clouds: '#8b9abb' },
  diamond: { family: 'style', gewher: 2000, drift: 'glints', sky: '#4a5cb4', clouds: '#e1eaef' },
};

/** What a look costs in Zêr instead of gems, as decorations do (`zerForGems`), or null for the default, which is never sold. */
export const themeZerPrice = (key: GardenThemeKey): number | null => (key === 'default' ? null : zerForGems(GARDEN_THEME_KINDS[key].gewher));
