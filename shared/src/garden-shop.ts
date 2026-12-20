/**
 * Hamo's seed shop in sections, the same in both apps: crops that gather gems, flowers, trees, decorations, keepsakes and
 * potions. Each section lists what is on the stall now and, through the first week, what opens with more learning days.
 */
import { GARDEN_KEYS, GARDEN_KINDS, gardenUse, type GardenKey } from './garden.js';
import { soldOn } from './garden-festival.js';
import { GARDEN_WEEK, GARDEN_WEEK_DAYS, onShelf } from './garden-week.js';

export const SEED_SHOP_SECTIONS = ['crops', 'flowers', 'trees', 'decor', 'keepsakes', 'potions'] as const;
export type SeedShopSection = (typeof SEED_SHOP_SECTIONS)[number];
type KindSection = Exclude<SeedShopSection, 'potions'>;

export const isSeedShopSection = (value: unknown): value is SeedShopSection => typeof value === 'string' && (SEED_SHOP_SECTIONS as readonly string[]).includes(value);

/** Where a kind is sold: anything that gathers gems is a crop, whatever it is; the rest go by family. */
export function seedSectionOf(key: GardenKey): KindSection {
  const family = GARDEN_KINDS[key].family;
  if (family === 'keepsake') return 'keepsakes';
  if (gardenUse(key) === 'harvest') return 'crops';
  if (family === 'flower') return 'flowers';
  if (family === 'tree' || family === 'rare' || family === 'fruit') return 'trees';
  return 'decor';
}

/** What the stall knows about the learner: learning days so far, today's date for seasonal pieces, and whether Zêr may pay. */
export interface SeedShopFor {
  days: number | undefined;
  today: string | undefined;
  zerBuys: boolean;
  /** A child's profile, whose lessons have no hearts (lesson-hearts.ts), so potions are of no use to it. */
  child?: boolean;
}

export interface SeedShelf {
  /** On the stall now. */
  open: GardenKey[];
  /** Shown but closed until the first week of learning is done. */
  locked: GardenKey[];
}

/** A section's kinds in the catalogue's order. Seasonal pieces out of season are left out rather than shown as waiting. */
export function seedShelf(section: SeedShopSection, who: SeedShopFor): SeedShelf {
  const shelf: SeedShelf = { open: [], locked: [] };
  if (section === 'potions') return shelf;
  for (const key of GARDEN_KEYS) {
    if (seedSectionOf(key) !== section || !soldOn(key, who.today)) continue;
    // Rare trees are paid in Zêr alone, which only adults may spend.
    if (GARDEN_KINDS[key].family === 'rare' && !who.zerBuys) continue;
    // Keepsakes are earned, never bought, so the first week does not close them.
    if (section === 'keepsakes' || onShelf(key, who.days)) shelf.open.push(key);
    else shelf.locked.push(key);
  }
  return shelf;
}

/** The sections that hold something for this learner, in order; potions are always there. */
export function seedShopSections(who: SeedShopFor): SeedShopSection[] {
  return SEED_SHOP_SECTIONS.filter((section) => {
    if (section === 'potions') return who.child !== true;
    const shelf = seedShelf(section, who);
    return shelf.open.length + shelf.locked.length > 0;
  });
}

/** The section to open: the one asked for when it is there, else the first. */
export const pickSeedSection = (wanted: string | null | undefined, sections: readonly SeedShopSection[]): SeedShopSection =>
  isSeedShopSection(wanted) && sections.includes(wanted) ? wanted : (sections[0] ?? 'crops');

/** Learning days still to go before the whole stall opens; 0 once it is open. */
export const seedShopOpensIn = (days: number | undefined): number => Math.max(0, GARDEN_WEEK.shop - (days ?? GARDEN_WEEK_DAYS));
