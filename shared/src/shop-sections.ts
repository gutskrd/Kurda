/**
 * The Shop's sections, the same in both apps: the offers first, then one section per kind of item on sale, then your
 * bird and garden; and beside the Shop, what is yours. Also which items are new to this device since the Shop was last
 * opened, for the dot on a section. Each app keeps only the words, the drawing and where the seen list is stored.
 */
import { categoriesIn, itemCategory, type FilterableItem, type ItemCategory } from './shop-items.js';

/** The two halves of the Shop: what is for sale, and what is yours (gifts, the vault, your items). */
export const SHOP_VIEWS = ['shop', 'yours'] as const;
export type ShopView = (typeof SHOP_VIEWS)[number];

export type ShopSection = 'offers' | ItemCategory | 'birdGarden';

export const isShopView = (value: unknown): value is ShopView => typeof value === 'string' && (SHOP_VIEWS as readonly string[]).includes(value);

/**
 * The sections a catalogue shows, in order: the offers when there are any, each kind it holds in the kinds' own order,
 * then your bird and garden, which are always there.
 */
export function shopSections(items: readonly FilterableItem[], hasOffers: boolean): ShopSection[] {
  return [...(hasOffers ? (['offers'] as const) : []), ...categoriesIn(items), 'birdGarden'];
}

/**
 * The section to open: the one asked for (a link, or the last one chosen) when the Shop has it, else the first. An old
 * link's `?kind=` names a kind, which is a section of its own now, so it lands there.
 */
export function pickShopSection(wanted: string | null | undefined, sections: readonly ShopSection[]): ShopSection {
  return wanted && (sections as readonly string[]).includes(wanted) ? (wanted as ShopSection) : (sections[0] ?? 'birdGarden');
}

/** The most item ids a device remembers as seen; the Shop sells far fewer, so this only guards the store. */
export const SHOP_SEEN_MOST = 2000;

/**
 * Items new to this device, by kind: on sale now and not in what it saw before. With nothing remembered yet (a first
 * visit, or a store that cannot be read) nothing is new, so a first Shop is not covered in dots.
 */
export function unseenByKind(items: readonly { sku: string; category: string }[], seen: ReadonlySet<string> | null): Partial<Record<ItemCategory, string[]>> {
  const out: Partial<Record<ItemCategory, string[]>> = {};
  if (seen === null) return out;
  for (const item of items) {
    if (seen.has(item.sku)) continue;
    const kind = itemCategory(item.category);
    (out[kind] ??= []).push(item.sku);
  }
  return out;
}

/**
 * The seen list after a section was looked at: what it saw before and the skus shown now, newest last and capped, so a
 * long-lived device forgets the oldest first.
 */
export function withSeen(seen: readonly string[] | null, shown: readonly string[]): string[] {
  const kept = new Set(seen ?? []);
  for (const sku of shown) {
    kept.delete(sku);
    kept.add(sku);
  }
  const all = [...kept];
  return all.length > SHOP_SEEN_MOST ? all.slice(all.length - SHOP_SEEN_MOST) : all;
}

/** A seen list read back from a device's store: only strings, anything else read as nothing remembered. */
export function readSeen(raw: string | null | undefined): string[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(-SHOP_SEEN_MOST) : null;
  } catch {
    return null;
  }
}
