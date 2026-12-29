/**
 * The small lives that come and go over a garden while it is looked at: a bee to a flower in bloom, a sparrow to the
 * well, a bench, a birdhouse or a grown tree. One at a time and about twice a minute, only where it belongs, only by day
 * and never in rain; the apps also keep them away while the learner is busy. They pay nothing and ask nothing: they are
 * there to make the hill feel alive. A calm garden, or a device asking for less motion, lets them fade in on their perch
 * instead of flying.
 */
import { GARDEN_KINDS, isTree, type GardenKey, type GardenStage } from './garden.js';
import type { GardenDaypart } from './garden-light.js';
import { GARDEN_PICTURES, type GardenPictureName } from './garden-pictures.js';
import { GARDEN_SCENE_WIDTH, paintedAt, type GardenBox } from './garden-scene.js';

export const GARDEN_CRITTERS = ['bee', 'sparrow'] as const;
export type GardenCritter = (typeof GARDEN_CRITTERS)[number];

/** The critters' pictures: the bee hovering, the sparrow sitting and its two flying frames, all facing left. */
export const CRITTER_PICTURE = {
  bee: 'critter-bee',
  sparrow: 'critter-sparrow',
  sparrowUp: 'critter-sparrow-up',
  sparrowDown: 'critter-sparrow-down',
} as const satisfies Record<string, GardenPictureName>;
/** How large they come, of the size they are painted at. */
export const CRITTER_SIZE = 0.62;

/** How a visit is timed, in milliseconds: soon after the garden opens, then every half minute or so. */
export const CRITTER_TIMES = {
  first: [6_000, 12_000],
  gap: [25_000, 45_000],
  stay: { bee: [4_000, 7_000], sparrow: [7_000, 12_000] },
  /** how long a critter sits when it only fades in and out */
  calmStay: [8_000, 15_000],
  fly: { bee: 2_600, sparrow: 1_800 },
  fade: 600,
  /** one beat of a sparrow's wings, up then down */
  flap: 220,
} as const satisfies Record<string, unknown>;

/** How far above a bloom a bee hovers, in scene units. */
const BEE_ABOVE = 3;
/** How far a sparrow's feet settle into the top of what it sits on: a little among a crown's leaves, just onto a roof or a seat. */
const SPARROW_INTO = { tree: 2, other: 1 };
/** How far outside the scene a critter starts and ends its flight, and how much higher than its perch. */
const FLY_OUT = 24;
const FLY_ABOVE = 70;

/** The parts of the day a critter is about; none at dusk or at night. */
export const critterHour = (part: GardenDaypart | null | undefined): boolean => part == null || part === 'dawn' || part === 'day' || part === 'evening';

/** The things a sparrow sits on besides a grown tree. */
const SPARROW_THINGS: readonly GardenKey[] = ['well', 'bench', 'birdhouse'];

/** A thing as laid out on the hill: what it is and where its picture is drawn in the scene. */
export interface CritterSpot {
  thing: { id: string; kind: GardenKey; stage: GardenStage };
  picture: GardenPictureName;
  box: GardenBox;
}

/** Which critter comes to a thing, if any: a bee to a grown flower, a sparrow to a well, bench, birdhouse or grown tree. */
export function critterFor(kind: GardenKey, stage: GardenStage): GardenCritter | null {
  if (GARDEN_KINDS[kind].family === 'flower') return stage === 2 ? 'bee' : null;
  if (SPARROW_THINGS.includes(kind)) return 'sparrow';
  return isTree(kind) && stage === 2 ? 'sparrow' : null;
}

/**
 * Where on a picture a critter comes to, in its own pixels: the first row painted across most of its middle, so a bee
 * finds the top of the bloom and a sparrow the roof of the well or the crown of a tree rather than a stray leaf above it.
 */
export function perchOf(name: GardenPictureName): [number, number] {
  const p = GARDEN_PICTURES[name];
  const columns: number[] = [];
  for (let px = Math.floor(p.w * 0.38); px <= Math.ceil(p.w * 0.62); px += 2) columns.push(px);
  for (let py = 0; py < p.h; py += 2) {
    const painted = columns.filter((px) => paintedAt(name, px, py));
    if (painted.length * 2 < columns.length) continue;
    return [painted.reduce((best, px) => (Math.abs(px - p.w / 2) < Math.abs(best - p.w / 2) ? px : best)), py];
  }
  return [p.w / 2, 0];
}

