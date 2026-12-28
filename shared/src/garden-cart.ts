/**
 * The village cart at the garden. It first comes once the oven stands, and shows what the village would like: things the
 * garden grows and something baked. Loaded with all of it, it drives off, and the learner's next lesson brings it back
 * with a present that was shown from the start: a few gems, and with some of them a keepsake nobody can buy. It waits as
 * long as it takes, and is kept with what Hevalo asks for (garden-asks.ts), whose oven and mill serve both.
 */
import { KEEPSAKES, type GardenThing, type KeepsakeKey } from './garden.js';
import {
  ASKED_KINDS,
  buildAt,
  canGive,
  grownIn,
  grownThere,
  isGardenGood,
  makesNow,
  placeFor,
  type AskedKind,
  type GardenAskingKept,
  type GardenBuild,
  type GardenCart,
  type GardenGood,
  type GardenSeen,
  type GardenWant,
} from './garden-asks.js';

/** Gems every cart brings back. */
export const CART_GEWHER = 15;

type Planted = Pick<GardenThing, 'kind' | 'u' | 'growth'>;

/** How many carts have come back and been unpacked. */
export const cartsDone = (cart: Pick<GardenCart, 'n'> | null | undefined): number => (cart ? cart.n - 1 : 0);

/** The keepsakes the village sends, by the carts they take, the nearest first. */
const VILLAGE_KEEPSAKES = (Object.keys(KEEPSAKES) as KeepsakeKey[])
  .flatMap((key) => (KEEPSAKES[key].carts === undefined ? [] : [{ keepsake: key, of: KEEPSAKES[key].carts }]))
  .sort((a, b) => a.of - b.of);

/** The keepsake the village sends next, the carts it takes and how many are done; null once it has sent them all. */
export function cartGoal(cart: Pick<GardenCart, 'n'>): { keepsake: KeepsakeKey; of: number; done: number } | null {
  const done = cartsDone(cart);
  const next = VILLAGE_KEEPSAKES.find((k) => k.of > done);
  return next ? { ...next, done } : null;
}

/** What this cart brings back: its gems, and the keepsake when it is the cart that completes the count. */
export function cartBrings(cart: Pick<GardenCart, 'n'>): { gewher: number; keepsake: KeepsakeKey | null } {
  const goal = cartGoal(cart);
  return { gewher: CART_GEWHER, keepsake: goal && goal.of === cart.n ? goal.keepsake : null };
}

/**
 * What the village would like with cart `n`: two kinds that stand in the garden, taking turns, at most one of them still
 * growing, and something the oven or the mill makes. The first cart asks for one kind and bread.
 */
function cartWants(n: number, s: Pick<GardenAskingKept, 'stones'>, things: readonly Planted[]): GardenWant[] {
  const standing = things.filter((t) => t.u !== null && (ASKED_KINDS as readonly string[]).includes(t.kind));
  const kinds = [...new Set(standing.map((t) => t.kind as AskedKind))];
  const grown = grownIn(standing);
  const size = n === 1 ? 1 : 2;
  const wants: GardenWant[] = [];
  for (let i = 0; i < kinds.length && wants.length < size; i++) {
    const kind = kinds[((n - 1) * 2 + i) % kinds.length]!;
    if (grown(kind) || wants.every((w) => grown(w as AskedKind))) wants.push(kind);
  }
  const makes: GardenGood[] = buildAt('mill', s.stones).stands ? ['bread', 'kulice', 'flour'] : ['bread'];
  return [...wants, makes[(n - 1) % makes.length]!];
}

const newCart = (n: number, s: GardenAskingKept, things: readonly Planted[]): GardenCart => ({ n, at: 'here', wants: cartWants(n, s, things), loaded: [] });

/** A lesson finished: the cart comes for the first time once the oven stands, and one that drove off is back with its present. */
export function cartComes(s: GardenAskingKept, things: readonly Planted[]): GardenAskingKept {
  if (!s.cart) return buildAt('oven', s.stones).stands ? { ...s, cart: newCart(1, s, things) } : s;
  return s.cart.at === 'away' ? { ...s, cart: { ...s.cart, at: 'back' } } : s;
}

export type GardenCartRefusal = 'missing' | 'unready';

const toLoad = (s: GardenSeen['asking'], grown: (kind: AskedKind) => boolean): GardenWant[] =>
  s?.cart?.at === 'here' ? s.cart.wants.filter((w) => !s.cart!.loaded.includes(w) && canGive(s, grown, w)) : [];

/** Loads cart `n` with everything there is for it. Plants stay in the garden and what was made is used up; once it is full it drives off. */
export function loadCart(s: GardenAskingKept, things: readonly Planted[], n: number): GardenAskingKept | GardenCartRefusal {
  const { cart } = s;
  if (!cart || cart.n !== n || cart.at !== 'here') return 'missing';
  const put = toLoad(s, grownIn(things));
  if (put.length === 0) return 'unready';
  const goods = { ...s.goods };
  for (const want of put) if (isGardenGood(want) && want !== 'wheat') goods[want] = goods[want]! - 1;
  const loaded = [...cart.loaded, ...put];
  return { ...s, goods, cart: { ...cart, loaded, at: loaded.length === cart.wants.length ? 'away' : 'here' } };
}

/** Unpacks what cart `n` brought, and has it ask for the next things. */
export function unpackCart(s: GardenAskingKept, things: readonly Planted[], n: number): { asking: GardenAskingKept; gewher: number } | 'missing' {
  if (s.cart?.n !== n || s.cart.at !== 'back') return 'missing';
  return { asking: { ...s, cart: newCart(n + 1, s, things) }, gewher: cartBrings(s.cart).gewher };
}

/** What can be done for the cart now: unpack it, load what there is, or set a place to work for it; null while it is away or waits on a lesson or water. */
export type GardenCartDeed = { do: 'unpack' } | { do: 'load'; wants: GardenWant[] } | { do: 'make'; build: GardenBuild; good: GardenGood };
export function cartDeed(g: GardenSeen): GardenCartDeed | null {
  const s = g.asking;
  if (!s?.cart || s.cart.at === 'away') return null;
  if (s.cart.at === 'back') return { do: 'unpack' };
  const wants = toLoad(s, grownThere(g));
  if (wants.length > 0) return { do: 'load', wants };
  for (const want of s.cart.wants) {
    const build = s.cart.loaded.includes(want) ? null : placeFor(s, want);
    if (build) return { do: 'make', build, good: makesNow(s, build) as GardenGood };
  }
  return null;
}
