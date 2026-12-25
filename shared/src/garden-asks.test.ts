import { describe, expect, it } from 'vitest';
import { GARDEN_KINDS, newGarden, type GardenKey, type GardenStage, type GardenThing } from './garden.js';
import {
  ASK_GEWHER,
  ASKS_WAITING_MOST,
  ASKED_KINDS,
  BUILD_STONES,
  FEAST_GEWHER,
  GARDEN_BUILDS,
  GARDEN_GOODS,
  GARDEN_STONES_MOST,
  GOODS_MOST,
  askDeed,
  askFor,
  askMore,
  askShown,
  askingOf,
  buildAt,
  buildNow,
  buildTap,
  finishMaking,
  giveWant,
  isGardenGood,
  knownAsking,
  makesNow,
  startMaking,
  swapAsk,
  wantHow,
  type GardenAsk,
  type GardenAsking,
  type GardenAskingKept,
  type GardenGiven,
  type GardenWant,
} from './garden-asks.js';
import { gardenStepPlace, gardenStepThing, gardenTap, gardenNextStep } from './garden-step.js';
import type { MyGarden } from './garden.js';
import type { GardenVisitorKey } from './garden-visitors.js';

const grown = (kind: GardenKey, n = 0): GardenThing => ({ id: `${kind}${n}`, kind, u: n, v: 0, growth: GARDEN_KINDS[kind].drops * 2, harvests: 0, held: 0, level: 1, worn: null });
const START = askingOf({});
const PLOT = [grown('tomatoes'), grown('tulips', 1), grown('apple', 2)];
const given = (r: GardenGiven | string): GardenGiven => {
  if (typeof r === 'string') throw new Error(r);
  return r;
};
/** The garden as the app has it. */
const seen = (asking: GardenAsking, things: readonly GardenThing[], over: Partial<MyGarden> = {}): MyGarden =>
  ({
    level: 1,
    water: 0,
    poured: 0,
    gewher: 0,
    zer: 0,
    next: null,
    well: null,
    things: things.map((t) => ({ id: t.id, kind: t.kind, u: t.u, v: t.v, stage: (t.growth >= GARDEN_KINDS[t.kind].drops * 2 ? 2 : 0) as GardenStage, ready: t.held > 0, toward: null, raise: null })),
    asking,
    ...over,
  }) as unknown as MyGarden;
/** One learning day: a lesson finishes what is being made and brings an ask, then everything that can be done for him is. */
function day(s: GardenAskingKept, things: readonly GardenThing[]): { s: GardenAskingKept; done: Array<{ n: number; wants: GardenWant[]; gewher: number }> } {
  let now = askMore(finishMaking(s).asking, things);
  const done: Array<{ n: number; wants: GardenWant[]; gewher: number }> = [];
  for (let deed = askDeed(seen(now, things)); deed; deed = askDeed(seen(now, things))) {
    if (deed.do === 'make') {
      const made = startMaking(now, deed.build);
      if (typeof made === 'string') throw new Error(made);
      now = made.asking;
      continue;
    }
    const got = given(giveWant(now, things, deed.ask.n, deed.want));
    if (got.done) done.push({ n: deed.ask.n, wants: deed.ask.wants, gewher: got.gewher });
    now = got.asking;
  }
  return { s: now, done };
}

