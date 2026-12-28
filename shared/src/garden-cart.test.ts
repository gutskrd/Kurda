import { describe, expect, it } from 'vitest';
import { GARDEN_KINDS, KEEPSAKES, keepsakesDue, newGarden, type GardenKey, type GardenThing, type MyGarden } from './garden.js';
import { BUILD_STONES, GARDEN_STONES_MOST, askingOf, askingShown, buildTap, finishMaking, isGardenGood, knownAsking, makesNow, startMaking, wantHow, type GardenAskingKept, type GardenCart } from './garden-asks.js';
import { CART_GEWHER, cartBrings, cartComes, cartDeed, cartGoal, cartsDone, loadCart, unpackCart } from './garden-cart.js';
import { gardenNextStep, gardenStepPlace } from './garden-step.js';

const plant = (kind: GardenKey, share = 1): GardenThing => ({ id: kind, kind, u: 0, v: 0, growth: Math.floor(GARDEN_KINDS[kind].drops * 2 * share), harvests: 0, held: 0, level: 1, worn: null });
const OVEN = askingOf({ asked: 8, stones: BUILD_STONES.oven });
const FULL = askingOf({ asked: 24, stones: GARDEN_STONES_MOST });
const FIELD = [plant('daisies'), plant('tomatoes'), plant('tulips', 0.3), plant('poppies'), plant('hinar', 0.5)];

const withCart = (s: GardenAskingKept, cart: Partial<GardenCart>): GardenAskingKept => ({ ...s, cart: { n: 1, at: 'here', wants: ['daisies', 'bread'], loaded: [], ...cart } });
const loaded = (s: GardenAskingKept, things = FIELD) => {
  const got = loadCart(s, things, s.cart!.n);
  if (typeof got === 'string') throw new Error(got);
  return got;
};
const seen = (asking: GardenAskingKept, things: readonly GardenThing[] = FIELD): MyGarden =>
  ({
    ...newGarden('oak', 'patch', 'well'),
    gewher: 0,
    things: things.map((t) => ({ ...t, stage: t.growth >= GARDEN_KINDS[t.kind].drops * 2 ? 2 : 0, ready: false, toward: null, raise: null })),
    well: null,
    next: null,
    gift: false,
    asking: askingShown(asking),
  }) as unknown as MyGarden;

