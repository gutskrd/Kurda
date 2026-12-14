import { describe, expect, it } from 'vitest';
import { GARDEN_KEYS } from './garden.js';
import {
  CRITTER_PICTURE,
  CRITTER_TIMES,
  critterFacing,
  critterFlight,
  critterFor,
  critterHour,
  critterWait,
  nextCritter,
  perchAt,
  perchOf,
  type CritterSpot,
} from './garden-critters.js';
import { GARDEN_PICTURES } from './garden-pictures.js';
import { GARDEN_SCENE_WIDTH, layOutGarden, paintedAt } from './garden-scene.js';

/** Numbers handed out in turn, so a test says exactly how each roll falls. */
const rolls = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};

const garden = (things: Array<{ id: string; kind: (typeof GARDEN_KEYS)[number]; stage: 0 | 1 | 2; u: number; v: number }>): CritterSpot[] =>
  layOutGarden(things.map((t) => ({ ...t, ready: false }))).map(({ thing, picture, box }) => ({ thing, picture, box }));

describe('garden critters', () => {
  it('brings a bee to a flower in bloom and a sparrow to a perch or a grown tree', () => {
    expect(critterFor('roses', 2)).toBe('bee');
    expect(critterFor('roses', 1)).toBeNull();
    expect(critterFor('well', 0)).toBe('sparrow');
    expect(critterFor('bench', 0)).toBe('sparrow');
    expect(critterFor('birdhouse', 0)).toBe('sparrow');
    expect(critterFor('kaj', 2)).toBe('sparrow');
    expect(critterFor('apple', 2)).toBe('sparrow');
    expect(critterFor('kaj', 1)).toBeNull();
    expect(critterFor('tomatoes', 2)).toBeNull();
    expect(critterFor('flag', 0)).toBeNull();
  });

  it('keeps every critter picture among the painted ones', () => {
    for (const name of Object.values(CRITTER_PICTURE)) expect(GARDEN_PICTURES[name]).toBeDefined();
  });

  it('finds a painted perch on every flower and sparrow perch', () => {
    for (const kind of GARDEN_KEYS) {
      if (!critterFor(kind, 2)) continue;
      const [spot] = garden([{ id: 'a', kind, stage: 2, u: 3, v: 3 }]);
      const [px, py] = perchOf(spot!.picture);
      expect(paintedAt(spot!.picture, px, py), kind).toBe(true);
      const [x, y] = perchAt(critterFor(kind, 2)!, spot!);
      const { box } = spot!;
      expect(x).toBeGreaterThanOrEqual(box.left);
      expect(x).toBeLessThanOrEqual(box.left + box.width);
      expect(y).toBeGreaterThanOrEqual(box.top - 4);
      expect(y).toBeLessThanOrEqual(box.top + box.height);
    }
  });

  it('comes only by day', () => {
    expect(critterHour('dawn')).toBe(true);
    expect(critterHour('day')).toBe(true);
    expect(critterHour('evening')).toBe(true);
    expect(critterHour('dusk')).toBe(false);
    expect(critterHour('night')).toBe(false);
    expect(critterHour(null)).toBe(true);
  });

  it('brings nobody to a garden with nothing calling a critter', () => {
    expect(nextCritter([], Math.random)).toBeNull();
    expect(nextCritter(garden([{ id: 'a', kind: 'tomatoes', stage: 2, u: 1, v: 1 }]), Math.random)).toBeNull();
  });

  it('makes the same visit from the same rolls', () => {
    const laid = garden([
      { id: 'w', kind: 'well', stage: 0, u: 2, v: 2 },
      { id: 'r', kind: 'roses', stage: 2, u: 4, v: 1 },
    ]);
    expect(nextCritter(laid, rolls(0.2, 0.5, 0.3, 0.9, 0.4))).toEqual(nextCritter(laid, rolls(0.2, 0.5, 0.3, 0.9, 0.4)));
  });

  it('gives a sparrow and a bee an even chance, however many flowers there are', () => {
    const laid = garden([
      { id: 'w', kind: 'well', stage: 0, u: 0, v: 0 },
      ...[1, 2, 3, 4, 5].map((u) => ({ id: `f${u}`, kind: 'daisies' as const, stage: 2 as const, u, v: 5 })),
    ]);
    expect(nextCritter(laid, rolls(0.1, 0.5, 0.5, 0.5, 0.5))!.critter).toBe('bee');
    expect(nextCritter(laid, rolls(0.9, 0.5, 0.5, 0.5, 0.5))!.critter).toBe('sparrow');
    expect(nextCritter(laid, rolls(0.9, 0.5, 0.5, 0.5, 0.5))!.id).toBe('w');
  });

  it('mostly leaves by the other side, and stays its kind’s time', () => {
    const laid = garden([{ id: 'w', kind: 'well', stage: 0, u: 2, v: 2 }]);
    const across = nextCritter(laid, rolls(0, 0, 0.2, 0.5, 0))!;
    expect(across.from).toBe(-1);
    expect(across.to).toBe(1);
    expect(across.stay).toBe(CRITTER_TIMES.stay.sparrow[0]);
    const back = nextCritter(laid, rolls(0, 0, 0.2, 0.9, 1))!;
    expect(back.to).toBe(-1);
    expect(back.stay).toBe(CRITTER_TIMES.stay.sparrow[1]);
    expect(nextCritter(laid, rolls(0, 0, 0.2, 0.5, 1), true)!.stay).toBe(CRITTER_TIMES.calmStay[1]);
  });

  it('flies in from outside the scene to its perch, and away again', () => {
    const visit = { critter: 'sparrow' as const, id: 'w', x: 180, y: 260, from: -1 as const, to: 1 as const, stay: 8000 };
    const [sx] = critterFlight(visit, 'in', 0);
    expect(sx).toBeLessThan(0);
    expect(critterFlight(visit, 'in', 1)).toEqual([180, 260]);
    expect(critterFlight(visit, 'out', 0)).toEqual([180, 260]);
    const [ex, ey] = critterFlight(visit, 'out', 1);
    expect(ex).toBeGreaterThan(GARDEN_SCENE_WIDTH);
    expect(ey).toBeLessThan(260);
    expect(critterFacing(visit, 'in')).toBe(1);
    expect(critterFacing(visit, 'out')).toBe(1);
  });

  it('waits a short while for the first visit and longer between the rest', () => {
    expect(critterWait(true, 0)).toBe(CRITTER_TIMES.first[0]);
    expect(critterWait(true, 1)).toBe(CRITTER_TIMES.first[1]);
    expect(critterWait(false, 0)).toBe(CRITTER_TIMES.gap[0]);
    expect(critterWait(false, 1)).toBe(CRITTER_TIMES.gap[1]);
  });
});