describe('what Hevalo asks for', () => {
  it('asks a new garden for its tomatoes, which a little water ripens, and is answered once they are', () => {
    const fresh = newGarden('oak', 'patch', 'well').things;
    const s = askMore(START, fresh);
    expect(s.waiting).toEqual([{ n: 1, wants: ['tomatoes'], given: [] }]);
    expect(giveWant(s, fresh, 1, 'tomatoes')).toBe('unready');
    expect(wantHow(seen(s, fresh), s.waiting[0]!, 'tomatoes')).toBe('grow');
    const got = given(giveWant(s, [grown('tomatoes')], 1, 'tomatoes'));
    expect(got).toMatchObject({ done: true, gewher: ASK_GEWHER, build: 'oven', stands: false });
    expect(got.asking).toMatchObject({ waiting: [], stones: 1 });
  });

  it('asks only for what the learner has, and for something else each time', () => {
    let s = START;
    const asked: GardenWant[] = [];
    for (let i = 0; i < 6; i++) {
      s = askMore(s, PLOT);
      const { n, wants } = s.waiting[0]!;
      asked.push(...wants);
      s = given(giveWant(s, PLOT, n, wants[0]!)).asking;
    }
    expect(asked).toEqual(['apple', 'tulips', 'tomatoes', 'apple', 'tulips', 'tomatoes']);
  });

  it('never asks for something that stands in the shed, or for a thing nobody can hand over', () => {
    const s = askMore(START, [{ ...grown('roses'), u: null, v: null }, grown('beru', 1), grown('well', 2), grown('bench', 3)]);
    expect(s).toBe(START);
  });

  it('lets a few asks wait for as long as they like, and no more', () => {
    let s = START;
    for (let i = 0; i < 9; i++) s = askMore(s, PLOT);
    expect(s.waiting.map((a) => a.n)).toEqual([1, 2, 3]);
    expect(s.waiting).toHaveLength(ASKS_WAITING_MOST);
  });

  it('can be asked for something else for nothing, and says so when there is nothing else', () => {
    const s = askMore(START, PLOT);
    const other = swapAsk(s, PLOT, 1) as GardenAskingKept;
    expect(other.waiting).toEqual([{ n: 1, wants: ['tulips'], given: [] }]);
    expect(swapAsk(s, [grown('apple')], 1)).toBe('only');
    expect(swapAsk(s, PLOT, 7)).toBe('missing');
    const two: GardenAskingKept = { ...START, waiting: [{ n: 11, wants: ['apple', 'tulips'], given: ['apple'] }] };
    expect((swapAsk(two, PLOT, 11) as GardenAskingKept).waiting[0]).toEqual({ n: 11, wants: ['apple', 'tomatoes'], given: ['apple'] });
  });

  it('takes the same thing once', () => {
    const s = askMore(START, PLOT);
    const once = given(giveWant(s, PLOT, 1, 'apple'));
    expect(giveWant(once.asking, PLOT, 1, 'apple')).toBe('missing');
    expect(giveWant(s, PLOT, 1, 'tulips')).toBe('missing');
  });
});

describe('what his stones build', () => {
  it('builds the oven first and the mill after it, and nothing past that', () => {
    expect(buildAt('oven', 5)).toEqual({ laid: 5, of: BUILD_STONES.oven, stands: false });
    expect(buildAt('mill', 5).laid).toBe(0);
    expect(buildNow(BUILD_STONES.oven)).toBe('mill');
    expect(buildAt('mill', BUILD_STONES.oven + 3)).toMatchObject({ laid: 3, stands: false });
    expect(buildNow(GARDEN_STONES_MOST)).toBeNull();
    const full = askMore({ ...START, stones: GARDEN_STONES_MOST, lately: [...GARDEN_GOODS] }, PLOT);
    expect(given(giveWant(full, PLOT, 1, full.waiting[0]!.wants[0]!))).toMatchObject({ done: true, gewher: ASK_GEWHER, build: null, asking: { stones: GARDEN_STONES_MOST } });
  });

  it('bakes what is lit today for after the next lesson, once', () => {
    const s: GardenAskingKept = { ...START, stones: BUILD_STONES.oven };
    const lit = startMaking(s, 'oven');
    if (typeof lit === 'string') throw new Error(lit);
    expect(lit.good).toBe('bread');
    expect(startMaking(lit.asking, 'oven')).toBe('busy');
    const next = finishMaking(lit.asking);
    expect(next).toMatchObject({ made: ['bread'], asking: { making: {}, goods: { bread: 1 } } });
    expect(finishMaking(next.asking).made).toEqual([]);
    expect(startMaking(s, 'mill')).toBe('unbuilt');
    expect(makesNow({ ...s, goods: { bread: GOODS_MOST } }, 'oven')).toBe('full');
  });

  it('bakes the festival biscuits when he asks for them, from the mill’s flour', () => {
    const wants = (goods: GardenAsking['goods']): GardenAskingKept => ({ ...START, stones: GARDEN_STONES_MOST, waiting: [{ n: 30, wants: ['kulice'], given: [] }], goods });
    expect(askDeed(seen(wants({}), PLOT))).toMatchObject({ do: 'make', build: 'mill', good: 'flour' });
    expect(askDeed(seen(wants({ flour: 1 }), PLOT))).toMatchObject({ do: 'make', build: 'oven', good: 'kulice' });
    const lit = startMaking(wants({ flour: 1 }), 'oven');
    expect(lit).toMatchObject({ good: 'kulice', asking: { goods: { flour: 0 } } });
    expect(makesNow(wants({ kulice: 1, flour: 1 }), 'oven')).toBe('bread');
  });

  it('keeps every learner answering: whatever he asks through a year of days can be done, the oven after eight and the mill after twenty-four', () => {
    for (const things of [PLOT, [grown('tomatoes')], ASKED_KINDS.map((k, i) => grown(k, i))]) {
      let s = START;
      let answered = 0;
      const asked = new Set<GardenWant>();
      const feasts: number[] = [];
      let oven = 0;
      let mill = 0;
      let slowest = 0;
      for (let d = 1; d <= 365; d++) {
        const out = day(s, things);
        s = out.s;
        answered += out.done.length;
        for (const one of out.done) {
          one.wants.forEach((w) => asked.add(w));
          expect(new Set(one.wants).size, `ask ${one.n}`).toBe(one.wants.length);
          if (one.gewher === FEAST_GEWHER) feasts.push(one.n);
        }
        if (!oven && buildAt('oven', s.stones).stands) oven = d;
        if (!mill && buildAt('mill', s.stones).stands) mill = d;
        slowest = Math.max(slowest, s.waiting.length);
      }
      expect(oven).toBe(8);
      expect(mill).toBeGreaterThanOrEqual(24);
      expect(mill).toBeLessThanOrEqual(27);
      expect(slowest).toBeLessThan(ASKS_WAITING_MOST);
      expect(answered).toBeGreaterThan(360);
      for (const good of GARDEN_GOODS) expect(asked, good).toContain(good);
      for (const t of things) expect(asked, t.kind).toContain(t.kind);
      if (things.length >= 3) expect(feasts.slice(0, 3)).toEqual([28, 35, 42]);
    }
  });

  it('asks for bread as soon as the oven stands', () => {
    let s = START;
    for (let d = 1; d <= 8; d++) s = day(s, PLOT).s;
    expect(s.stones).toBe(BUILD_STONES.oven);
    s = askMore(s, PLOT);
    expect(s.waiting).toEqual([{ n: 9, wants: ['bread'], given: [] }]);
    expect(wantHow(seen(s, PLOT), s.waiting[0]!, 'bread')).toBe('make');
  });
});

