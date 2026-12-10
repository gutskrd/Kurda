import { describe, expect, it } from 'vitest';
import { GARDEN_KEYS, GARDEN_SIDE, isTree } from './garden.js';
import { GARDEN_MASK_CELL, GARDEN_MASKS } from './garden-masks.js';
import { GARDEN_PICTURES, type GardenPictureName } from './garden-pictures.js';
import {
  GARDEN_SCENE_HEIGHT,
  GARDEN_SCENE_WIDTH,
  cloudsBox,
  gardenCamera,
  gardenEmblem,
  gardenPictureOf,
  hillBox,
  layOutGarden,
  paintedAt,
  pictureBox,
  squareAt,
  squareCorners,
  squareMiddle,
  thingAt,
} from './garden-scene.js';

describe('the garden scene', () => {
  it('has a painted picture for every kind at every stage, ready or not', () => {
    for (const kind of GARDEN_KEYS) {
      for (const stage of [0, 1, 2] as const) {
        for (const ready of [false, true]) expect(GARDEN_PICTURES, `${kind} ${stage} ${ready}`).toHaveProperty([gardenPictureOf(kind, stage, ready)]);
      }
    }
  });

  it('shows a fruit tree bearing only while its crop waits, and every other tree as its stage', () => {
    expect(gardenPictureOf('apple', 2, true)).toBe('apple-fruit');
    expect(gardenPictureOf('apple', 2, false)).toBe('apple-2');
    expect(gardenPictureOf('beru', 2, true)).toBe('beru-2');
    expect(gardenPictureOf('tulips', 0)).toBe('seeds');
    expect(gardenPictureOf('tulips', 1)).toBe('seedlings');
    expect(gardenPictureOf('kilim', 2)).toBe('kilim');
    for (const kind of GARDEN_KEYS.filter(isTree)) expect(GARDEN_PICTURES, kind).toHaveProperty([`${kind}-0.shadow`]);
  });

  it('finds the square under the middle of every square', () => {
    for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) expect(squareAt(...squareMiddle(u, v))).toEqual([u, v]);
    expect(squareAt(10, 10)).toBeNull();
  });

  it('lays things out from the back to the front, beds under what grows in them', () => {
    const laid = layOutGarden([
      { kind: 'beru' as const, u: 3, v: 3, stage: 2 as const, ready: false },
      { kind: 'tulips' as const, u: 2, v: 2, stage: 2 as const, ready: false },
      { kind: 'kilim' as const, u: 4, v: 3, stage: 2 as const, ready: false },
    ]);
    expect(laid.map((p) => p.thing.kind)).toEqual(['tulips', 'beru', 'kilim']);
    expect(laid[0]!.bed).not.toBeNull();
    expect(laid[1]!.bed).toBeNull();
    // the kilim lies flat and casts no shadow
    expect(laid[2]!.shadow).toBeNull();
    expect(laid[1]!.shadow?.picture).toBe('beru-2.shadow');
  });

  it('draws a picture at its painted size about the point it stands on', () => {
    const p = GARDEN_PICTURES['beru-2'];
    const box = pictureBox('beru-2', 100, 200, 1);
    expect(box.left + (p.x / 3)).toBeCloseTo(100);
    expect(box.top + (p.y / 3)).toBeCloseTo(200);
    expect(box.width).toBeCloseTo(p.w / 3);
    expect(hillBox(2)).toEqual({ left: 0, top: 0, width: 360, height: 460 });
    expect(cloudsBox().top + cloudsBox().height).toBeLessThanOrEqual(461);
  });
});

