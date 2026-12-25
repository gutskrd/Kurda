import { describe, expect, it } from 'vitest';
import { GARDEN_KINDS, GARDEN_SIDE, isOpen, type GardenKey, type GardenLevel, type GardenStage } from './garden.js';
import { GARDEN_STONES_MOST } from './garden-asks.js';
import { STARTER_SHELF } from './garden-week.js';
import {
  GARDEN_VISITORS,
  VISITORS_SHOWN,
  VISITOR_LIKES,
  VISITOR_TURN,
  WAITING_PLACE,
  cameOf,
  hasLiked,
  likeHow,
  visitorSpots,
  visitorsOn,
  waitingVisitor,
  type GardenVisitorKey,
  type VisitedGarden,
} from './garden-visitors.js';

const at = (kind: GardenKey, u: number | null = 0, v: number | null = 0, stage: GardenStage = 2): VisitedGarden['things'][number] => ({ kind, u, v, stage });
const hill = (things: VisitedGarden['things'], stones = 0, level: GardenLevel = 3) => ({ things, asking: { stones }, level });

describe('the animals of a garden', () => {
  it('each like something of the garden that can be had for gems or built, never for Zêr', () => {
    for (const kind of GARDEN_VISITORS) {
      expect(VISITOR_LIKES[kind].length, kind).toBeGreaterThan(0);
      for (const like of VISITOR_LIKES[kind]) if (like !== 'flower' && like !== 'mill' && like !== 'wheat') expect(GARDEN_KINDS[like].currency, `${kind} ${like}`).toBe('gewher');
    }
  });

  it('wait one at a time, first those a garden’s first week can bring', () => {
    const came: GardenVisitorKey[] = [];
    const order: GardenVisitorKey[] = [];
    for (let next = waitingVisitor(hill([]), came); next; next = waitingVisitor(hill([]), came)) {
      expect(next.ready, next.kind).toBe(false);
      order.push(next.kind);
      came.push(next.kind);
    }
    expect(new Set(order)).toEqual(new Set(GARDEN_VISITORS));
    // The first comes for the gift flower, the second for a crop of the starter shelf.
    expect(order[0]).toBe('butterflies');
    expect(STARTER_SHELF).toContain(VISITOR_LIKES[order[1]!][0]);
  });

  it('come only for what stands grown, and the one that finds it comes before its turn', () => {
    expect(waitingVisitor(hill([at('tulips', 1, 1, 1)]), [])).toEqual({ kind: 'butterflies', likes: [{ like: 'flower', there: false }], ready: false });
    expect(waitingVisitor(hill([at('tulips', null, null)]), [])!.ready).toBe(false);
    expect(waitingVisitor(hill([at('tulips')]), [])).toMatchObject({ kind: 'butterflies', ready: true });
    expect(waitingVisitor(hill([at('behiv')]), ['butterflies'])).toMatchObject({ kind: 'woodpecker', ready: true });
    expect(waitingVisitor(hill([]), [...GARDEN_VISITORS])).toBeNull();
  });

  it('that like two things wait for both, and tell which is there', () => {
    const rest = GARDEN_VISITORS.filter((k) => k !== 'nightingale');
    expect(waitingVisitor(hill([at('roses')]), rest)).toEqual({
      kind: 'nightingale',
      likes: [
        { like: 'roses', there: true },
        { like: 'hinar', there: false },
      ],
      ready: false,
    });
    expect(waitingVisitor(hill([at('roses'), at('hinar', 1)]), rest)!.ready).toBe(true);
  });

  it('come to the mill once its last stone is laid', () => {
    for (const like of ['mill', 'wheat'] as const) {
      expect(hasLiked(hill([], GARDEN_STONES_MOST - 1), like)).toBe(false);
      expect(hasLiked(hill([], GARDEN_STONES_MOST), like)).toBe(true);
    }
    expect(hasLiked({ things: [] }, 'mill')).toBe(false);
  });

  it('are read back in the order they came, without what this version does not know', () => {
    expect(cameOf(['hare', 'dragon', 'cat', 'hare', 4])).toEqual(['hare', 'cat']);
    expect(cameOf(null)).toEqual([]);
  });

  it('stand on the hill a few at a time, all of them within a few days, and whoever has something to do there first', () => {
    const came = GARDEN_VISITORS.slice(0, 8);
    expect(visitorsOn(came.slice(0, 2), '2027-05-01')).toHaveLength(2);
    const days = Array.from({ length: 8 }, (_, i) => visitorsOn(came, `2027-05-0${i + 1}`));
    for (const day of days) expect(new Set(day).size).toBe(VISITORS_SHOWN);
    expect(new Set(days.flat())).toEqual(new Set(came));
    expect(visitorsOn(came, '2027-05-01')).toEqual(days[0]);
    expect(visitorsOn(came, '2027-05-01', ['stork', 'cat', 'stork']).slice(0, 2)).toEqual(['stork', 'cat']);
    // One that never came is not shown, whoever asks for it.
    expect(visitorsOn(came, '2027-05-01', ['hare'])).not.toContain('hare');
    expect(visitorsOn([], '2027-05-01')).toEqual([]);
    expect(visitorsOn(came, 'not a day')).toHaveLength(VISITORS_SHOWN);
  });
});

