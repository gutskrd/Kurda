import { describe, expect, it } from 'vitest';
import { CIRCLE_WORKS } from './circle-works.js';
import { ASKED_KINDS, BUILD_STONES, GARDEN_GOODS, GARDEN_STONES_MOST } from './garden-asks.js';
import { GARDEN_KEYS, GARDEN_SIDE, isTree } from './garden.js';
import { GARDEN_MASK_CELL, GARDEN_MASKS } from './garden-masks.js';
import { GARDEN_PICTURES, type GardenPictureName } from './garden-pictures.js';
import {
  GARDEN_PLACES,
  GARDEN_PLACES_LAID,
  gardenBuildOver,
  gardenBuildsLaid,
  gardenPlacesLaid,
  GARDEN_SCENE_HEIGHT,
  GARDEN_SCENE_WIDTH,
  HEVALO_HEAD,
  cloudsBox,
  depthScale,
  dropSquare,
  gardenCamera,
  gardenEmblem,
  cardPictureOf,
  gardenPictureOf,
  grownPictureOf,
  groundOf,
  hillBox,
  layOutGarden,
  likePictureOf,
  paintedAt,
  pictureBox,
  placeAt,
  placeUnder,
  squareAt,
  squareCorners,
  squareMiddle,
  standingAt,
  thingAt,
  visitorBox,
  visitorHead,
  wantPictureOf,
} from './garden-scene.js';
import { GARDEN_VISITORS, VISITOR_LIKES, WAITING_PLACE } from './garden-visitors.js';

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
    expect(gardenPictureOf('tomatoes', 0)).toBe('seeds');
    expect(gardenPictureOf('tomatoes', 1)).toBe('seedlings');
    // a flower comes up in its own make of planter, the dearest in the finest
    expect(gardenPictureOf('tulips', 0)).toBe('planter-crate-0');
    expect(gardenPictureOf('irises', 1)).toBe('planter-painted-1');
    expect(gardenPictureOf('roses', 1)).toBe('planter-carved-1');
    expect(gardenPictureOf('kilim', 2)).toBe('kilim');
    // by itself the tea set comes on its kilim, which the garden lays as the ground
    expect(cardPictureOf('kilim', 2)).toBe('kilim-card');
    expect(grownPictureOf('kilim')).toBe('kilim-card');
    expect(cardPictureOf('well', 2, false, 24)).toBe('well-look8');
    for (const kind of GARDEN_KEYS.filter(isTree)) expect(GARDEN_PICTURES, kind).toHaveProperty([`${kind}-0.shadow`]);
  });

  it('finds the square under the middle of every square', () => {
    for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) expect(squareAt(...squareMiddle(u, v))).toEqual([u, v]);
    expect(squareAt(10, 10)).toBeNull();
  });

  it('lays things out from the back to the front, each on its ground where it has one', () => {
    const laid = layOutGarden([
      { kind: 'beru' as const, u: 3, v: 3, stage: 2 as const, ready: false },
      { kind: 'tulips' as const, u: 2, v: 2, stage: 2 as const, ready: false },
      { kind: 'kilim' as const, u: 4, v: 3, stage: 2 as const, ready: false },
    ]);
    expect(laid.map((p) => p.thing.kind)).toEqual(['tulips', 'beru', 'kilim']);
    expect(laid.map((p) => p.ground?.picture ?? null)).toEqual(['meadow', null, 'rug']);
    // a ground fills its own square, drawn standing on that square’s middle
    expect(laid[2]!.ground!.box).toEqual(pictureBox('rug', ...squareMiddle(4, 3)));
    // the kilim lies flat and casts no shadow
    expect(laid[2]!.shadow).toBeNull();
    expect(laid[1]!.shadow?.picture).toBe('beru-2.shadow');
  });

  it('stands every kind but the round ones, and what the village sends and a circle builds on the grass, on a ground that fills its square', () => {
    const grass = ['flowerBush', 'beehive', 'well', 'mesk', 'destar', 'sindoq', ...CIRCLE_WORKS];
    for (const kind of GARDEN_KEYS) expect(groundOf(kind) === null, kind).toBe(isTree(kind) || grass.includes(kind));
    expect(groundOf('tulips')).toBe('meadow');
    expect(groundOf('pumpkin')).toBe('bed');
    expect(groundOf('bench')).toBe('paving');
    expect(groundOf('flag')).toBe('plinth');
  });

  it('gives a raised thing a finer ground at each new look, but leaves the well its own look', () => {
    expect(groundOf('pumpkin', 1)).toBe('bed');
    expect(groundOf('pumpkin', 4)).toBe('bed');
    expect(groundOf('pumpkin', 13)).toBe('bed-look4');
    expect(groundOf('apple', 1)).toBeNull();
    expect(groundOf('apple', 9)).toBe('ring-look3');
    expect(groundOf('beehive', 17)).toBe('ring-look5');
    expect(groundOf('well', 13)).toBeNull();
    expect(gardenPictureOf('well', 2, false, 1)).toBe('well');
    expect(gardenPictureOf('well', 2, false, 24)).toBe('well-look8');
    expect(groundOf('tulips', 3)).toBe('meadow');
    expect(groundOf('tulips', 9)).toBe('meadow-look3');
    expect(gardenPictureOf('tulips', 2, false, 9)).toBe('tulips-look3');
    expect(groundOf('bench', 17)).toBe('paving-look5');
    expect(groundOf('kaj', 5)).toBe('ring-look2');
    expect(groundOf('flowerBush', 13)).toBe('ring-look4');
    expect(groundOf('flag', 20)).toBe('plinth');
    const [raised] = layOutGarden([{ kind: 'apple' as const, u: 2, v: 2, stage: 2 as const, ready: false, level: 5 }]);
    expect(raised!.ground?.picture).toBe('ring-look2');
  });

  it('draws a carried thing as it stands on a square when held over that square’s middle, growing toward the viewer', () => {
    const [p] = layOutGarden([{ kind: 'tulips' as const, u: 4, v: 2, stage: 2 as const, ready: false }]);
    const [q] = layOutGarden([{ kind: 'beru' as const, u: 1, v: 5, stage: 1 as const, ready: false }]);
    expect(standingAt(p!.picture, 'tulips', ...squareMiddle(4, 2))).toEqual({ box: p!.box, shadow: p!.shadow });
    expect(standingAt(q!.picture, 'beru', ...squareMiddle(1, 5))).toEqual({ box: q!.box, shadow: q!.shadow });
    expect(depthScale(squareMiddle(0, 0)[1])).toBeCloseTo(0.84);
    expect(depthScale(squareMiddle(6, 6)[1])).toBeCloseTo(0.94);
    expect(depthScale(squareMiddle(3, 3)[1] + 5)).toBeGreaterThan(depthScale(squareMiddle(3, 3)[1]));
  });

  it('sets a carried thing down only on open land', () => {
    expect(dropSquare(...squareMiddle(3, 3), 1)).toEqual([3, 3]);
    expect(dropSquare(...squareMiddle(0, 0), 1)).toBeNull();
    expect(dropSquare(...squareMiddle(0, 0), 3)).toEqual([0, 0]);
    expect(dropSquare(180, 10, 3)).toBeNull();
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

describe('the places beside the garden', () => {
  it('stand on the meadow in front of the land, each painted with its shadow and inside a young garden’s closest view', () => {
    const view = gardenCamera(1);
    expect(GARDEN_PLACES_LAID.map((p) => p.place).sort()).toEqual([...GARDEN_PLACES].sort());
    for (const { place, picture, box, shadow } of GARDEN_PLACES_LAID) {
      expect(GARDEN_PICTURES, place).toHaveProperty([picture]);
      expect(shadow, place).not.toBeNull();
      expect(GARDEN_PICTURES, place).toHaveProperty([shadow!.picture]);
      const p = GARDEN_PICTURES[picture];
      const foot: [number, number] = [box.left + (p.x / p.w) * box.width, box.top + (p.y / p.h) * box.height];
      expect(squareAt(...foot), place).toBeNull();
      expect(box.left, place).toBeGreaterThan(view.left);
      expect(box.left + box.width, place).toBeLessThan(view.left + view.width);
      expect(box.top + box.height, place).toBeLessThan(view.top + view.height);
    }
  });

  it('answers a tap where each is painted, and nowhere on the garden’s land or the open grass', () => {
    expect(placeAt(90, 318)).toBe('hut');
    expect(placeAt(134, 366)).toBe('market');
    expect(placeAt(264, 340)).toBe('orchard');
    expect(placeAt(...squareMiddle(3, 3))).toBeNull();
    expect(placeAt(200, 400)).toBeNull();
  });

  it('adds the Newroz fire on the open meadow while it lasts, its wood casting a shadow and its flames none', () => {
    const view = gardenCamera(1);
    for (const stage of [0, 1, 2] as const) {
      const spots = gardenPlacesLaid(stage);
      expect(spots.map((p) => p.place)).toEqual(['hut', 'orchard', 'market', 'fire']);
      const fire = spots.find((p) => p.place === 'fire')!;
      expect(fire.picture).toBe(`newroz-${stage}`);
      expect(fire.shadow === null).toBe(stage > 0);
      expect(fire.box.left).toBeGreaterThan(view.left);
      expect(fire.box.left + fire.box.width).toBeLessThan(view.left + view.width);
    }
    expect(placeAt(210, 380)).toBeNull();
    expect(placeAt(210, 380, 0)).toBe('fire');
    expect(placeAt(210, 380, 1)).toBe('fire');
    expect(placeAt(...squareMiddle(3, 3), 1)).toBeNull();
  });
});

describe('what Hevalo’s stones build, beside the garden', () => {
  it('shows the oven from its chalked outline on, and the mill once the oven stands, each stage with its picture', () => {
    expect(gardenBuildsLaid(0).map((b) => b.picture)).toEqual(['oven-0']);
    expect(gardenBuildsLaid(BUILD_STONES.oven - 1).map((b) => b.picture)).toEqual(['oven-7']);
    expect(gardenBuildsLaid(BUILD_STONES.oven).map((b) => b.picture)).toEqual(['mill-0', 'oven-8']);
    expect(gardenBuildsLaid(GARDEN_STONES_MOST).map((b) => b.picture)).toEqual(['mill-16', 'oven-8']);
    for (let stones = 0; stones <= GARDEN_STONES_MOST; stones++) {
      for (const { picture, shadow, place } of gardenBuildsLaid(stones)) {
        expect(GARDEN_PICTURES, `${place} ${stones}`).toHaveProperty([picture]);
        expect(shadow === null, `${place} ${stones}`).toBe(picture === `${place}-0`);
      }
    }
  });

  it('stands off the garden’s land, clear of the other places and inside a young garden’s closest view', () => {
    const view = gardenCamera(1);
    for (const { place, picture, box } of gardenBuildsLaid(GARDEN_STONES_MOST)) {
      const p = GARDEN_PICTURES[picture];
      expect(squareAt(box.left + (p.x / p.w) * box.width, box.top + (p.y / p.h) * box.height), place).toBeNull();
      expect(box.left, place).toBeGreaterThan(view.left);
      expect(box.left + box.width, place).toBeLessThan(view.left + view.width);
      expect(placeAt(box.left + box.width / 2, box.top + box.height / 2, 1), place).toBeNull();
      expect(placeUnder(gardenBuildsLaid(GARDEN_STONES_MOST), box.left + box.width / 2, box.top + box.height / 2), place).toBe(place);
    }
  });

  it('paints what a place makes and has ready over it: its fire, one thing on the cloth, the flour at the door', () => {
    const a = { waiting: [], stones: GARDEN_STONES_MOST, making: {}, goods: {} };
    const over = (build: 'oven' | 'mill', x: object): string[] => gardenBuildOver(build, { ...a, ...x }).map((o) => o.picture);
    expect(over('oven', {})).toEqual([]);
    expect(over('oven', { making: { oven: 'bread' }, goods: { bread: 2 } })).toEqual(['build-fire', 'build-bread']);
    expect(over('oven', { goods: { bread: 1, kulice: 1 } })).toEqual(['build-kulice']);
    expect(over('oven', { goods: { bread: 1, kulice: 1 }, waiting: [{ n: 1, wants: ['bread'], given: [] }] })).toEqual(['build-bread']);
    expect(over('mill', { making: { mill: 'flour' }, goods: { flour: 1 } })).toEqual(['build-dust', 'build-flour']);
  });

  it('has a picture of everything he asks for by itself, and his bubble points at him under his tree', () => {
    for (const want of [...ASKED_KINDS, ...GARDEN_GOODS]) expect(GARDEN_PICTURES[wantPictureOf(want)], want).toBeDefined();
    expect(placeAt(HEVALO_HEAD[0], HEVALO_HEAD[1] + 4)).toBe('orchard');
    const head = GARDEN_PLACES_LAID.find((p) => p.place === 'orchard')!.box;
    expect(HEVALO_HEAD[0]).toBeLessThan(head.left + head.width / 2);
  });

  it('has a picture of everything an animal likes, and stands every animal with its feet on its square', () => {
    for (const like of Object.values(VISITOR_LIKES).flat()) expect(GARDEN_PICTURES[likePictureOf(like)], like).toBeDefined();
    for (const kind of GARDEN_VISITORS) {
      const [x, y] = squareMiddle(3, 3);
      const box = visitorBox({ kind, u: 3, v: 3 });
      const [top, under] = [visitorHead({ kind, u: 3, v: 3 }), box.top + box.height];
      expect(Math.abs(under - y), kind).toBeLessThan(8);
      expect(Math.abs(top[0] - x), kind).toBeLessThan(10);
      expect(top[1], kind).toBeLessThan(y);
      expect(box.width, kind).toBeLessThan(42);
    }
  });

  it('keeps the shape of the one still to come clear of the places below the garden, in the view of the smallest hill', () => {
    const waits = squareMiddle(...WAITING_PLACE);
    expect(placeAt(waits[0], waits[1])).toBeNull();
    const view = gardenCamera(1);
    for (const kind of GARDEN_VISITORS) {
      const box = visitorBox({ kind, u: WAITING_PLACE[0], v: WAITING_PLACE[1] });
      expect(box.left, kind).toBeGreaterThan(view.left);
    }
  });
});

describe('a garden’s emblem', () => {
  it('is its most grown tree, else its most grown other thing, the middle one first', () => {
    const at = (kind: 'beru' | 'tu' | 'tulips', u: number, v: number, stage: 0 | 1 | 2) => ({ kind, u, v, stage, ready: false });
    expect(gardenEmblem({ level: 2, things: [at('tulips', 3, 3, 2), at('beru', 2, 2, 1), at('tu', 1, 1, 2)] })).toBe('tu-2');
    expect(gardenEmblem({ level: 2, things: [at('tulips', 1, 1, 1), at('tulips', 3, 3, 1), at('tulips', 2, 1, 2)] })).toBe('tulips');
    expect(gardenEmblem({ level: 2, things: [at('tulips', 1, 1, 1), at('tulips', 3, 3, 1)] })).toBe('planter-crate-1');
    expect(gardenEmblem({ level: 1, things: [] })).toBeNull();
  });
});
