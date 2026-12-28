/**
 * What Hevalo asks for in the garden, and what grows out of answering him. Each learning day he asks for something the
 * learner has: one thing at first, later two or something made, and now and then a feast of three. Asks wait for ever
 * and can be swapped for another. Now and then it is one of the garden's animals that asks. Every one answered pays a few gems and lays a stone, first of a clay oven and then of
 * a water mill, and those make what he asks for next: lit today, their bread or flour is ready with the next lesson.
 * Nothing here runs by a clock, spoils, or is sold.
 */
import { growthLeft, stageOf, type GardenKey, type GardenThing, type GardenThingView } from './garden.js';
import type { GardenVisitorKey } from './garden-visitors.js';

/** What the two places make, beside the wheat that grows at the mill. */
export const GARDEN_GOODS = ['bread', 'flour', 'wheat', 'kulice'] as const;
export type GardenGood = (typeof GARDEN_GOODS)[number];
export const isGardenGood = (key: string): key is GardenGood => (GARDEN_GOODS as readonly string[]).includes(key);

/** The places the stones build, in the order they are built, and the stones each takes. */
export const GARDEN_BUILDS = ['oven', 'mill'] as const;
export type GardenBuild = (typeof GARDEN_BUILDS)[number];
export const BUILD_STONES: Readonly<Record<GardenBuild, number>> = { oven: 8, mill: 16 };
/** Every stone there is something to build with; an ask answered after the last pays its gems alone. */
export const GARDEN_STONES_MOST = GARDEN_BUILDS.reduce((sum, b) => sum + BUILD_STONES[b], 0);

/** The kinds he asks for: what blooms, ripens or gives honey. */
export const ASKED_KINDS = [
  'daisies', 'tulips', 'poppies', 'narcissus', 'lavender', 'irises', 'sunflowers', 'roses', 'crownImperials',
  'tomatoes', 'cabbage', 'pumpkin',
  'tu', 'apple', 'hinar',
  'beehive',
] as const satisfies readonly GardenKey[];
export type AskedKind = (typeof ASKED_KINDS)[number];
const isAskedKind = (key: string): key is AskedKind => (ASKED_KINDS as readonly string[]).includes(key);

export type GardenWant = AskedKind | GardenGood;
export const isGardenWant = (key: unknown): key is GardenWant => typeof key === 'string' && (isAskedKind(key) || isGardenGood(key));

/** One ask: its number since the garden began, what he would like, and what he has been given of it. */
export interface GardenAsk {
  n: number;
  wants: GardenWant[];
  given: GardenWant[];
  /** the animal that asks; missing when it is Hevalo */
  who?: GardenVisitorKey;
}

/** What the animals ask for themselves once they have come. The others only like to be there. */
const ANIMAL_WANTS: Readonly<Partial<Record<GardenVisitorKey, GardenWant>>> = {
  butterflies: 'lavender',
  tortoise: 'cabbage',
  hedgehog: 'apple',
  hare: 'poppies',
  ladybird: 'roses',
  partridge: 'sunflowers',
  hen: 'wheat',
  duck: 'wheat',
  nightingale: 'roses',
};
/** Every third ask from this one on is an animal's, when one of them would like something the garden has. */
const ANIMALS_ASK_FROM = 6;
const ANIMALS_ASK_EVERY = 3;
const asksItself = (who: unknown): who is GardenVisitorKey => typeof who === 'string' && Object.hasOwn(ANIMAL_WANTS, who);

/**
 * The village's cart (garden-cart.ts): how many there have been with it, whether it stands here, is on its way or is back
 * with its present, what the village would like, and what of it is loaded.
 */
export interface GardenCart {
  n: number;
  at: 'here' | 'away' | 'back';
  wants: GardenWant[];
  loaded: GardenWant[];
}

/** What an app shows of the asks: those that wait, oldest first, the stones laid, what is being made and what is ready. */
export interface GardenAsking {
  waiting: GardenAsk[];
  stones: number;
  /** what each place is making, ready with the next finished lesson */
  making: Partial<Record<GardenBuild, GardenGood>>;
  goods: Partial<Record<GardenGood, number>>;
  /** missing until the oven stands and a lesson brings it, and from an older server */
  cart?: GardenCart;
}

/** What is kept of it: also how many he has asked, and what he asked for lately, the newest last, so that he asks for something else next. */
export interface GardenAskingKept extends GardenAsking {
  asked: number;
  lately: GardenWant[];
}

