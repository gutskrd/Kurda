import { describe, expect, it } from 'vitest';
import { GARDEN_TILE_PRICES, noTileStock, type GardenTile } from '@kurda/shared';
import { NOTHING_STAGED, batchesOf, changeOf, costOf, stageSquare, stagedFloor, type Staged } from './floor';

/* Paths laid on the phone: squares changed before anything is sent, what the change costs, and the requests it makes. */

const laid: GardenTile[] = [{ u: 3, v: 3, kind: 'gravel' }];

describe('a path tried out on the hill', () => {
  it('changes a square with the tool in hand, and drops a square back out once it is as it was', () => {
    const one = stageSquare(NOTHING_STAGED, laid, 3, 4, 'bricks')!;
    expect([...one]).toEqual([['3,4', 'bricks']]);
    // Painting the same square again changes nothing.
    expect(stageSquare(one, laid, 3, 4, 'bricks')).toBeNull();
    // A tap on a square already changed that way puts it back.
    expect(stageSquare(one, laid, 3, 4, 'bricks', true)!.size).toBe(0);
    // Laying a square with the tile it has is no change at all.
    expect(stageSquare(NOTHING_STAGED, laid, 3, 3, 'gravel')).toBeNull();
  });

  it('takes a laid tile up, and lays it again by tapping the take-up a second time', () => {
    const up = stageSquare(NOTHING_STAGED, laid, 3, 3, null)!;
    expect([...up]).toEqual([['3,3', null]]);
    expect(stagedFloor(laid, up)).toEqual([]);
    expect(stageSquare(up, laid, 3, 3, null, true)!.size).toBe(0);
    // Bare grass has nothing to take up.
    expect(stageSquare(NOTHING_STAGED, laid, 2, 2, null)).toBeNull();
  });

  it('shows the floor as it will be, and sends the squares to lay and to take up', () => {
    let staged: Staged = NOTHING_STAGED;
    staged = stageSquare(staged, laid, 3, 3, null)!;
    staged = stageSquare(staged, laid, 2, 3, 'mosaic')!;
    expect(stagedFloor(laid, staged)).toEqual([{ u: 2, v: 3, kind: 'mosaic' }]);
    expect(changeOf(staged)).toEqual({ lay: [{ u: 2, v: 3, kind: 'mosaic' }], lift: [{ u: 3, v: 3 }] });
  });
});

describe('what a path costs', () => {
  it('charges a tile bought, and nothing for one laid again from those kept', () => {
    const staged = stageSquare(stageSquare(NOTHING_STAGED, [], 3, 3, 'cobbles')!, [], 3, 4, 'cobbles')!;
    expect(costOf([], noTileStock(), 1, staged)).toBe(2 * GARDEN_TILE_PRICES.cobbles);
    expect(costOf([], { ...noTileStock(), cobbles: 1 }, 1, staged)).toBe(GARDEN_TILE_PRICES.cobbles);
    expect(costOf([], noTileStock(), 1, NOTHING_STAGED)).toBe(0);
  });

  it('is free when a tile taken up is laid again elsewhere in the same change', () => {
    let staged = stageSquare(NOTHING_STAGED, laid, 3, 3, null)!;
    staged = stageSquare(staged, laid, 2, 3, 'gravel')!;
    expect(costOf(laid, noTileStock(), 1, staged)).toBe(0);
  });

  it('cannot be made on land that is not open yet', () => {
    expect(costOf([], noTileStock(), 1, stageSquare(NOTHING_STAGED, [], 0, 0, 'gravel')!)).toBeNull();
  });
});

describe('a long path sent in parts', () => {
  it('sends a change the server takes at once in one request', () => {
    const change = { lay: [{ u: 3, v: 3, kind: 'gravel' as const }], lift: [{ u: 2, v: 2 }] };
    expect(batchesOf(change)).toEqual([change]);
  });

  it('takes tiles up first, so the ones kept are laid again for nothing by the parts after', () => {
    const lay = Array.from({ length: 5 }, (_, i) => ({ u: i, v: 0, kind: 'deck' as const }));
    const lift = Array.from({ length: 3 }, (_, i) => ({ u: i, v: 1 }));
    expect(batchesOf({ lay, lift }, 2)).toEqual([
      { lay: [], lift: lift.slice(0, 2) },
      { lay: [], lift: lift.slice(2) },
      { lay: lay.slice(0, 2), lift: [] },
      { lay: lay.slice(2, 4), lift: [] },
      { lay: lay.slice(4), lift: [] },
    ]);
  });
});
