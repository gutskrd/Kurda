/**
 * The animals that come to a garden, each for a reason that can be seen: a tortoise for cabbage, a cat for a bench, a
 * frog for the mill's pool. One waits at a time. Once what it likes stands grown on the hill it comes with the next
 * finished lesson, never by luck, and from then on it is one of the garden's own. Nothing brings one sooner, nothing
 * sends one away, and they pay nothing.
 */
import { GARDEN_KINDS, GARDEN_SIDE, isOpen, type GardenKey, type GardenLevel, type GardenStage } from './garden.js';
import { buildAt, type GardenAsking } from './garden-asks.js';

/** Every animal. A new one goes last, so that an app that greeted the first few keeps its count. */
export const GARDEN_VISITORS = [
  'butterflies', 'hedgehog', 'hoopoe', 'tortoise', 'cat', 'partridge', 'stork', 'nightingale',
  'hen', 'frog', 'duck', 'ladybird', 'woodpecker', 'hare',
] as const;
export type GardenVisitorKey = (typeof GARDEN_VISITORS)[number];
export const isVisitor = (key: unknown): key is GardenVisitorKey => typeof key === 'string' && (GARDEN_VISITORS as readonly string[]).includes(key);

/** What an animal likes: a kind that stands grown, any flower in bloom, the mill with its pool, or the wheat beside it. */
export type VisitorLike = GardenKey | 'flower' | 'mill' | 'wheat';

export const VISITOR_LIKES: Readonly<Record<GardenVisitorKey, readonly VisitorLike[]>> = {
  butterflies: ['flower'],
  hedgehog: ['flowerBush'],
  hoopoe: ['birdhouse'],
  tortoise: ['cabbage'],
  cat: ['bench'],
  partridge: ['sunflowers'],
  stork: ['spindar'],
  // The rose and the nightingale belong together in Kurdish song; the pomegranate is where it sits.
  nightingale: ['roses', 'hinar'],
  hen: ['wheat'],
  frog: ['mill'],
  duck: ['mill', 'irises'],
  ladybird: ['roses'],
  woodpecker: ['behiv'],
  hare: ['poppies'],
};

/** The turn they wait in: first what a new garden has or can buy in its first week, last what takes a season. */
const TURN: readonly GardenVisitorKey[] = [
  'butterflies', 'tortoise', 'hedgehog', 'hare', 'ladybird', 'cat', 'partridge', 'hoopoe',
  'woodpecker', 'frog', 'hen', 'duck', 'stork', 'nightingale',
];

/** What the rules read of a garden: what stands, how grown it is, and the stones laid. */
export interface VisitedGarden {
  things: ReadonlyArray<{ kind: GardenKey; u: number | null; v: number | null; stage: GardenStage }>;
  asking?: Pick<GardenAsking, 'stones'> | null;
}

const grown = (t: VisitedGarden['things'][number]): boolean => t.u !== null && t.stage === 2;

/** Whether a garden has what an animal likes, grown and standing. */
export function hasLiked(g: VisitedGarden, like: VisitorLike): boolean {
  if (like === 'mill' || like === 'wheat') return buildAt('mill', g.asking?.stones ?? 0).stands;
  return g.things.some((t) => grown(t) && isLiked(t.kind, like));
}
const isLiked = (kind: GardenKey, like: VisitorLike): boolean => (like === 'flower' ? GARDEN_KINDS[kind].family === 'flower' : kind === like);

/** The animal waiting to come, what it likes with what of it is there, and whether the next lesson brings it. */
export interface WaitingVisitor {
  kind: GardenVisitorKey;
  likes: Array<{ like: VisitorLike; there: boolean }>;
  ready: boolean;
}

/** Who waits: the first in turn that finds what it likes, else the first in turn; null once all have come. */
export function waitingVisitor(g: VisitedGarden, came: readonly GardenVisitorKey[]): WaitingVisitor | null {
  const left = TURN.filter((k) => !came.includes(k));
  const wishes = (kind: GardenVisitorKey): WaitingVisitor => {
    const likes = VISITOR_LIKES[kind].map((like) => ({ like, there: hasLiked(g, like) }));
    return { kind, likes, ready: likes.every((l) => l.there) };
  };
  const all = left.map(wishes);
  return all.find((w) => w.ready) ?? all[0] ?? null;
}

