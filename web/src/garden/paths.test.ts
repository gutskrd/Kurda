import { describe, it, expect } from 'vitest';
import type { GardenTile } from '@kurda/shared';
import { changeBatches, stageSquare, stagedChange, stagedTiles, squareKey, type StagedFloor } from './paths';

const LAID: GardenTile[] = [{ u: 1, v: 1, kind: 'gravel' }];
const none: StagedFloor = new Map();

describe('staging paths', () => {
  it('keeps only what differs from the floor as laid', () => {
    // Laying gravel where gravel is already laid stages nothing.
    expect(stageSquare(LAID, none, 1, 1, 'gravel', true).size).toBe(0);
    const bricks = stageSquare(LAID, none, 1, 1, 'bricks', true);
    expect(bricks.get(squareKey(1, 1))).toBe('bricks');
    // Setting it back to gravel forgets the change.
    expect(stageSquare(LAID, bricks, 1, 1, 'gravel', false).size).toBe(0);
  });

  it('undoes a tap with a second tap, but a drag only ever sets', () => {
    const once = stageSquare(LAID, none, 2, 0, 'deck', true);
    expect(stageSquare(LAID, once, 2, 0, 'deck', true).size).toBe(0);
    expect(stageSquare(LAID, once, 2, 0, 'deck', false).get(squareKey(2, 0))).toBe('deck');
  });

  it('takes a tile up, and has nothing to take up from bare grass', () => {
    expect(stageSquare(LAID, none, 1, 1, 'lift', true).get(squareKey(1, 1))).toBeNull();
    expect(stageSquare(LAID, none, 3, 3, 'lift', true).size).toBe(0);
  });

  it('draws the floor as it would be, and asks for exactly the change staged', () => {
    let staged = stageSquare(LAID, none, 1, 1, 'lift', true);
    staged = stageSquare(LAID, staged, 0, 2, 'mosaic', true);
    expect(stagedTiles(LAID, staged)).toEqual([{ u: 0, v: 2, kind: 'mosaic' }]);
    expect(stagedChange(staged)).toEqual({ lift: [{ u: 1, v: 1 }], lay: [{ u: 0, v: 2, kind: 'mosaic' }] });
  });

  it('cuts a big change into requests the server takes, tiles taken up first', () => {
    const lay = Array.from({ length: 5 }, (_, i) => ({ u: i, v: 0, kind: 'cobbles' as const }));
    const batches = changeBatches({ lift: [{ u: 9, v: 9 }], lay }, 4);
    expect(batches.map((b) => b.lift.length + b.lay.length)).toEqual([4, 2]);
    expect(batches[0]!.lift).toEqual([{ u: 9, v: 9 }]);
    expect(changeBatches({ lift: [], lay: [] })).toEqual([]);
  });
});