/** Gems for an ask answered, and for a feast. */
export const ASK_GEWHER = 10;
export const FEAST_GEWHER = 25;
/** How many asks wait at most, how many of one good are kept, and how far back he remembers what he asked for. */
export const ASKS_WAITING_MOST = 3;
export const GOODS_MOST = 9;
const LATELY = 24;
/** He asks for one thing ten times; from his twenty-eighth ask on, every seventh is a feast. */
const ONE_THING_UNTIL = 10;
const FEASTS_FROM = 28;
const FEAST_EVERY = 7;
export const FEAST_WANTS = 3;

const wantsIn = (n: number): number => (n <= ONE_THING_UNTIL ? 1 : n >= FEASTS_FROM && n % FEAST_EVERY === 0 ? FEAST_WANTS : 2);
export const askGewher = (ask: Pick<GardenAsk, 'wants'>): number => (ask.wants.length >= FEAST_WANTS ? FEAST_GEWHER : ASK_GEWHER);

/** How far a place is built with the stones laid, which go to the places in their order. */
export function buildAt(build: GardenBuild, stones: number): { laid: number; of: number; stands: boolean } {
  let left = stones;
  for (const b of GARDEN_BUILDS) {
    if (b === build) break;
    left -= BUILD_STONES[b];
  }
  const of = BUILD_STONES[build];
  const laid = Math.max(0, Math.min(of, left));
  return { laid, of, stands: laid === of };
}

/** The place the next stone goes to; null once all stand. */
export const buildNow = (stones: number): GardenBuild | null => GARDEN_BUILDS.find((b) => !buildAt(b, stones).stands) ?? null;

/** Where each good comes from: the oven bakes, the mill grinds and the wheat grows beside it. */
export const GOOD_FROM: Readonly<Record<GardenGood, GardenBuild>> = { bread: 'oven', kulice: 'oven', flour: 'mill', wheat: 'mill' };

const NOTHING: GardenAskingKept = { asked: 0, waiting: [], lately: [], stones: 0, making: {}, goods: {} };
const count = (n: unknown, most: number): number => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(most, Math.trunc(n))) : 0);

/** The cart, read back. One that asks for nothing this version knows is on its way, so the count of its carts is never lost. */
function cartOf(raw: unknown): GardenCart | null {
  const r = raw as Partial<GardenCart> | null | undefined;
  if (typeof r?.n !== 'number' || !(r.n >= 1)) return null;
  const wants = Array.isArray(r.wants) ? r.wants.filter(isGardenWant) : [];
  const loaded = wants.filter((w) => Array.isArray(r.loaded) && r.loaded.includes(w));
  return { n: Math.trunc(r.n), at: wants.length > 0 && (r.at === 'here' || r.at === 'back') ? r.at : 'away', wants, loaded };
}

/** What was kept, read back; anything this version does not know is left out, and an ask for it with it. */
export function askingOf(raw: unknown): GardenAskingKept {
  if (typeof raw !== 'object' || raw === null) return NOTHING;
  const r = raw as Partial<Record<keyof GardenAskingKept, unknown>>;
  const wantsOf = (list: unknown): GardenWant[] => (Array.isArray(list) ? list.filter(isGardenWant) : []);
  const waiting: GardenAsk[] = [];
  for (const one of Array.isArray(r.waiting) ? (r.waiting as Array<Partial<GardenAsk>>) : []) {
    const wants = wantsOf(one?.wants);
    if (typeof one?.n !== 'number' || wants.length === 0 || wants.length !== one.wants!.length) continue;
    waiting.push({ n: one.n, wants, given: wantsOf(one.given).filter((w) => wants.includes(w)), ...(asksItself(one.who) ? { who: one.who } : {}) });
  }
  const making: GardenAsking['making'] = {};
  for (const b of GARDEN_BUILDS) {
    const good = (r.making as Record<string, unknown> | undefined)?.[b];
    if (typeof good === 'string' && isGardenGood(good)) making[b] = good;
  }
  const goods: GardenAsking['goods'] = {};
  for (const good of GARDEN_GOODS) {
    const n = count((r.goods as Record<string, unknown> | undefined)?.[good], GOODS_MOST);
    if (n > 0) goods[good] = n;
  }
  const lately = wantsOf(r.lately).slice(-LATELY);
  const cart = cartOf(r.cart);
  return { asked: count(r.asked, Number.MAX_SAFE_INTEGER), waiting, lately, stones: count(r.stones, GARDEN_STONES_MOST), making, goods, ...(cart ? { cart } : {}) };
}

