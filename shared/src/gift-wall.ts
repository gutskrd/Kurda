/**
 * The gifts part of a profile's collection, shown as a wall: the gifts received on a shelf, the most precious first, with
 * who gave them, the person's top givers, their giver's seal and a ribbon when someone gave them Hevalo+. Pure, so both
 * apps put the shelf in the same order. It shows only what the server sends: a profile that keeps its detail, a giver a
 * viewer may not see, or stats left out simply leave their part of the wall empty.
 */
import { giverSealLevel, type CollectionGift, type CollectionPerson, type GiftStanding } from './collection.js';
import { giftOfSku } from './gift-catalogue.js';
import { GIFT_TIERS, giftTierFor, type GiftTier } from './gifts.js';
import { plusGiftForSku } from './plus.js';
import type { PlusGiftTerm } from './art/plus-gift.js';
import type { GiverSealLevel } from './art/giver-seal.js';

/** One kind of gift on the shelf, however many times it came. */
export interface GiftWallItem {
  sku: string;
  name: string;
  category: string;
  assetUrl: string | null;
  count: number;
  /** the newest time it came */
  lastAt: string;
  tier: GiftTier;
  /** a Hevalo+ pass, and for how long; absent for any other gift */
  plus?: PlusGiftTerm | null;
  /** its price in Zêr where known, which orders gifts of one tier */
  price?: number | null;
  /** who gave it and when, newest first; a person the viewer may not see is null */
  people: ReadonlyArray<{ person: CollectionPerson | null; at: string }>;
}

/** The person's giving, as far as the server tells this viewer. */
export interface GiftWallGiving {
  level: GiverSealLevel;
  /** how many different people they have given to */
  givenTo: number;
}

/** Someone given Hevalo+ as a gift: for how long, and by whom when the viewer may see them. */
export interface GiftWallPlus {
  term: PlusGiftTerm;
  from: CollectionPerson | null;
}

/** Most top givers a wall shows, the most generous first. */
export const GIFT_WALL_TOP_GIVERS = 3;

/** How many gifts take the shelf's top row before the rest; the apps lay out the rest as a grid. */
export const GIFT_WALL_SHOWCASE = 3;

const PLUS_RANK: Readonly<Record<PlusGiftTerm, number>> = { year: 2, month: 1 };

/**
 * The shelf's order: Hevalo+ first (a year before a month), then the rarer tier, the dearer gift, the more often given,
 * and the newest; the sku settles a tie, so the order is the same on every screen.
 */
export function giftWallOrder(items: readonly GiftWallItem[]): GiftWallItem[] {
  const rank = (g: GiftWallItem): number => GIFT_TIERS.indexOf(g.tier);
  return items.slice().sort(
    (a, b) =>
      (b.plus ? PLUS_RANK[b.plus] : 0) - (a.plus ? PLUS_RANK[a.plus] : 0) ||
      rank(b) - rank(a) ||
      (b.price ?? 0) - (a.price ?? 0) ||
      b.count - a.count ||
      b.lastAt.localeCompare(a.lastAt) ||
      a.sku.localeCompare(b.sku),
  );
}

/** How many gifts came in all, every one counted. */
export function giftWallCount(items: readonly GiftWallItem[]): number {
  return items.reduce((sum, g) => sum + Math.max(0, g.count), 0);
}

/**
 * The wall's gifts from a collection's gifts received (`GET /users/:id/collection`): each gift's tier and price from the
 * gift catalogue, Hevalo+ tagged with its length and given the tier it unwraps as, anything else common.
 */
export function giftWallItems(received: readonly CollectionGift[]): GiftWallItem[] {
  return received.map((g) => {
    const plus = plusGiftForSku(g.sku);
    const def = plus ? null : giftOfSku(g.sku);
    const tier: GiftTier = plus ? 'legendary' : def ? giftTierFor({ price: def.price, limited: def.limited }) : 'common';
    return { ...g, tier, plus: plus?.id ?? null, price: def?.price ?? null };
  });
}

/** The ribbon at the wall's top: the Hevalo+ most lately given, with its newest giver as the viewer may see them. */
export function giftWallPlus(items: readonly GiftWallItem[]): GiftWallPlus | null {
  const latest = items.filter((g) => g.plus).sort((a, b) => b.lastAt.localeCompare(a.lastAt))[0];
  return latest?.plus ? { term: latest.plus, from: latest.people[0]?.person ?? null } : null;
}

/** Their giver's seal, from the standing the server sends; null before they have given anyone a gift. */
export function giftWallGiving(standing: Pick<GiftStanding, 'givenTo'> | null | undefined): GiftWallGiving | null {
  const level = standing ? giverSealLevel(standing.givenTo) : 0;
  return level > 0 ? { level: level as GiverSealLevel, givenTo: standing!.givenTo } : null;
}
