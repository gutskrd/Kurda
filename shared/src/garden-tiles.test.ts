import { describe, expect, it } from 'vitest';
import { GARDEN_TILE_KEYS, GARDEN_TILE_PRICES, changeFloor, noTileStock, tileAt, type GardenFloor } from './garden-tiles.js';

const bare = (): GardenFloor => ({ tiles: [], stock: noTileStock() });

describe('the garden’s floor', () => {
  it('prices its tiles cheapest first, so a gravel path is cheap and a mosaic a goal', () => {
    const prices = GARDEN_TILE_KEYS.map((k) => GARDEN_TILE_PRICES[k]);
    expect([...prices].sort((a, b) => a - b)).toEqual(prices);
    expect(GARDEN_TILE_PRICES.gravel * 10).toBeLessThanOrEqual(65);
    expect(GARDEN_TILE_PRICES.mosaic).toBeGreaterThan(GARDEN_TILE_PRICES.gravel * 5);
  });

  it('buys a tile laid on a bare square and charges its gems', () => {
    const done = changeFloor(bare(), 1, { lay: [{ u: 3, v: 3, kind: 'cobbles' }, { u: 2, v: 3, kind: 'cobbles' }], lift: [] });
    if (typeof done === 'string') throw new Error(done);
    expect(done.gewher).toBe(2 * GARDEN_TILE_PRICES.cobbles);
    expect(done.bought).toEqual({ cobbles: 2 });
    expect(tileAt(done.floor.tiles, 3, 3)?.kind).toBe('cobbles');
  });

  it('keeps a tile taken up and lays it again for nothing', () => {
    const laid: GardenFloor = { tiles: [{ u: 3, v: 3, kind: 'mosaic' }], stock: noTileStock() };
    const lifted = changeFloor(laid, 1, { lay: [], lift: [{ u: 3, v: 3 }] });
    if (typeof lifted === 'string') throw new Error(lifted);
    expect(lifted.floor.tiles).toEqual([]);
    expect(lifted.floor.stock.mosaic).toBe(1);
    const again = changeFloor(lifted.floor, 1, { lay: [{ u: 2, v: 2, kind: 'mosaic' }], lift: [] });
    if (typeof again === 'string') throw new Error(again);
    expect(again.gewher).toBe(0);
    expect(again.floor.stock.mosaic).toBe(0);
  });

  it('gives a square’s old tile back when another is laid over it, and charges nothing to lay the same again', () => {
    const laid: GardenFloor = { tiles: [{ u: 3, v: 3, kind: 'gravel' }], stock: noTileStock() };
    const over = changeFloor(laid, 1, { lay: [{ u: 3, v: 3, kind: 'deck' }], lift: [] });
    if (typeof over === 'string') throw new Error(over);
    expect(over.floor.stock.gravel).toBe(1);
    expect(over.gewher).toBe(GARDEN_TILE_PRICES.deck);
    const same = changeFloor(over.floor, 1, { lay: [{ u: 3, v: 3, kind: 'deck' }], lift: [] });
    if (typeof same === 'string') throw new Error(same);
    expect(same.gewher).toBe(0);
    expect(same.floor.stock.gravel).toBe(1);
  });

  it('refuses a square not yet open, a square named twice and a kind it does not know', () => {
    expect(changeFloor(bare(), 1, { lay: [{ u: 0, v: 0, kind: 'gravel' }], lift: [] })).toBe('closed');
    expect(changeFloor(bare(), 3, { lay: [{ u: 0, v: 0, kind: 'gravel' }], lift: [{ u: 0, v: 0 }] })).toBe('twice');
    expect(changeFloor(bare(), 1, { lay: [{ u: 3, v: 3, kind: 'marble' as never }], lift: [] })).toBe('unknown');
  });
});