describe('the village cart', () => {
  it('comes with the first lesson after the oven stands, and asks for one plant and bread', () => {
    expect(cartComes(askingOf({ stones: BUILD_STONES.oven - 1 }), FIELD).cart).toBeUndefined();
    expect(cartComes(OVEN, FIELD).cart).toEqual({ n: 1, at: 'here', wants: ['daisies', 'bread'], loaded: [] });
    // a garden with nothing planted still has its oven
    expect(cartComes(OVEN, []).cart!.wants).toEqual(['bread']);
    // one that stands here waits, whatever is learned
    const here = cartComes(OVEN, FIELD);
    expect(cartComes(here, FIELD)).toBe(here);
  });

  it('asks for what stands in the garden, at most one thing still growing, and something baked or ground', () => {
    let s = cartComes(FULL, FIELD);
    const asked = new Set<string>();
    for (let n = 1; n <= 12; n++) {
      const { wants } = s.cart!;
      expect(s.cart!.n).toBe(n);
      expect(new Set(wants).size, wants.join()).toBe(wants.length);
      expect(wants.length).toBe(n === 1 ? 2 : 3);
      expect(wants.filter(isGardenGood)).toHaveLength(1);
      const plants = wants.filter((w) => !isGardenGood(w));
      expect(plants.every((p) => FIELD.some((t) => t.kind === p))).toBe(true);
      expect(plants.filter((p) => p === 'tulips' || p === 'hinar').length).toBeLessThanOrEqual(1);
      wants.forEach((w) => asked.add(w));
      const back = unpackCart({ ...s, cart: { ...s.cart!, at: 'back' } }, FIELD, n);
      if (typeof back === 'string') throw new Error(back);
      s = back.asking;
    }
    expect([...asked].sort()).toEqual(['bread', 'daisies', 'flour', 'hinar', 'kulice', 'poppies', 'tomatoes', 'tulips']);
  });

  it('is loaded with what there is, leaves once it is full, and is back with the next lesson', () => {
    const s = withCart(OVEN, {});
    const first = loaded(s);
    expect(first.cart).toMatchObject({ at: 'here', loaded: ['daisies'] });
    expect(loadCart(first, FIELD, 1)).toBe('unready');
    expect(loadCart(first, FIELD, 2)).toBe('missing');
    const second = loaded({ ...first, goods: { bread: 3 } });
    expect(second.goods).toEqual({ bread: 2 });
    expect(second.cart).toMatchObject({ at: 'away', loaded: ['daisies', 'bread'] });
    expect(loadCart(second, FIELD, 1)).toBe('missing');
    expect(unpackCart(second, FIELD, 1)).toBe('missing');
    const back = cartComes(second, FIELD);
    expect(back.cart!.at).toBe('back');
    expect(cartComes(back, FIELD)).toBe(back);
    expect(unpackCart(back, FIELD, 1)).toMatchObject({ gewher: CART_GEWHER, asking: { cart: { n: 2, at: 'here', loaded: [] } } });
  });

  it('shows from the start what it brings: gems, and the village’s keepsakes at their count', () => {
    const at = { mesk: KEEPSAKES.mesk.carts!, destar: KEEPSAKES.destar.carts!, sindoq: KEEPSAKES.sindoq.carts! };
    expect(cartGoal({ n: 1 })).toEqual({ keepsake: 'mesk', of: at.mesk, done: 0 });
    expect(cartBrings({ n: at.mesk })).toEqual({ gewher: CART_GEWHER, keepsake: 'mesk' });
    expect(cartBrings({ n: at.mesk + 1 })).toEqual({ gewher: CART_GEWHER, keepsake: null });
    expect(cartGoal({ n: at.mesk + 1 })).toEqual({ keepsake: 'destar', of: at.destar, done: at.mesk });
    expect(cartGoal({ n: at.sindoq + 1 })).toBeNull();
    expect(keepsakesDue(new Set(), { carts: at.mesk - 1 })).toEqual([]);
    expect(keepsakesDue(new Set(['mesk']), { carts: at.destar })).toEqual(['destar']);
    expect(cartsDone(undefined)).toBe(0);
  });

  it('is kept and read back, and its count outlives a wish this version does not know', () => {
    const s = withCart(OVEN, { n: 7, loaded: ['daisies'] });
    expect(askingOf(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(askingShown(s).cart).toEqual(s.cart);
    expect(askingOf({ cart: { n: 7, at: 'here', wants: ['cheese'], loaded: ['cheese'] } }).cart).toEqual({ n: 7, at: 'away', wants: [], loaded: [] });
    for (const cart of [null, 'cart', {}, { n: 0 }]) expect(askingOf({ cart }).cart).toBeUndefined();
    const shown = askingShown(s);
    expect(knownAsking(shown)).toBe(shown);
    expect(knownAsking({ ...shown, cart: { n: 2, at: 'here', wants: ['daisies', 'cheese' as never], loaded: [] } }).cart!.wants).toEqual(['daisies']);
  });

  it('says what can be done for it: unpack, load, or set the oven or the mill to work', () => {
    expect(cartDeed(seen(OVEN))).toBeNull();
    expect(cartDeed(seen(withCart(OVEN, { at: 'back' })))).toEqual({ do: 'unpack' });
    expect(cartDeed(seen(withCart(OVEN, { at: 'away' })))).toBeNull();
    expect(cartDeed(seen(withCart(OVEN, {})))).toEqual({ do: 'load', wants: ['daisies'] });
    const bread = withCart(OVEN, { loaded: ['daisies'] });
    expect(cartDeed(seen(bread))).toEqual({ do: 'make', build: 'oven', good: 'bread' });
    expect(cartDeed(seen({ ...bread, making: { oven: 'bread' } }))).toBeNull();
    // biscuits are baked for the village too, from flour the mill grinds first
    const biscuits = withCart(FULL, { wants: ['kulice'] });
    expect(cartDeed(seen(biscuits))).toEqual({ do: 'make', build: 'mill', good: 'flour' });
    expect(makesNow({ ...biscuits, goods: { flour: 1 } }, 'oven')).toBe('kulice');
    expect(buildTap(seen({ ...biscuits, goods: { flour: 1 } }), 'oven')).toEqual({ do: 'make', good: 'kulice' });
    expect(makesNow(withCart({ ...FULL, goods: { flour: 1 } }, { wants: ['kulice'], loaded: ['kulice'], at: 'away' }), 'oven')).toBe('bread');
  });

  it('can be answered by baking alone, however little is planted', () => {
    let s = cartComes(FULL, []);
    for (let n = 1; n <= 6; n++) {
      for (let lessons = 0; s.cart!.at === 'here'; lessons++) {
        expect(lessons).toBeLessThan(4);
        const deed = cartDeed(seen(s, []));
        if (deed?.do === 'load') s = loaded(s, []);
        else {
          if (deed?.do === 'make') s = (startMaking(s, deed.build) as { asking: GardenAskingKept }).asking;
          s = finishMaking(s).asking;
        }
      }
      const back = unpackCart(cartComes(s, []), [], n);
      s = (back as { asking: GardenAskingKept }).asking;
    }
    expect(cartsDone(s.cart)).toBe(6);
  });

  it('takes its turn among the steps: unpacked before Hevalo is answered, loaded after', () => {
    const asks = { waiting: [{ n: 9, wants: ['poppies' as const], given: [] }] };
    const step = (s: GardenAskingKept) => {
      const g = seen(s);
      const next = gardenNextStep(g);
      return [next, gardenStepPlace(g, next)];
    };
    expect(step({ ...withCart(OVEN, { at: 'back' }), ...asks })).toEqual(['unpack', 'cart']);
    expect(step({ ...withCart(OVEN, {}), ...asks })).toEqual(['give', null]);
    expect(step(withCart(OVEN, {}))).toEqual(['load', 'cart']);
    expect(step(withCart(OVEN, { loaded: ['daisies'] }))).toEqual(['bake', 'oven']);
    expect(step(withCart(OVEN, { at: 'away' }))[0]).toBe('learn');
    const g = seen(withCart(OVEN, { wants: ['daisies', 'tulips', 'bread'], loaded: ['daisies'] }));
    expect(g.asking!.cart!.wants.map((w) => wantHow(g, { given: g.asking!.cart!.loaded }, w))).toEqual(['given', 'grow', 'make']);
  });
});
