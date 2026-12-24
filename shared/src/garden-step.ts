/**
 * What the garden suggests next, said in a line under it, and what a single tap on a thing does. It never presses gems out
 * of a learner who is saving for land: a wider hill is what gives everything after it a place.
 */
import { GARDEN_KINDS, GARDEN_MOST, ownedOf, type GardenKey, type GardenThingView, type MyGarden } from './garden.js';
import { SEED_SHOP_SECTIONS, seedShelf } from './garden-shop.js';

/** The one thing most worth doing in a garden now. */
export type GardenStep = 'gift' | 'pick' | 'pour' | 'fetch' | 'land' | 'plant' | 'raise' | 'save' | 'wait' | 'learn';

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
 * What to do next: choose the gift flower while it waits, pick what waits, pour the water held, fetch from a full well while
 * something drinks, open land once it can be, plant while the stall has something the gems buy and a square is free, raise a
 * grown harvest thing or the well with what the next land does not need, and otherwise save for that land. Then wait for the
 * well while something still drinks, or learn, which brings the gems. Hurrying the well and raising a thing for its looks are
 * the learner's own choices and are never pressed on them.
 */
export function gardenNextStep(g: MyGarden): GardenStep {
  const standing = g.things.filter((t) => t.u !== null && t.v !== null);
  const thirsty = standing.some((t) => t.toward !== null && !t.ready);
  if (g.gift) return 'gift';
  if (standing.some((t) => t.ready && t.kind !== 'well')) return 'pick';
  if (g.water > 0 && thirsty) return 'pour';
  if (thirsty && g.well?.readyIn === 0) return 'fetch';
  if (g.next && g.next.dropsLeft === 0 && g.gewher >= g.next.price) return 'land';
  const squares = (2 * g.level + 1) ** 2;
  if (standing.length < squares && gardenBuys(g).length > 0) return 'plant';
  if (standing.some((t) => mayRaise(g, t))) return 'raise';
  if (g.next && g.gewher < g.next.price && standing.length >= squares) return 'save';
  return thirsty ? 'wait' : 'learn';
}

/** What one tap on a thing in the learner's own garden does: picks what is ready, fetches a full well, or opens its card. */
export type GardenTap = 'pick' | 'fetch' | 'open';

export function gardenTap(g: MyGarden, t: GardenThingView): GardenTap {
  if (t.u === null || t.v === null) return 'open';
  if (t.kind === 'well') return g.well?.id === t.id && g.well.readyIn === 0 ? 'fetch' : 'open';
  return t.ready ? 'pick' : 'open';
}

/**
 * The thing the next step is done on, for the apps to point at: what is ready to pick, the full well, a thirsty plant
 * while watering is still a tap on each plant, or what the gems can raise. Null where the step is a button instead.
 */
export function gardenStepThing(g: MyGarden, step: GardenStep, tapToPour: boolean): string | null {
  const standing = g.things.filter((t) => t.u !== null && t.v !== null);
  if (step === 'pick') return standing.find((t) => t.ready && t.kind !== 'well')?.id ?? null;
  if (step === 'fetch') return g.well?.id ?? null;
  if (step === 'pour') return tapToPour ? (standing.find((t) => t.toward !== null && !t.ready)?.id ?? null) : null;
  if (step === 'raise') return standing.find((t) => mayRaise(g, t))?.id ?? null;
  return null;
}