/** What an app shows of it without what that app does not know, itself when it knows everything. */
export function knownAsking(a: GardenAsking): GardenAsking {
  const known = a.waiting.every((ask) => ask.wants.every(isGardenWant) && (ask.who === undefined || asksItself(ask.who))) && [...Object.keys(a.goods), ...Object.values(a.making)].every(isGardenGood) && (a.cart?.wants ?? []).every(isGardenWant);
  return known ? a : askingShown(askingOf(a));
}

/** The part an app shows. */
export const askingShown = ({ waiting, stones, making, goods, cart }: GardenAskingKept): GardenAsking => ({ waiting, stones, making, goods, ...(cart ? { cart } : {}) });

type Planted = Pick<GardenThing, 'kind' | 'u' | 'growth'>;

/** Longest since he asked for it first, and what he never asked for before all that. */
const longestSince = <W extends GardenWant>(wants: readonly W[], lately: readonly GardenWant[]): W[] =>
  [...wants].sort((a, b) => lately.lastIndexOf(a) - lately.lastIndexOf(b));

/**
 * The plants he may ask for: those grown and standing, the newest planted first, so that something new is soon asked for.
 * Where nothing has grown yet it is what grows nearest to it, which a little water brings.
 */
function plantsToAsk(things: readonly Planted[]): AskedKind[] {
  const standing = things.filter((t) => t.u !== null && isAskedKind(t.kind));
  const grown = standing.filter((t) => stageOf(t) === 2).map((t) => t.kind as AskedKind);
  if (grown.length > 0) return [...new Set(grown.reverse())];
  const next = standing.sort((a, b) => growthLeft(a) - growthLeft(b))[0];
  return next ? [next.kind as AskedKind] : [];
}

/** What the places that stand can make, for him to ask for: the biscuits are baked from the mill’s flour, so they wait for both. */
const madeToAsk = (stones: number): GardenGood[] => GARDEN_GOODS.filter((good) => buildAt(good === 'kulice' ? 'mill' : GOOD_FROM[good], stones).stands);

/**
 * What the next ask is for: plants of the garden, and every other time from the eleventh something made. What a place makes
 * is asked for as soon as the place stands, so nobody builds an oven and is not asked for bread.
 */
function wantsFor(n: number, s: GardenAskingKept, things: readonly Planted[]): GardenWant[] {
  const plants = longestSince(plantsToAsk(things), s.lately);
  const made = longestSince(madeToAsk(s.stones), s.lately);
  const size = wantsIn(n);
  const first = made[0];
  if (first === undefined) return plants.slice(0, size);
  const isNew = !s.lately.includes(first);
  const withMade = isNew || plants.length < size || size === FEAST_WANTS || (size > 1 && n % 2 === 0);
  return withMade ? [...plants.slice(0, size - 1), first] : plants.slice(0, size);
}

const remember = (lately: readonly GardenWant[], wants: readonly GardenWant[]): GardenWant[] => [...lately, ...wants].slice(-LATELY);

/** The animal whose turn it is to ask, of those that came and whose wish the garden has and nobody waits for; null when it is Hevalo's. */
function animalAsks(n: number, s: GardenAskingKept, things: readonly Planted[], came: readonly GardenVisitorKey[]): GardenVisitorKey | null {
  if (n < ANIMALS_ASK_FROM || n % ANIMALS_ASK_EVERY !== 0 || wantsIn(n) === FEAST_WANTS) return null;
  const can = came.filter((who) => {
    const want = ANIMAL_WANTS[who];
    return want !== undefined && canGive(s, grownIn(things), want) && !s.waiting.some((a) => a.wants.includes(want));
  });
  return can[(n / ANIMALS_ASK_EVERY) % can.length] ?? null;
}

/** A new learning day: he asks for something more, or one of the animals that `came` does, unless enough waits already or the garden has nothing to ask for. */
export function askMore(s: GardenAskingKept, things: readonly Planted[], came: readonly GardenVisitorKey[] = []): GardenAskingKept {
  if (s.waiting.length >= ASKS_WAITING_MOST) return s;
  const n = s.asked + 1;
  const who = animalAsks(n, s, things, came);
  const wants = who ? [ANIMAL_WANTS[who]!] : wantsFor(n, s, things);
  if (wants.length === 0) return s;
  return { ...s, asked: n, waiting: [...s.waiting, { n, wants, given: [], ...(who ? { who } : {}) }], lately: remember(s.lately, wants) };
}