describe('the asks in the garden', () => {
  const s = askMore({ ...START, stones: BUILD_STONES.oven, lately: ['bread'] }, PLOT);

  it('leads from the thing he asks for to handing it over, after what is ready is picked', () => {
    const g = seen(s, PLOT);
    expect(gardenNextStep(g)).toBe('give');
    expect(gardenStepThing(g, 'give', false)).toBe('apple2');
    expect(gardenStepPlace(g, 'give')).toBeNull();
    const apple = g.things.find((t) => t.kind === 'apple')!;
    expect(gardenTap(g, apple)).toBe('give');
    expect(gardenTap(g, { ...apple, ready: true })).toBe('pick');
    expect(gardenTap(g, g.things[0]!)).toBe('open');
    expect(askFor(g, 'apple')?.n).toBe(1);
    expect(askFor(g, 'bench')).toBeNull();
  });

  it('leads to the oven for bread, then to a lesson, then back to it for the loaf', () => {
    const wants = { ...START, stones: BUILD_STONES.oven, waiting: [{ n: 9, wants: ['bread' as const], given: [] }] };
    const cold = seen(wants, PLOT);
    expect(gardenNextStep(cold)).toBe('make');
    expect(gardenStepPlace(cold, 'make')).toBe('oven');
    expect(buildTap(cold, 'oven')).toEqual({ do: 'make', good: 'bread' });
    expect(buildTap(cold, 'mill')).toEqual({ do: 'open' });
    const baking = seen({ ...wants, making: { oven: 'bread' } }, PLOT);
    expect(askDeed(baking)).toBeNull();
    expect(wantHow(baking, wants.waiting[0]!, 'bread')).toBe('lesson');
    expect(buildTap(baking, 'oven')).toEqual({ do: 'open' });
    const ready = seen({ ...wants, goods: { bread: 1 } }, PLOT);
    expect(gardenNextStep(ready)).toBe('give');
    expect(gardenStepPlace(ready, 'give')).toBe('oven');
    expect(buildTap(ready, 'oven')).toMatchObject({ do: 'give', want: 'bread' });
  });

  it('shows the ask something can be done for, and lights the oven for its own sake when he waits for nothing', () => {
    const two = seen({ ...START, stones: 3, waiting: [{ n: 1, wants: ['roses'], given: [] }, { n: 2, wants: ['tulips'], given: [] }] }, PLOT);
    expect(askShown(two)?.n).toBe(2);
    const none = seen({ ...START, stones: BUILD_STONES.oven }, PLOT);
    expect(askShown(none)).toBeNull();
    expect(gardenNextStep(none)).not.toBe('make');
    expect(buildTap(none, 'oven')).toEqual({ do: 'make', good: 'bread' });
  });

  it('leaves a garden from a server that knows no asks as it was', () => {
    const g = seen(s, PLOT, { asking: undefined });
    expect(askDeed(g)).toBeNull();
    expect(gardenNextStep(g)).toBe('learn');
    expect(gardenTap(g, g.things[2]!)).toBe('open');
  });
});