describe('a tap on the garden', () => {
  const spot = (kind: 'beru' | 'apple' | 'tulips', u: number, v: number, stage: 0 | 1 | 2 = 2, ready = false) => ({ kind, u, v, stage, ready });

  it('has a mask the size of every picture a thing can show', () => {
    for (const kind of GARDEN_KEYS) {
      for (const stage of [0, 1, 2] as const) {
        for (const ready of [false, true]) {
          const name = gardenPictureOf(kind, stage, ready);
          const p = GARDEN_PICTURES[name];
          const cells = Math.ceil(p.w / GARDEN_MASK_CELL) * Math.ceil(p.h / GARDEN_MASK_CELL);
          expect(GARDEN_MASKS[name], name).toBeDefined();
          expect(Math.floor(((GARDEN_MASKS[name] ?? '').replace(/=+$/, '').length * 6) / 8), name).toBe(Math.ceil(cells / 8));
        }
      }
    }
  });

  it('finds a picture painted at its foot and not in the empty corners around a tree’s crown', () => {
    const name: GardenPictureName = 'beru-2';
    const p = GARDEN_PICTURES[name];
    expect(paintedAt(name, p.x, p.y - 4)).toBe(true);
    expect(paintedAt(name, 1, p.h - 1)).toBe(false);
    expect(paintedAt(name, p.w + 1, p.y)).toBe(false);
  });

  it('picks a tree behind another where it shows, and the one in front where they overlap', () => {
    const oak = spot('beru', 3, 3);
    const apple = spot('apple', 2, 2);
    const laid = layOutGarden([apple, oak]);
    const [ox, oy] = squareMiddle(3, 3);
    expect(thingAt(laid, ox, oy - 20)).toBe(oak);
    const appleBox = laid.find((p) => p.thing === apple)!.box;
    let shows = 0;
    for (let x = appleBox.left; x < appleBox.left + appleBox.width; x += 1)
      for (let y = appleBox.top; y < appleBox.top + appleBox.height; y += 1) if (thingAt(laid, x, y) === apple) shows++;
    expect(shows).toBeGreaterThan(40);
  });

  it('takes a tap on the ground of a square for what stands there, and misses the sky and open grass', () => {
    const tulips = spot('tulips', 4, 2, 0);
    const laid = layOutGarden([tulips]);
    const [x, y] = squareCorners(4, 2)[2]!;
    expect(thingAt(laid, x, y - 2)).toBe(tulips);
    expect(thingAt(laid, 180, 10)).toBeNull();
    const [ex, ey] = squareMiddle(1, 5);
    expect(thingAt(laid, ex, ey)).toBeNull();
  });
});

describe('the view of a garden', () => {
  it('comes close on a young garden and draws back to the whole hill as land opens, in the scene’s shape', () => {
    const views = ([1, 2, 3] as const).map(gardenCamera);
    expect(views[2]).toEqual({ left: 0, top: 0, width: GARDEN_SCENE_WIDTH, height: GARDEN_SCENE_HEIGHT });
    for (const view of views) {
      expect(view.width / view.height).toBeCloseTo(GARDEN_SCENE_WIDTH / GARDEN_SCENE_HEIGHT);
      expect(view.left).toBeGreaterThanOrEqual(0);
      expect(view.top).toBeGreaterThanOrEqual(0);
      expect(view.left + view.width).toBeLessThanOrEqual(GARDEN_SCENE_WIDTH);
      expect(view.top + view.height).toBeLessThanOrEqual(GARDEN_SCENE_HEIGHT);
    }
    expect(views[0]!.width).toBeLessThan(views[1]!.width);
    for (const [u, v] of [[2, 2], [4, 4], [2, 4], [4, 2]] as const) {
      for (const [x, y] of squareCorners(u, v)) {
        expect(x).toBeGreaterThan(views[0]!.left);
        expect(x).toBeLessThan(views[0]!.left + views[0]!.width);
        expect(y).toBeGreaterThan(views[0]!.top);
        expect(y).toBeLessThan(views[0]!.top + views[0]!.height);
      }
    }
  });
});

describe('a garden’s emblem', () => {
  it('is its most grown tree, else its most grown other thing, the middle one first', () => {
    const at = (kind: 'beru' | 'tu' | 'tulips', u: number, v: number, stage: 0 | 1 | 2) => ({ kind, u, v, stage, ready: false });
    expect(gardenEmblem({ level: 2, things: [at('tulips', 3, 3, 2), at('beru', 2, 2, 1), at('tu', 1, 1, 2)] })).toBe('tu-2');
    expect(gardenEmblem({ level: 2, things: [at('tulips', 1, 1, 1), at('tulips', 3, 3, 1), at('tulips', 2, 1, 2)] })).toBe('tulips');
    expect(gardenEmblem({ level: 2, things: [at('tulips', 1, 1, 1), at('tulips', 3, 3, 1)] })).toBe('seedlings');
    expect(gardenEmblem({ level: 1, things: [] })).toBeNull();
  });
});
