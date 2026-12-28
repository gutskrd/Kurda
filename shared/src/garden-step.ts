/**
 * What the garden suggests next, said in a line under it, and what a single tap on a thing does. It never presses gems out
 * of a learner who is saving for land: a wider hill is what gives everything after it a place.
 */
import { GARDEN_KINDS, GARDEN_MOST, ownedOf, type GardenKey, type GardenThingView, type MyGarden } from './garden.js';
import { GOOD_FROM, askDeed, askFor, isGardenGood, type GardenBuild } from './garden-asks.js';
import { cartDeed } from './garden-cart.js';
import { SEED_SHOP_SECTIONS, seedShelf } from './garden-shop.js';

/** The one thing most worth doing in a garden now. */
export type GardenStep = 'gift' | 'pick' | 'unpack' | 'give' | 'load' | 'pour' | 'fetch' | 'make' | 'bake' | 'land' | 'plant' | 'raise' | 'save' | 'wait' | 'learn';

/** The kinds on the stall today that the gems held can buy and the garden still has room for by count. */
export function gardenBuys(g: Pick<MyGarden, 'gewher' | 'things' | 'days' | 'today' | 'zerBuys'>): GardenKey[] {
  return SEED_SHOP_SECTIONS.flatMap((section) => seedShelf(section, { days: g.days, today: g.today, zerBuys: g.zerBuys }).open).filter((key) => {
    const kind = GARDEN_KINDS[key];
    return kind.currency === 'gewher' && kind.price <= g.gewher && ownedOf(g, key) < GARDEN_MOST[key];
  });
}

/** What a thing may be raised with now: enough gems, and still enough left for the land being saved for. */
const mayRaise = (g: MyGarden, t: GardenThingView): boolean =>
  t.stage === 2 && t.raise !== null && t.raise.of !== 'look' && g.gewher - t.raise.gewher >= (g.next?.price ?? 0);

/**
 * What to do next: choose the gift flower while it waits, pick what waits, unpack the village's cart, hand Hevalo what he
 * asks for, load the cart, pour the water held, fetch from a full well while something drinks, set the oven or the mill
 * to work for him (`make`) or for the village (`bake`), open land once it can be,
 * plant while the stall has something the gems buy and a square is free, raise a grown harvest thing or the well with what
 * the next land does not need, and otherwise save for that land. Then wait for the well while something still drinks, or
 * learn, which brings the gems. A finer look for its beauty alone is the learner's own choice and is never pressed on them.
 */
export function gardenNextStep(g: MyGarden): GardenStep {
  const standing = g.things.filter((t) => t.u !== null && t.v !== null);
  const thirsty = standing.some((t) => t.toward !== null && !t.ready);
  const deed = askDeed(g)?.do;
  const cart = cartDeed(g)?.do;
  if (g.gift) return 'gift';
  if (standing.some((t) => t.ready && t.kind !== 'well')) return 'pick';
  if (cart === 'unpack') return 'unpack';
  if (deed === 'give') return 'give';
  if (cart === 'load') return 'load';
  if (g.water > 0 && thirsty) return 'pour';
  if (thirsty && g.well?.readyIn === 0) return 'fetch';
  if (deed === 'make') return 'make';
  if (cart === 'make') return 'bake';
  if (g.next && g.next.dropsLeft === 0 && g.gewher >= g.next.price) return 'land';
  const squares = (2 * g.level + 1) ** 2;
  if (standing.length < squares && gardenBuys(g).length > 0) return 'plant';
  if (standing.some((t) => mayRaise(g, t))) return 'raise';
  if (g.next && g.gewher < g.next.price && standing.length >= squares) return 'save';
  return thirsty ? 'wait' : 'learn';
}

/** What one tap on a thing in the learner's own garden does: picks what is ready, fetches a full well, hands Hevalo what he asks for, or opens it. */
export type GardenTap = 'pick' | 'fetch' | 'give' | 'open';

export function gardenTap(g: MyGarden, t: GardenThingView): GardenTap {
  if (t.u === null || t.v === null) return 'open';
  if (t.kind === 'well') return g.well?.id === t.id && g.well.readyIn === 0 ? 'fetch' : 'open';
  if (t.ready) return 'pick';
  return t.stage === 2 && askFor(g, t.kind) ? 'give' : 'open';
}

/**
 * The thing the next step is done on, for the apps to point at: what is ready to pick, what Hevalo asks for, the full well,
 * a thirsty plant while watering is still a tap on each plant, or what the gems can raise. Null where the step is a button
 * instead.
 */
export function gardenStepThing(g: MyGarden, step: GardenStep, tapToPour: boolean): string | null {
  const standing = g.things.filter((t) => t.u !== null && t.v !== null);
  if (step === 'pick') return standing.find((t) => t.ready && t.kind !== 'well')?.id ?? null;
  if (step === 'give') {
    const deed = askDeed(g);
    return deed?.do === 'give' ? (standing.find((t) => t.kind === deed.want && t.stage === 2)?.id ?? null) : null;
  }
  if (step === 'fetch') return g.well?.id ?? null;
  if (step === 'pour') return tapToPour ? (standing.find((t) => t.toward !== null && !t.ready)?.id ?? null) : null;
  if (step === 'raise') return standing.find((t) => mayRaise(g, t))?.id ?? null;
  return null;
}

/** The place the next step is done at: the village's cart, the oven or the mill to set to work, or the one that holds what Hevalo asks for. */
export function gardenStepPlace(g: MyGarden, step: GardenStep): GardenBuild | 'cart' | null {
  if (step === 'unpack' || step === 'load') return 'cart';
  if (step === 'bake') {
    const cart = cartDeed(g);
    return cart?.do === 'make' ? cart.build : null;
  }
  const deed = step === 'make' || step === 'give' ? askDeed(g) : null;
  if (deed?.do === 'make') return deed.build;
  return deed?.do === 'give' && isGardenGood(deed.want) ? GOOD_FROM[deed.want] : null;
}