/** Where a critter stops over a spot, in the scene: hovering over a bloom, or with its feet on what it sits on. */
export function perchAt(critter: GardenCritter, spot: Pick<CritterSpot, 'thing' | 'picture' | 'box'>): [number, number] {
  const p = GARDEN_PICTURES[spot.picture];
  const [px, py] = perchOf(spot.picture);
  const x = spot.box.left + (px / p.w) * spot.box.width;
  const y = spot.box.top + (py / p.h) * spot.box.height;
  if (critter === 'bee') return [x, y - BEE_ABOVE];
  return [x, y + (isTree(spot.thing.kind) ? SPARROW_INTO.tree : SPARROW_INTO.other)];
}

/** One visit: who comes, to which thing, where it stops, which side it flies in from and leaves by, and how long it stays. */
export interface CritterVisit {
  critter: GardenCritter;
  id: string;
  x: number;
  y: number;
  /** -1 from the left, 1 from the right */
  from: -1 | 1;
  /** -1 away to the left, 1 away to the right */
  to: -1 | 1;
  stay: number;
}

const between = ([least, most]: readonly [number, number], roll: number): number => Math.round(least + (most - least) * roll);

/**
 * The next visit to a garden laid out as given, or null when nothing in it calls a critter. Each kind of critter that
 * can come is as likely as the other, whatever the number of flowers or perches; the spot is then picked among its own.
 * `roll` gives numbers from 0 to 1, so the same rolls make the same visit.
 */
export function nextCritter(laid: readonly CritterSpot[], roll: () => number, calm = false): CritterVisit | null {
  const spots = new Map<GardenCritter, CritterSpot[]>();
  for (const spot of laid) {
    const critter = critterFor(spot.thing.kind, spot.thing.stage);
    if (critter) spots.set(critter, [...(spots.get(critter) ?? []), spot]);
  }
  const kinds = GARDEN_CRITTERS.filter((k) => spots.has(k));
  if (kinds.length === 0) return null;
  const critter = kinds[Math.min(kinds.length - 1, Math.floor(roll() * kinds.length))]!;
  const own = spots.get(critter)!;
  const spot = own[Math.min(own.length - 1, Math.floor(roll() * own.length))]!;
  const [x, y] = perchAt(critter, spot);
  const from: -1 | 1 = roll() < 0.5 ? -1 : 1;
  const to: -1 | 1 = roll() < 0.7 ? (from === -1 ? 1 : -1) : from;
  return { critter, id: spot.thing.id, x, y, from, to, stay: between(calm ? CRITTER_TIMES.calmStay : CRITTER_TIMES.stay[critter], roll()) };
}

/** How long until the next visit: a short wait for the first, then the usual gap. */
export const critterWait = (first: boolean, roll: number): number => between(first ? CRITTER_TIMES.first : CRITTER_TIMES.gap, roll);

/**
 * Where a critter is on its way in (t from 0 to 1, arriving at its perch) or out (leaving it), in the scene: a curve
 * from high outside the scene down to the perch, and back up and away. A bee weaves a little as it goes.
 */
export function critterFlight(visit: CritterVisit, way: 'in' | 'out', t: number): [number, number] {
  const side = way === 'in' ? visit.from : visit.to;
  const far: [number, number] = [side < 0 ? -FLY_OUT : GARDEN_SCENE_WIDTH + FLY_OUT, Math.max(-FLY_OUT, visit.y - FLY_ABOVE)];
  const [a, b] = way === 'in' ? [far, [visit.x, visit.y] as [number, number]] : [[visit.x, visit.y] as [number, number], far];
  // the curve's middle stays high, so it glides down onto the perch and lifts off steeply
  const mid: [number, number] = way === 'in' ? [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 12] : [visit.x + side * 14, visit.y - 30];
  const s = Math.min(1, Math.max(0, t));
  const u = 1 - s;
  const x = u * u * a[0] + 2 * u * s * mid[0] + s * s * b[0];
  const y = u * u * a[1] + 2 * u * s * mid[1] + s * s * b[1];
  const weave = visit.critter === 'bee' ? Math.sin(s * Math.PI * 5) * 3 * Math.sin(s * Math.PI) : 0;
  return [x, y + weave];
}

/** Which way a critter faces as it flies, the pictures facing left: -1 as painted, 1 turned to face right. */
export function critterFacing(visit: CritterVisit, way: 'in' | 'out'): -1 | 1 {
  return way === 'in' ? (visit.from < 0 ? 1 : -1) : visit.to;
}