/** A lesson finished: what the oven and the mill were making is ready, and they stand free. */
export function finishMaking(s: GardenAskingKept): { asking: GardenAskingKept; made: GardenGood[] } {
  const made = GARDEN_BUILDS.flatMap((b) => s.making[b] ?? []);
  if (made.length === 0) return { asking: s, made };
  const goods = { ...s.goods };
  for (const good of made) goods[good] = Math.min(GOODS_MOST, (goods[good] ?? 0) + 1);
  return { asking: { ...s, making: {}, goods }, made };
}

const openWants = (ask: GardenAsk): GardenWant[] => ask.wants.filter((w) => !ask.given.includes(w));

/** Whether a want can be handed over now: a good that is ready, wheat once the mill stands, or a plant grown and standing. */
export function canGive(s: GardenAsking, grown: (kind: AskedKind) => boolean, want: GardenWant): boolean {
  if (want === 'wheat') return buildAt('mill', s.stones).stands;
  if (isGardenGood(want)) return (s.goods[want] ?? 0) > 0;
  return grown(want);
}
export const grownIn = (things: readonly Planted[]) => (kind: GardenKey): boolean => things.some((t) => t.kind === kind && t.u !== null && stageOf(t) === 2);

export type GardenGiveRefusal = 'missing' | 'unready';
export interface GardenGiven {
  asking: GardenAskingKept;
  /** the ask is answered with this */
  done: boolean;
  gewher: number;
  /** the place the stone was laid on, and whether it stands with it */
  build: GardenBuild | null;
  stands: boolean;
}

/** Hands one of an ask's wants over. The plant stays in the garden and something made is used up; the last one answers the ask. */
export function giveWant(s: GardenAskingKept, things: readonly Planted[], n: number, want: GardenWant): GardenGiven | GardenGiveRefusal {
  const ask = s.waiting.find((a) => a.n === n);
  if (!ask || !openWants(ask).includes(want)) return 'missing';
  if (!canGive(s, grownIn(things), want)) return 'unready';
  const goods = { ...s.goods };
  if (isGardenGood(want) && want !== 'wheat') goods[want] = goods[want]! - 1;
  const given = [...ask.given, want];
  if (given.length < ask.wants.length) {
    return { asking: { ...s, goods, waiting: s.waiting.map((a) => (a === ask ? { ...a, given } : a)) }, done: false, gewher: 0, build: null, stands: false };
  }
  const build = buildNow(s.stones);
  const stones = build === null ? s.stones : s.stones + 1;
  return {
    asking: { ...s, goods, stones, waiting: s.waiting.filter((a) => a !== ask) },
    done: true,
    gewher: askGewher(ask),
    build,
    stands: build !== null && buildAt(build, stones).stands,
  };
}

export type GardenSwapRefusal = 'missing' | 'only';

/** Something else in place of what an ask still wants, longest since asked for, and then it is Hevalo who asks; 'only' where the garden has nothing else. */
export function swapAsk(s: GardenAskingKept, things: readonly Planted[], n: number): GardenAskingKept | GardenSwapRefusal {
  const ask = s.waiting.find((a) => a.n === n);
  if (!ask) return 'missing';
  const others = [...longestSince(plantsToAsk(things), s.lately), ...longestSince(madeToAsk(s.stones), s.lately)].filter((w) => !ask.wants.includes(w));
  if (others.length === 0) return 'only';
  const fresh = others.slice(0, openWants(ask).length);
  let at = 0;
  const wants = ask.wants.map((w) => (ask.given.includes(w) ? w : (fresh[at++] ?? w)));
  return { ...s, waiting: s.waiting.map((a) => (a === ask ? { n: a.n, wants, given: a.given } : a)), lately: remember(s.lately, fresh) };
}

export type GardenMakeRefusal = 'unbuilt' | 'busy' | 'full';

/** Whether Hevalo, an animal or the village waits for biscuits. */
const biscuitsAsked = (s: GardenAsking): boolean =>
  s.waiting.some((a) => openWants(a).includes('kulice')) || (s.cart?.at === 'here' && s.cart.wants.includes('kulice') && !s.cart.loaded.includes('kulice'));

/** What a place makes when it is set to work now: the biscuits while they are asked for and there is flour, else bread; the mill grinds flour. */
export function makesNow(s: GardenAsking, build: GardenBuild): GardenGood | GardenMakeRefusal {
  if (!buildAt(build, s.stones).stands) return 'unbuilt';
  if (s.making[build]) return 'busy';
  const biscuits = biscuitsAsked(s) && !s.goods.kulice && (s.goods.flour ?? 0) > 0;
  const good = build === 'mill' ? 'flour' : biscuits ? 'kulice' : 'bread';
  return (s.goods[good] ?? 0) >= GOODS_MOST ? 'full' : good;
}

