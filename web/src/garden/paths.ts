/**
 * Changes to the garden's floor staged in Paths before they are laid: each square set to a tile or taken up, kept only
 * where it differs from the floor as laid, so tapping a square back to what it was forgets it.
 */
import { GARDEN_TILE_CHANGE_MOST, tileAt, type GardenTile, type GardenTileChange, type GardenTileKey } from '@kurda/shared';

/** What a square is set to: a tile, or null to take one up. */
export type StagedFloor = ReadonlyMap<string, GardenTileKey | null>;

/** A Paths tool: a tile to lay, or taking tiles up. */
export type PathTool = GardenTileKey | 'lift';

export const squareKey = (u: number, v: number): string => `${u},${v}`;

const squareOf = (key: string): [number, number] => key.split(',').map(Number) as [number, number];

/** The floor as it would be with the staged changes laid. */
export function stagedTiles(tiles: readonly GardenTile[], staged: StagedFloor): GardenTile[] {
  const out = tiles.filter((x) => !staged.has(squareKey(x.u, x.v)));
  for (const [key, kind] of staged) {
    if (kind === null) continue;
    const [u, v] = squareOf(key);
    out.push({ u, v, kind });
  }
  return out;
}

/**
 * Sets a square with a tool. With `again`, a tap on a square the tool has already set there puts it back as laid, so
 * a second tap undoes the first; a drag passes `again` false and only ever sets.
 */
export function stageSquare(tiles: readonly GardenTile[], staged: StagedFloor, u: number, v: number, tool: PathTool, again: boolean): StagedFloor {
  const key = squareKey(u, v);
  const laid = tileAt(tiles, u, v)?.kind ?? null;
  const want = tool === 'lift' ? null : tool;
  const next = new Map(staged);
  const now = staged.has(key) ? staged.get(key)! : laid;
  if (again && staged.has(key) && now === want) next.delete(key);
  else if (want === laid) next.delete(key);
  else next.set(key, want);
  return next;
}

/** The change that lays what is staged: tiles to take up, then tiles to lay. */
export function stagedChange(staged: StagedFloor): GardenTileChange {
  const change: GardenTileChange = { lay: [], lift: [] };
  for (const [key, kind] of staged) {
    const [u, v] = squareOf(key);
    if (kind === null) change.lift.push({ u, v });
    else change.lay.push({ u, v, kind });
  }
  return change;
}

/** A change cut into requests the server takes, none touching more than `GARDEN_TILE_CHANGE_MOST` squares. */
export function changeBatches(change: GardenTileChange, most: number = GARDEN_TILE_CHANGE_MOST): GardenTileChange[] {
  const squares = [...change.lift.map((s) => ({ lift: s })), ...change.lay.map((s) => ({ lay: s }))];
  const out: GardenTileChange[] = [];
  for (let i = 0; i < squares.length; i += most) {
    const part = squares.slice(i, i + most);
    out.push({ lay: part.flatMap((s) => ('lay' in s ? [s.lay] : [])), lift: part.flatMap((s) => ('lift' in s ? [s.lift] : [])) });
  }
  return out;
}