/** What was kept of who came, read back in the order they came; anything this version does not know is left out. */
export const cameOf = (raw: unknown): GardenVisitorKey[] => (Array.isArray(raw) ? [...new Set(raw.filter(isVisitor))] : []);

/** How many stand on the hill at once, so that it stays the garden's picture and not theirs. */
export const VISITORS_SHOWN = 3;

/** Days since 1 January 1970 of a YYYY-MM-DD day, for turning a learner's own day into a number. */
const dayNumber = (day: string): number => {
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return Number.isFinite(n) ? n : 0;
};

/** Who stands on the hill on a learner's day: those with something to do there first, then the others in turn, new faces each day. */
export function visitorsOn(came: readonly GardenVisitorKey[], day: string, first: readonly GardenVisitorKey[] = []): GardenVisitorKey[] {
  const here = [...new Set(first)].filter((k) => came.includes(k)).slice(0, VISITORS_SHOWN);
  const others = came.filter((k) => !here.includes(k));
  const from = others.length > 0 ? (dayNumber(day) * VISITORS_SHOWN) % others.length : 0;
  return [...here, ...[...others.slice(from), ...others.slice(0, from)].slice(0, VISITORS_SHOWN - here.length)];
}

/** Where the mill's animals stand, by its pool and its wheat, in squares counted on past the land. */
const BY_THE_MILL: ReadonlyArray<readonly [number, number]> = [[4.6, -1.6], [3.4, -2.2], [2.6, -2.8]];

/** The squares round a thing, those before it first, where an animal beside it is not hidden. */
const BESIDE: ReadonlyArray<readonly [number, number]> = [[0, 1], [1, 0], [1, 1], [1, -1], [-1, 1], [-1, 0], [0, -1], [-1, -1]];

/**
 * Where each of today's animals stands: beside what it likes, which shows why it came, where a square is free there;
 * else on the free square nearest the front of the hill; and on a full hill on the grass before its front corner.
 */
export function visitorSpots(kinds: readonly GardenVisitorKey[], g: VisitedGarden & { level: GardenLevel }): Array<{ kind: GardenVisitorKey; u: number; v: number }> {
  const taken = new Set(g.things.map((t) => `${t.u},${t.v}`));
  const free = ([u, v]: readonly [number, number]): boolean => !taken.has(`${u},${v}`);
  const open = (at: readonly [number, number]): boolean => at.every((n) => n >= 0 && n < GARDEN_SIDE) && isOpen(at[0], at[1], g.level) && free(at);
  const squares: Array<[number, number]> = [];
  for (let u = 0; u < GARDEN_SIDE; u++) for (let v = 0; v < GARDEN_SIDE; v++) squares.push([u, v]);
  squares.sort((a, b) => b[0] + b[1] - (a[0] + a[1]) || Math.abs(a[0] - a[1]) - Math.abs(b[0] - b[1]) || a[0] - b[0]);
  let front = GARDEN_SIDE - 1;
  while (!isOpen(front, front, g.level)) front--;
  const before: Array<[number, number]> = [[front + 1, front], [front, front + 1], [front + 1, front - 1]];
  return kinds.map((kind) => {
    const likes = VISITOR_LIKES[kind];
    const beside = likes.includes('mill') || likes.includes('wheat')
      ? BY_THE_MILL.filter(free)
      : g.things.flatMap((t) => (grown(t) && likes.some((l) => isLiked(t.kind, l)) ? BESIDE.map(([du, dv]) => [t.u! + du, t.v! + dv] as const).filter(open) : []));
    const at = beside[0] ?? squares.find(open) ?? before.find(free) ?? before[0]!;
    taken.add(`${at[0]},${at[1]}`);
    return { kind, u: at[0], v: at[1] };
  });
}