/** Lights the oven or lets the water onto the mill. Biscuits take the flour they are baked from. */
export function startMaking(s: GardenAskingKept, build: GardenBuild): { asking: GardenAskingKept; good: GardenGood } | GardenMakeRefusal {
  const good = makesNow(s, build);
  if (good === 'unbuilt' || good === 'busy' || good === 'full') return good;
  const goods = good === 'kulice' ? { ...s.goods, flour: s.goods.flour! - 1 } : s.goods;
  return { asking: { ...s, goods, making: { ...s.making, [build]: good } }, good };
}

/** What can be done for an ask now: hand something over, or set a place to work for it. */
export type GardenAskDeed = { do: 'give'; ask: GardenAsk; want: GardenWant } | { do: 'make'; ask: GardenAsk; build: GardenBuild; good: GardenGood };

/** The place to set to work for something made that is not there yet; null while it is on its way. */
export function placeFor(s: GardenAsking, want: GardenWant): GardenBuild | null {
  if (!isGardenGood(want) || want === 'wheat' || Object.values(s.making).includes(want)) return null;
  const build = want === 'kulice' && !s.goods.flour ? 'mill' : GOOD_FROM[want];
  const good = makesNow(s, build);
  return good === 'unbuilt' || good === 'busy' || good === 'full' ? null : build;
}

/** What these read of a garden as an app shows it. */
export interface GardenSeen {
  things: ReadonlyArray<Pick<GardenThingView, 'kind' | 'u' | 'stage'>>;
  asking?: GardenAsking | null;
}
export const grownThere = (g: GardenSeen) => (kind: GardenKey): boolean => g.things.some((t) => t.kind === kind && t.u !== null && t.stage === 2);

/**
 * The deed most worth doing for him now: something to hand over before a place to set to work, the oldest ask first; null
 * while he waits on a lesson or on water.
 */
export function askDeed(g: GardenSeen): GardenAskDeed | null {
  const s = g.asking;
  if (!s) return null;
  for (const ask of s.waiting) for (const want of openWants(ask)) if (canGive(s, grownThere(g), want)) return { do: 'give', ask, want };
  for (const ask of s.waiting) {
    for (const want of openWants(ask)) {
      const build = placeFor(s, want);
      if (build) return { do: 'make', ask, build, good: makesNow(s, build) as GardenGood };
    }
  }
  return null;
}

/** The ask he stands with: the one something can be done for, else the oldest; null when he asks for nothing. */
export const askShown = (g: GardenSeen): GardenAsk | null => askDeed(g)?.ask ?? g.asking?.waiting[0] ?? null;

/** The oldest ask a plant or a good answers now, for a tap on it; null when he does not ask for it. */
export function askFor(g: GardenSeen, want: GardenKey | GardenGood): GardenAsk | null {
  if (!g.asking || !isGardenWant(want) || !canGive(g.asking, grownThere(g), want)) return null;
  return g.asking.waiting.find((a) => openWants(a).includes(want)) ?? null;
}

/** What a tap on the oven or the mill does: hands over what it has ready and he asks for, sets it to work, or opens what it is. */
export function buildTap(g: GardenSeen, build: GardenBuild): { do: 'give'; ask: GardenAsk; want: GardenGood } | { do: 'make'; good: GardenGood } | { do: 'open' } {
  for (const good of GARDEN_GOODS) {
    const ask = GOOD_FROM[good] === build ? askFor(g, good) : null;
    if (ask) return { do: 'give', ask, want: good };
  }
  const good = g.asking ? makesNow(g.asking, build) : 'unbuilt';
  return good === 'unbuilt' || good === 'busy' || good === 'full' ? { do: 'open' } : { do: 'make', good };
}

/** How a want of the ask he stands with is to be had: handed over now, made now, on its way with the next lesson, or grown with water first. */
export type GardenWantHow = 'given' | 'now' | 'make' | 'lesson' | 'grow';
export function wantHow(g: GardenSeen, ask: Pick<GardenAsk, 'given'>, want: GardenWant): GardenWantHow {
  const s = g.asking;
  if (!s || ask.given.includes(want)) return 'given';
  if (canGive(s, grownThere(g), want)) return 'now';
  if (!isGardenGood(want)) return 'grow';
  return placeFor(s, want) ? 'make' : 'lesson';
}
