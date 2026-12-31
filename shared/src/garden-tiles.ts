/**
 * The garden's floor: tiles a learner lays on open squares to make paths and terraces, under whatever stands there.
 * A tile is bought with gems once; taken up, it is kept to be laid again for nothing. The same rules run in both apps,
 * so a palette shows the cost of a change before it is made, and on the server, which charges it.
 */
import { GARDEN_SIDE, isOpen, type GardenLevel } from './garden.js';

/** The tiles a square can be laid with, cheapest first. */
export const GARDEN_TILE_KEYS = ['gravel', 'steppingStones', 'cobbles', 'bricks', 'deck', 'flagstones', 'blueTiles', 'mosaic'] as const;
export type GardenTileKey = (typeof GARDEN_TILE_KEYS)[number];

export function isGardenTileKey(key: unknown): key is GardenTileKey {
  return typeof key === 'string' && (GARDEN_TILE_KEYS as readonly string[]).includes(key);
}

/**
 * What one tile costs in gems. A ten-square gravel path is a day's chest; a whole terrace of glazed tiles or mosaic is
 * a goal for a full garden.
 */
export const GARDEN_TILE_PRICES: Readonly<Record<GardenTileKey, number>> = {
  gravel: 5,
  steppingStones: 8,
  cobbles: 10,
  bricks: 12,
  deck: 15,
  flagstones: 15,
  blueTiles: 25,
  mosaic: 40,
};

/** A tile laid on a square. */
export interface GardenTile {
  u: number;
  v: number;
  kind: GardenTileKey;
}

/** A garden's floor: the tiles laid, and the ones taken up and kept, by kind. */
export interface GardenFloor {
  tiles: GardenTile[];
  stock: Record<GardenTileKey, number>;
}

/** No tiles kept of any kind. */
export const noTileStock = (): Record<GardenTileKey, number> => Object.fromEntries(GARDEN_TILE_KEYS.map((k) => [k, 0])) as Record<GardenTileKey, number>;

/** The most squares one change may touch: the whole hill, laid and taken up. */
export const GARDEN_TILE_CHANGE_MOST = GARDEN_SIDE * GARDEN_SIDE;

/** A change to the floor: tiles to take up, then tiles to lay; a square laid over gives its old tile back to the stock. */
export interface GardenTileChange {
  lay: GardenTile[];
  lift: Array<{ u: number; v: number }>;
}

/** Why a change cannot be made: a square not open, a square named twice, a kind not known, or too many at once. */
export type GardenTileRefusal = 'closed' | 'twice' | 'unknown' | 'many';

/** What a change did: the floor after, the tiles it bought by kind, and their gems. */
export interface GardenTileResult {
  floor: GardenFloor;
  bought: Partial<Record<GardenTileKey, number>>;
  gewher: number;
}

/**
 * Takes up and lays tiles: a tile taken up goes to the stock, one laid comes from the stock while any are kept and is
 * bought otherwise. Laying a square with the tile it has already changes nothing. Taking up a bare square is nothing.
 */
export function changeFloor(floor: GardenFloor, level: GardenLevel, change: GardenTileChange): GardenTileResult | GardenTileRefusal {
  if (change.lay.length + change.lift.length > 2 * GARDEN_TILE_CHANGE_MOST) return 'many';
  const key = (u: number, v: number): string => `${u},${v}`;
  const seen = new Set<string>();
  for (const s of [...change.lift, ...change.lay]) {
    if (!isOpen(s.u, s.v, level)) return 'closed';
    if (seen.has(key(s.u, s.v))) return 'twice';
    seen.add(key(s.u, s.v));
  }
  if (change.lay.some((t) => !isGardenTileKey(t.kind))) return 'unknown';
  const laid = new Map(floor.tiles.map((t) => [key(t.u, t.v), t]));
  const stock = { ...floor.stock };
  const bought: Partial<Record<GardenTileKey, number>> = {};
  let gewher = 0;
  const takeUp = (u: number, v: number): void => {
    const old = laid.get(key(u, v));
    if (!old) return;
    laid.delete(key(u, v));
    stock[old.kind] += 1;
  };
  for (const { u, v } of change.lift) takeUp(u, v);
  for (const t of change.lay) {
    if (laid.get(key(t.u, t.v))?.kind === t.kind) continue;
    takeUp(t.u, t.v);
    if (stock[t.kind] > 0) stock[t.kind] -= 1;
    else {
      bought[t.kind] = (bought[t.kind] ?? 0) + 1;
      gewher += GARDEN_TILE_PRICES[t.kind];
    }
    laid.set(key(t.u, t.v), { u: t.u, v: t.v, kind: t.kind });
  }
  return { floor: { tiles: [...laid.values()], stock }, bought, gewher };
}

/** The tile on a square, or null. */
export const tileAt = (tiles: readonly GardenTile[], u: number, v: number): GardenTile | null => tiles.find((t) => t.u === u && t.v === v) ?? null;