describe('how what they like is to be had', () => {
  const garden = (things: Array<VisitedGarden['things'][number] & { id: string }>, stones = 0) => ({ things, asking: { stones } });
  const its = (id: string, ...rest: Parameters<typeof at>) => ({ ...at(...rest), id });

  it('is there, or grows here with water, or waits in the shed, or is for sale', () => {
    expect(likeHow(garden([its('a', 'cabbage')]), 'cabbage')).toEqual({ how: 'there' });
    expect(likeHow(garden([its('a', 'cabbage', 1, 1, 0), its('b', 'cabbage', 2, 2, 1), its('c', 'cabbage', null, null)]), 'cabbage')).toEqual({ how: 'grow', id: 'b' });
    expect(likeHow(garden([its('a', 'cabbage', null, null)]), 'cabbage')).toEqual({ how: 'shed' });
    expect(likeHow(garden([its('a', 'tomatoes')]), 'cabbage')).toEqual({ how: 'buy' });
    expect(likeHow(garden([its('a', 'irises', 1, 1, 1)]), 'flower')).toEqual({ how: 'grow', id: 'a' });
  });

  it('is built with Hevalo’s stones for what the mill has', () => {
    expect(likeHow(garden([], 3), 'mill')).toEqual({ how: 'build' });
    expect(likeHow(garden([], GARDEN_STONES_MOST), 'wheat')).toEqual({ how: 'there' });
  });

  it('is asked of every animal once, whichever turn it has', () => {
    expect([...VISITOR_TURN].sort()).toEqual([...GARDEN_VISITORS].sort());
  });
});

describe('where they stand', () => {
  const full = (level: GardenLevel): VisitedGarden['things'] => {
    const things = [];
    for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) if (isOpen(u, v, level)) things.push(at('tomatoes', u, v));
    return things;
  };

  it('is beside what they like, before it when that square is free', () => {
    expect(visitorSpots(['tortoise'], hill([at('cabbage', 3, 3)]))).toEqual([{ kind: 'tortoise', u: 3, v: 4 }]);
    expect(visitorSpots(['tortoise'], hill([at('cabbage', 3, 3), at('tulips', 3, 4)]))).toEqual([{ kind: 'tortoise', u: 4, v: 3 }]);
  });

  it('is where no tree hides it, beside what it likes when it can be seen there', () => {
    // A grown tree straight before the free square by the bench: the cat sits at its other side.
    expect(visitorSpots(['cat'], hill([at('bench', 2, 2), at('beru', 3, 4)]))).toEqual([{ kind: 'cat', u: 3, v: 2 }]);
    // Every square by the bench is behind a tree but one that is only half hidden.
    const [cat] = visitorSpots(['cat'], hill([at('bench', 3, 3), at('beru', 4, 5), at('kaj', 5, 4), at('bi', 5, 5)]));
    expect(Math.max(Math.abs(cat!.u - 3), Math.abs(cat!.v - 3))).toBe(1);
    // A sapling hides nothing.
    expect(visitorSpots(['cat'], hill([at('bench', 2, 2), at('beru', 3, 4, 0)]))).toEqual([{ kind: 'cat', u: 2, v: 3 }]);
    // With no bench it is the front-most square in full sight.
    expect(visitorSpots(['cat'], hill([at('beru', 6, 6)]))).toEqual([{ kind: 'cat', u: 4, v: 6 }]);
  });

  it('stays beside a crop that was just picked and grows again', () => {
    expect(visitorSpots(['tortoise'], hill([at('cabbage', 3, 3, 0)]))).toEqual([{ kind: 'tortoise', u: 3, v: 4 }]);
  });

  it('is never on something, nor two on one square, whatever stands there', () => {
    const things = [at('cabbage', 3, 3), at('roses', 3, 2), at('hinar', 6, 6), at('bench', null, null)];
    const spots = visitorSpots(['tortoise', 'nightingale', 'cat', 'ladybird'], hill(things));
    const used = [...things, ...spots].filter((s) => s.u !== null).map((s) => `${s.u},${s.v}`);
    expect(new Set(used).size).toBe(used.length);
    // With no bench on the hill the cat takes the square nearest its front that the tree there leaves in sight.
    expect(spots[2]).toEqual({ kind: 'cat', u: 4, v: 6 });
  });

  it('is on open land only, and before the front corner of a hill with no square left', () => {
    for (const level of [1, 2, 3] as const) {
      const spots = visitorSpots(['cat', 'stork', 'hedgehog'], hill(full(level), 0, level));
      expect(new Set(spots.map((s) => `${s.u},${s.v}`)).size).toBe(3);
      for (const s of spots) expect(isOpen(s.u, s.v, level), `${level} ${s.kind}`).toBe(false);
      const [first] = visitorSpots(['cat'], hill([], 0, level));
      expect(isOpen(first!.u, first!.v, level)).toBe(true);
    }
  });

  it('is by the mill for those that like its pool and its wheat, clear of the land', () => {
    const spots = visitorSpots(['frog', 'hen', 'duck'], hill([at('irises', 3, 3)], GARDEN_STONES_MOST));
    expect(new Set(spots.map((s) => `${s.u},${s.v}`)).size).toBe(3);
    for (const s of spots) expect(s.v, s.kind).toBeLessThan(0);
    // A tree on the land before the pool would hide the frog there, so it comes onto the land; the hen still pecks by the wheat.
    const [frog, hen] = visitorSpots(['frog', 'hen'], hill([at('beru', 5, 0)], GARDEN_STONES_MOST));
    expect(isOpen(frog!.u, frog!.v, 3)).toBe(true);
    expect(hen!.v).toBeLessThan(0);
  });

  it('is off the land for the one still to come, at every size of the hill', () => {
    const [u, v] = WAITING_PLACE;
    expect(isOpen(Math.round(u), Math.round(v), 3)).toBe(false);
    expect(u).toBeLessThan(-0.5);
  });
});
