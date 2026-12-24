import { describe, expect, it } from 'vitest';
import { CIRCLE_WORKS, WORK_CHOICE_HOURS, isCircleWork, settledWork, workOffers, workPieces, type CircleWorkKey, type WorkChoice } from './circle-works.js';
import { GARDEN_KEYS, GARDEN_KINDS, KEEPSAKES, keepsakesDue, type GardenKey } from './garden.js';
import { TOGETHER_EACH, togetherTarget } from './together.js';

const at = (hour: number): Date => new Date(Date.UTC(2027, 0, 4, hour));
const says = (kind: CircleWorkKey, hour: number, joined: number): WorkChoice => ({ kind, at: at(hour), joinedAt: at(joined) });

describe('what a circle chooses between', () => {
  it('offers two different things, the same two each time it is asked', () => {
    for (let i = 0; i < 40; i++) {
      const [a, b] = workOffers(`circle-${i}`, []);
      expect(a).not.toBe(b);
      expect(workOffers(`circle-${i}`, [])).toEqual([a, b]);
    }
  });

  it('gives circles different things to begin with', () => {
    const first = new Set(Array.from({ length: 60 }, (_, i) => workOffers(`circle-${i}`, [])[0]));
    expect(first.size).toBe(CIRCLE_WORKS.length);
  });

  it('offers nothing built before until all are, and brings back the one passed over', () => {
    const built: string[] = [];
    let passed: string | null = null;
    for (let n = 0; n < CIRCLE_WORKS.length; n++) {
      const offers = workOffers('c', built);
      if (n < CIRCLE_WORKS.length - 1) for (const kind of offers) expect(built).not.toContain(kind);
      if (passed) expect(offers).toContain(passed);
      built.push(offers[0]);
      passed = n < CIRCLE_WORKS.length - 1 ? offers[1] : null;
    }
    expect(new Set(built).size).toBe(CIRCLE_WORKS.length);
    expect(workOffers('c', built)[0]).not.toBe(workOffers('c', built)[1]);
  });

  it('puts what its people have from another circle last', () => {
    const [a, b] = workOffers('c', []);
    const now = workOffers('c', [], [a, b, a]);
    expect(now).not.toContain(a);
    expect(now).not.toContain(b);
  });
});

describe('what a circle settles on', () => {
  it('waits for a first choice, and then a day for the others', () => {
    expect(settledWork([], 3, at(0), true)).toBeNull();
    const one = [says('pir', 0, 0)];
    expect(settledWork(one, 3, at(WORK_CHOICE_HOURS - 1))).toBeNull();
    expect(settledWork(one, 3, at(WORK_CHOICE_HOURS))).toBe('pir');
  });

  it('settles at once when everyone has chosen, or when the pieces are there', () => {
    expect(settledWork([says('pir', 0, 0), says('pir', 1, 0)], 2, at(1))).toBe('pir');
    expect(settledWork([says('kela', 0, 0)], 4, at(0), true)).toBe('kela');
  });

  it('follows most of them, and the newest of them in a tie', () => {
    expect(settledWork([says('pir', 0, 0), says('koz', 1, 3), says('pir', 2, 1)], 3, at(2))).toBe('pir');
    expect(settledWork([says('pir', 0, 0), says('koz', 1, 3)], 2, at(1))).toBe('koz');
    expect(settledWork([says('koz', 1, 3), says('pir', 0, 0)], 2, at(1))).toBe('koz');
  });

  it('takes about a week of its people’s days', () => {
    expect(workPieces([TOGETHER_EACH.days, TOGETHER_EACH.days])).toBe(togetherTarget('days', [TOGETHER_EACH.days, TOGETHER_EACH.days]));
    expect(workPieces([6, 6, 6, 6, 6])).toBeLessThanOrEqual(35);
  });
});

describe('what a circle builds, in the garden', () => {
  it('is a keepsake: never sold, and brought to whoever built it, once', () => {
    for (const key of CIRCLE_WORKS) {
      expect(GARDEN_KEYS).toContain(key);
      expect(GARDEN_KINDS[key]).toMatchObject({ family: 'keepsake', currency: null });
      expect(KEEPSAKES[key]).toEqual({ circle: true });
    }
    expect(keepsakesDue(new Set(), { built: new Set(['pir', 'gone']) })).toEqual(['pir']);
    expect(keepsakesDue(new Set<GardenKey>(['pir']), { built: new Set(['pir']) })).toEqual([]);
    expect(keepsakesDue(new Set(), {})).toEqual([]);
  });

  it('knows its own things from others', () => {
    expect(isCircleWork('kani')).toBe(true);
    expect(isCircleWork('kilim')).toBe(false);
    expect(isCircleWork(null)).toBe(false);
  });
});