describe('the asks as they are kept', () => {
  it('reads back what was written, and starts afresh from nothing', () => {
    const s = askMore({ ...START, stones: 9, goods: { bread: 2 }, making: { oven: 'bread' } }, PLOT);
    expect(askingOf(JSON.parse(JSON.stringify(s)))).toEqual(s);
    for (const raw of [null, undefined, 'x', 3, {}]) expect(askingOf(raw)).toEqual(START);
  });

  it('leaves out an ask for something it does not know, and keeps the very one it knows whole', () => {
    const newer = { waiting: [{ n: 1, wants: ['cheese'], given: [] }, { n: 2, wants: ['tulips'], given: [] }], stones: 30, making: { oven: 'pie' }, goods: { cheese: 1, bread: 1 } } as unknown as GardenAsking;
    expect(knownAsking(newer)).toEqual({ waiting: [{ n: 2, wants: ['tulips'], given: [] }], stones: GARDEN_STONES_MOST, making: {}, goods: { bread: 1 } });
    const known: GardenAsking = { waiting: [{ n: 2, wants: ['tulips'], given: [] }], stones: 3, making: {}, goods: {} };
    expect(knownAsking(known)).toBe(known);
  });

  it('names a place for every good, and a good for every place', () => {
    expect(GARDEN_BUILDS).toEqual(['oven', 'mill']);
    expect(GARDEN_GOODS.every((good) => isGardenGood(good))).toBe(true);
    expect(ASKED_KINDS.some((kind) => isGardenGood(kind))).toBe(false);
  });
});

describe('an animal that asks', () => {
  /** What was asked over many learning days, everything answered as it comes. */
  const asked = (things: readonly GardenThing[], came: readonly GardenVisitorKey[], days = 60): GardenAsk[] => {
    let s = START;
    const all: GardenAsk[] = [];
    for (let i = 0; i < days; i++) {
      s = askMore(finishMaking(s).asking, things, came);
      const ask = s.waiting.at(-1)!;
      if (ask.n !== all.at(-1)?.n) all.push(ask);
      s = { ...s, waiting: [] };
    }
    return all;
  };

  it('is one that came and would like something the garden has, every third time from the sixth', () => {
    const all = asked([...PLOT, grown('cabbage', 3), grown('poppies', 4)], ['tortoise', 'cat', 'hare', 'hedgehog', 'ladybird']);
    const theirs = all.filter((a) => a.who);
    expect(theirs.map((a) => a.n).slice(0, 3)).toEqual([6, 9, 12]);
    // The cat asks for nothing, and there are no roses for the ladybird.
    expect(new Set(theirs.map((a) => a.who))).toEqual(new Set(['tortoise', 'hare', 'hedgehog']));
    for (const a of theirs) expect(a.wants).toEqual([{ tortoise: 'cabbage', hare: 'poppies', hedgehog: 'apple' }[a.who as 'hare']]);
    for (const a of all.filter((x) => !x.who)) expect(a.n % 3 !== 0 || a.n < 6 || a.wants.length === 3).toBe(true);
  });

  it('is nobody while none came, or while the garden has nothing they would like', () => {
    expect(asked(PLOT, []).some((a) => a.who)).toBe(false);
    expect(asked([grown('tomatoes')], ['tortoise', 'hare']).some((a) => a.who)).toBe(false);
  });

  it('is answered like Hevalo, with a stone and the gems, and gives way to him when swapped', () => {
    const s: GardenAskingKept = { ...START, asked: 6, waiting: [{ n: 6, wants: ['cabbage'], given: [], who: 'tortoise' }] };
    const things = [...PLOT, grown('cabbage', 3)];
    expect(given(giveWant(s, things, 6, 'cabbage'))).toMatchObject({ done: true, gewher: ASK_GEWHER, build: 'oven' });
    const other = swapAsk(s, things, 6) as GardenAskingKept;
    expect(other.waiting).toHaveLength(1);
    expect(other.waiting[0]).not.toHaveProperty('who');
    expect(other.waiting[0]!.wants).not.toContain('cabbage');
  });

  it('is kept by name, and an animal this version does not know leaves the asking to Hevalo', () => {
    const waiting = [{ n: 6, wants: ['cabbage'], given: [], who: 'tortoise' }] as GardenAsk[];
    const kept = { ...START, waiting };
    expect(askingOf(JSON.parse(JSON.stringify(kept))).waiting).toEqual(waiting);
    expect(knownAsking(kept)).toBe(kept);
    const newer = { ...START, waiting: [{ ...waiting[0]!, who: 'dragon' as GardenVisitorKey }] };
    expect(knownAsking(newer).waiting).toEqual([{ n: 6, wants: ['cabbage'], given: [] }]);
  });
});
