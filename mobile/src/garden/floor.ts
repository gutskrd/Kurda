import { GARDEN_TILE_CHANGE_MOST, changeFloor, tileAt, type GardenLevel, type GardenTile, type GardenTileChange, type GardenTileKey } from '@kurda/shared';

/**
 * Laying paths on the phone: the squares changed so far, each to a kind of tile or to bare grass, what they cost by the
 * shared floor rules, and the requests that make them. Nothing is sent until the change is confirmed, so a learner can
 * try a path out on the hill first.
 */

/** A tool in the palette: a kind of tile to lay, or null to take tiles up. */
export type FloorTool = GardenTileKey | null;

/** What each changed square will hold, by `squareKey`: a kind of tile, or null for a tile taken up. */
export type Staged = ReadonlyMap<string, GardenTileKey | null>;

export const NOTHING_STAGED: Staged = new Map();

export const squareKey = (u: number, v: number): string => `${u},${v}`;

const squareOf = (key: string): [number, number] => key.split(',').map(Number) as [number, number];

/**
 * Changes one square with a tool, or null when that changes nothing. A square already as asked drops out of the change;
 * a tap on a square already changed the same way (`toggle`) puts it back as it was, while a drag only ever paints.
 */
export function stageSquare(staged: Staged, tiles: readonly GardenTile[], u: number, v: number, tool: FloorTool, toggle = false): Staged | null {
  const key = squareKey(u, v);
  const laid = tileAt(tiles, u, v)?.kind ?? null;
  const was = staged.has(key) ? staged.get(key)! : laid;
  const next = toggle && staged.has(key) && staged.get(key) === tool ? laid : tool;
  if (next === was) return null;
  const out = new Map(staged);
  if (next === laid) out.delete(key);
  else out.set(key, next);
  return out;
}

/** The floor as it will look once the change is made: the tiles laid, with the changed squares over them. */
export function stagedFloor(tiles: readonly GardenTile[], staged: Staged): GardenTile[] {
  if (staged.size === 0) return [...tiles];
  const out = tiles.filter((t) => !staged.has(squareKey(t.u, t.v)));
  for (const [key, kind] of staged) {
    if (kind === null) continue;
    const [u, v] = squareOf(key);
    out.push({ u, v, kind });
  }
  return out;
}

/** The change to send: the squares to lay, and the tiles to take up. */
export function changeOf(staged: Staged): GardenTileChange {
  const lay: GardenTile[] = [];
  const lift: Array<{ u: number; v: number }> = [];
  for (const [key, kind] of staged) {
    const [u, v] = squareOf(key);
    if (kind === null) lift.push({ u, v });
    else lay.push({ u, v, kind });
  }
  return { lay, lift };
}

/** What a change costs in gems, by the rules the server charges by; null when it could not be made (land not open). */
export function costOf(tiles: readonly GardenTile[], stock: Record<GardenTileKey, number>, level: GardenLevel, staged: Staged): number | null {
  if (staged.size === 0) return 0;
  const done = changeFloor({ tiles: [...tiles], stock }, level, changeOf(staged));
  return typeof done === 'string' ? null : done.gewher;
}

/**
 * A change cut into requests the server takes at once, `GARDEN_TILE_CHANGE_MOST` laid and taken up in each: the
 * take-ups go first, so the tiles they keep can be laid again by the requests after them for nothing.
 */
export function batchesOf(change: GardenTileChange, most = GARDEN_TILE_CHANGE_MOST): GardenTileChange[] {
  if (change.lay.length <= most && change.lift.length <= most) return [change];
  const out: GardenTileChange[] = [];
  for (let i = 0; i < change.lift.length; i += most) out.push({ lay: [], lift: change.lift.slice(i, i + most) });
  for (let i = 0; i < change.lay.length; i += most) out.push({ lay: change.lay.slice(i, i + most), lift: [] });
  return out;
}
