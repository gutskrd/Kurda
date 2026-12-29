/**
 * Where the garden's painted pictures go on the hill, the same in both apps. The scene is the 360 by 460 painting; a
 * garden is drawn in five layers: the hill with its open land, the grounds things stand on, every shadow at once at one
 * alpha, the things from the back to the front, and the sea of cloud in front of the hill.
 *
 * Those marked 'worklet' are also run by the phone's own engine while a finger is on the garden; anywhere else the mark
 * means nothing.
 */
import { GARDEN_SIDE, inBed, isGardenKey, isOpen, isTree, lookOf, onBoard, type GardenGlimpse, type GardenKey, type GardenLevel, type GardenStage } from './garden.js';
import { BUILD_STONES, buildAt, type GardenAsking, type GardenBuild, type GardenCart, type GardenGood, type GardenWant } from './garden-asks.js';
import { GARDEN_ART_SCALE, GARDEN_PICTURES, type GardenPictureName } from './garden-pictures.js';
import { GARDEN_MASK_CELL, GARDEN_MASKS } from './garden-masks.js';
import type { GardenVisitorKey, VisitorLike } from './garden-visitors.js';
import type { GardenThemeKey } from './garden-themes.js';
import { newrozFirePicture, type NewrozStage } from './garden-festival.js';

export const GARDEN_SCENE_WIDTH = 360;
export const GARDEN_SCENE_HEIGHT = 460;

/** Half a square's width and height on the hill, and the far corner of the grid, in scene units. */
const HALF_W = 21;
const HALF_H = 11;
const CORNER: readonly [number, number] = [180, 252 - GARDEN_SIDE * HALF_H];

/** A point on the grid: u runs down to the right, v down to the left, [0, 0] is the far corner. */
export const gardenPoint = (u: number, v: number): [number, number] => {
  'worklet';
  return [CORNER[0] + (u - v) * HALF_W, CORNER[1] + (u + v) * HALF_H];
};

/** The middle of a square. */
export const squareMiddle = (u: number, v: number): [number, number] => {
  'worklet';
  return gardenPoint(u + 0.5, v + 0.5);
};

/** The square under a point of the scene, or null off the grid. */
export function squareAt(x: number, y: number): [number, number] | null {
  'worklet';
  const a = (x - CORNER[0]) / HALF_W;
  const b = (y - CORNER[1]) / HALF_H;
  const u = Math.floor((a + b) / 2);
  const v = Math.floor((b - a) / 2);
  return onBoard(u, v) ? [u, v] : null;
}

/** The corners of a square, for outlining it when something is being moved. */
export const squareCorners = (u: number, v: number): Array<[number, number]> => [gardenPoint(u, v), gardenPoint(u + 1, v), gardenPoint(u + 1, v + 1), gardenPoint(u, v + 1)];

/** The planter each flower grows in: a plain crate for the cheapest, a painted box, then carved walnut for the dearest. */
const PLANTER_OF: Partial<Record<GardenKey, 'crate' | 'painted' | 'carved'>> = {
  daisies: 'crate',
  tulips: 'crate',
  poppies: 'crate',
  narcissus: 'painted',
  lavender: 'painted',
  irises: 'painted',
  sunflowers: 'carved',
  roses: 'carved',
  crownImperials: 'carved',
};

/**
 * The picture that shows a kind at a stage: a bed's or a planter's seeds and seedlings, a tree's own stage, a fruit tree
 * bearing; a grown thing raised to a new look has a picture of its own for it where it has one, as the well does.
 */
export function gardenPictureOf(kind: GardenKey, stage: GardenStage, ready = false, level = 1): GardenPictureName {
  const look = lookOf(kind, level);
  if (stage === 2 && look > 1) {
    const raised = isTree(kind) && ready && `${kind}-fruit-look${look}` in GARDEN_PICTURES ? `${kind}-fruit-look${look}` : `${kind}-look${look}`;
    if (raised in GARDEN_PICTURES) return raised as GardenPictureName;
  }
  const planter = PLANTER_OF[kind];
  if (planter && stage < 2) return `planter-${planter}-${stage}` as GardenPictureName;
  if (inBed(kind)) return stage === 0 ? 'seeds' : stage === 1 ? 'seedlings' : (kind as GardenPictureName);
  if (isTree(kind)) {
    const fruit = `${kind}-fruit`;
    if (ready && fruit in GARDEN_PICTURES) return fruit as GardenPictureName;
    return `${kind}-${stage}` as GardenPictureName;
  }
  return kind as GardenPictureName;
}

/**
 * The picture of a thing shown by itself, in the shop, the shed or its own sheet. The garden lays the kilim as the ground
 * under its tea set, so away from the garden the two come in one picture.
 */
export function cardPictureOf(kind: GardenKey, stage: GardenStage, ready = false, level = 1): GardenPictureName {
  return kind === 'kilim' ? 'kilim-card' : gardenPictureOf(kind, stage, ready, level);
}

/** The picture a kind shows grown, for the seed shop and a gift. */
export const grownPictureOf = (kind: GardenKey): GardenPictureName => cardPictureOf(kind, 2, true);

/** A picture's box in scene units, standing on a point at a size. */
export interface GardenBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function pictureBox(name: GardenPictureName, x: number, y: number, scale = 1): GardenBox {
  const p = GARDEN_PICTURES[name];
  const k = scale / GARDEN_ART_SCALE;
  return { left: x - p.x * k, top: y - p.y * k, width: p.w * k, height: p.h * k };
}

/** Things nearer the viewer are drawn a little larger, as the painting has them; y is a square's middle, or between. */
export const depthScale = (y: number): number => {
  'worklet';
  return 0.84 + ((y - CORNER[1]) / HALF_H - 1) * (0.1 / 12);
};

/** The open square under a point of the scene, where something carried there would be set down; null off the land. */
export function dropSquare(x: number, y: number, level: GardenLevel): [number, number] | null {
  'worklet';
  const square = squareAt(x, y);
  return square && isOpen(square[0], square[1], level) ? square : null;
}

/**
 * The grounds a thing can stand on, each filling its square's diamond: soil, long grass, flagstones, a plinth, a rug, and
 * the finer beds, long grass, paving and rings round a tree's foot of things raised to a new look.
 */
export const GARDEN_GROUNDS = [
  'bed', 'bed-look2', 'bed-look3', 'bed-look4', 'bed-look5',
  'meadow', 'meadow-look2', 'meadow-look3', 'meadow-look4', 'meadow-look5',
  'paving', 'paving-look2', 'paving-look3', 'paving-look4', 'paving-look5',
  'plinth', 'rug', 'ring-look2', 'ring-look3', 'ring-look4', 'ring-look5',
] as const;
export type GardenGround = (typeof GARDEN_GROUNDS)[number];

const GROUND_OF: Partial<Record<GardenKey, GardenGround>> = {
  daisies: 'meadow',
  tulips: 'meadow',
  poppies: 'meadow',
  narcissus: 'meadow',
  lavender: 'meadow',
  irises: 'meadow',
  sunflowers: 'meadow',
  roses: 'meadow',
  crownImperials: 'meadow',
  bench: 'paving',
  birdhouse: 'paving',
  anvil: 'paving',
  dahol: 'paving',
  flag: 'plinth',
  sunStone: 'plinth',
  awardCup: 'plinth',
  appleCup: 'plinth',
  fireBowl: 'plinth',
  kilim: 'rug',
};

/**
 * The ground a kind stands on, or null for what stands on the grass itself: trees, the well, the hive, a bush. Raised to
 * a new look, a crop grows in that look's finer bed, a flower stands in finer long grass and a bench on finer paving,
 * and a tree, the hive or a bush gets that look's ring round its foot, unless it has a picture of its own for the look,
 * as the well does.
 */
export function groundOf(kind: GardenKey, level = 1): GardenGround | null {
  const look = lookOf(kind, level);
  const finer = (name: string): GardenGround | null => (look > 1 && name in GARDEN_PICTURES ? (name as GardenGround) : null);
  const own = GROUND_OF[kind];
  if (own) return finer(`${own}-look${look}`) ?? own;
  if (inBed(kind)) return finer(`bed-look${look}`) ?? 'bed';
  return `${kind}-look${look}` in GARDEN_PICTURES ? null : finer(`ring-look${look}`);
}

/**
 * A kind's picture and shadow standing over a point of the ground, as on the middle of a square: a thing on a ground a
 * little up on it, one on the grass a little down into it, as in the painting. A carried thing is drawn with it
 * wherever it is held.
 */
export function standingAt(picture: GardenPictureName, kind: GardenKey, x: number, y: number): Pick<GardenPlaced<never>, 'box' | 'shadow'> {
  const foot = y + (groundOf(kind) ? -0.5 : 1.5);
  const scale = depthScale(y);
  const shade = `${picture}.shadow`;
  return {
    box: pictureBox(picture, x, foot, scale),
    shadow: shade in GARDEN_PICTURES ? { picture: shade as GardenPictureName, box: pictureBox(shade as GardenPictureName, x, foot, scale) } : null,
  };
}

/** One thing laid out: its picture, the box it is drawn in, and its shadow's box when it casts one. */
export interface GardenPlaced<T> {
  thing: T;
  picture: GardenPictureName;
  box: GardenBox;
  shadow: { picture: GardenPictureName; box: GardenBox } | null;
  /** the ground under it, filling its square, for what stands on one */
  ground: { picture: GardenGround; box: GardenBox } | null;
}

/** What the layout needs of a thing. */
export interface GardenSpot {
  kind: GardenKey;
  u: number;
  v: number;
  stage: GardenStage;
  ready: boolean;
  /** 1 when missing */
  level?: number;
}

/** Lays out the things standing in a garden, back to front: the order they are drawn in. */
export function layOutGarden<T extends GardenSpot>(things: readonly T[]): Array<GardenPlaced<T>> {
  return [...things]
    .sort((a, b) => a.u + a.v - (b.u + b.v) || a.u - b.u)
    .map((thing) => {
      const [x, y] = squareMiddle(thing.u, thing.v);
      const picture = gardenPictureOf(thing.kind, thing.stage, thing.ready, thing.level);
      const ground = groundOf(thing.kind, thing.stage === 2 ? thing.level : 1);
      return { thing, picture, ...standingAt(picture, thing.kind, x, y), ground: ground ? { picture: ground, box: pictureBox(ground, x, y) } : null };
    });
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Whether a picture is painted at a point of it, in its own pixels; one without a mask counts as painted all over. */
export function paintedAt(name: GardenPictureName, px: number, py: number): boolean {
  'worklet';
  const p = GARDEN_PICTURES[name];
  if (px < 0 || py < 0 || px >= p.w || py >= p.h) return false;
  const mask = GARDEN_MASKS[name];
  if (mask === undefined) return true;
  const cell = Math.floor(py / GARDEN_MASK_CELL) * Math.ceil(p.w / GARDEN_MASK_CELL) + Math.floor(px / GARDEN_MASK_CELL);
  // Read straight from the base64: each of its characters holds six bits, and a byte's lowest bit, its first cell, comes last.
  const bit = cell - (cell % 8) + 7 - (cell % 8);
  const six = BASE64.indexOf(mask.charAt(Math.floor(bit / 6)) || '=');
  return six >= 0 && ((six >> (5 - (bit % 6))) & 1) === 1;
}

/** Whether a laid picture is painted under a point of the scene. */
export function paintedUnder({ box, picture }: { box: GardenBox; picture: GardenPictureName }, x: number, y: number): boolean {
  'worklet';
  if (x < box.left || y < box.top || x >= box.left + box.width || y >= box.top + box.height) return false;
  const p = GARDEN_PICTURES[picture];
  return paintedAt(picture, ((x - box.left) / box.width) * p.w, ((y - box.top) / box.height) * p.h);
}

/**
 * The thing under a point of the scene: the front-most one painted there, so a tree behind another can still be picked
 * where it shows; else the one standing on the square under the point; else null.
 */
export function thingAt<T extends Pick<GardenSpot, 'u' | 'v'>>(laid: ReadonlyArray<Pick<GardenPlaced<T>, 'thing' | 'picture' | 'box'>>, x: number, y: number): T | null {
  'worklet';
  for (let i = laid.length - 1; i >= 0; i--) if (paintedUnder(laid[i]!, x, y)) return laid[i]!.thing;
  const square = squareAt(x, y);
  return (square && laid.find((p) => p.thing.u === square[0] && p.thing.v === square[1])?.thing) ?? null;
}

/** How close the view comes at each level of open land. */
const CAMERA_ZOOM: Record<GardenLevel, number> = { 1: 1.42, 2: 1.18, 3: 1 };

/**
 * The part of the scene a garden is shown through, in the scene's shape: close on a young garden's few squares, drawing
 * back as land opens, the whole hill once all of it is. The middle of the land sits a little below the middle of the
 * view, as what grows there grows up.
 */
export function gardenCamera(level: GardenLevel): GardenBox {
  const zoom = CAMERA_ZOOM[level];
  const width = GARDEN_SCENE_WIDTH / zoom;
  const height = GARDEN_SCENE_HEIGHT / zoom;
  const [x, y] = squareMiddle((GARDEN_SIDE - 1) / 2, (GARDEN_SIDE - 1) / 2);
  const clamp = (n: number, most: number): number => Math.min(Math.max(n, 0), most);
  return { left: clamp(x - width / 2, GARDEN_SCENE_WIDTH - width), top: clamp(y - height * 0.52, GARDEN_SCENE_HEIGHT - height), width, height };
}

/** The hill's picture for the land open now in a look, and the clouds in front of it, both laid where they were painted. */
export const hillPicture = (level: GardenLevel, theme: GardenThemeKey = 'default'): GardenPictureName =>
  (theme === 'default' ? `hill-${level}` : `hill-${theme}-${level}`) as GardenPictureName;
export const cloudsPicture = (theme: GardenThemeKey = 'default'): GardenPictureName => (theme === 'default' ? 'clouds' : `clouds-${theme}`) as GardenPictureName;
export const hillBox = (level: GardenLevel, theme: GardenThemeKey = 'default'): GardenBox => pictureBox(hillPicture(level, theme), 0, 0);
export const cloudsBox = (theme: GardenThemeKey = 'default'): GardenBox => pictureBox(cloudsPicture(theme), 0, 0);

/** The three places on the meadow in front of the garden, each kept by one of the characters. */
export const GARDEN_PLACES = ['hut', 'market', 'orchard'] as const;
export type GardenPlace = (typeof GARDEN_PLACES)[number];

/**
 * Where each place stands, on the grass below the garden's front edges, clear of the stepping stones up the middle and
 * inside the closest view of a young garden: Xezo's hut, which keeps the shed; Hamo's stall, the seed shop; and the old
 * apple tree Hevalo stands under.
 */
const PLACE_AT: Readonly<Record<GardenPlace, readonly [number, number]>> = { hut: [90, 332], market: [134, 376], orchard: [264, 364] };

/** Something on the meadow below the garden: one of the three places, or the village fire while Newroz lasts. */
export type GardenMeadowSpot = GardenPlace | 'fire';

/**
 * Where the Newroz fire burns: on the open meadow right of the stepping stones, before the oven and clear of its mouth. It
 * is painted large for its glow and stands at this share of that, about a square across.
 */
const FIRE_AT: readonly [number, number] = [210, 388];
const FIRE_SCALE = 0.72;

/** A spot laid out: its picture and its shadow standing on it, a little larger nearer the viewer, as things are. A burning fire casts no shadow. */
export interface GardenPlaceLaid<P = GardenMeadowSpot> {
  place: P;
  picture: GardenPictureName;
  box: GardenBox;
  shadow: { picture: GardenPictureName; box: GardenBox } | null;
}

const laidAt = <P>(place: P, picture: GardenPictureName, [x, y]: readonly [number, number], scale = 1): GardenPlaceLaid<P> => {
  const shadow = `${picture}.shadow` as GardenPictureName;
  const k = depthScale(y) * scale;
  return { place, picture, box: pictureBox(picture, x, y, k), shadow: shadow in GARDEN_PICTURES ? { picture: shadow, box: pictureBox(shadow, x, y, k) } : null };
};

/** The spots, back to front: the order they are drawn in, in front of everything in the garden; with the fire at its stage while Newroz lasts. */
export function gardenPlacesLaid(fire: NewrozStage | null = null): readonly GardenPlaceLaid[] {
  const spots: Array<[number, GardenPlaceLaid]> = GARDEN_PLACES.map((place) => [PLACE_AT[place][1], laidAt(place, place, PLACE_AT[place])]);
  if (fire !== null) spots.push([FIRE_AT[1], laidAt('fire', newrozFirePicture(fire), FIRE_AT, FIRE_SCALE)]);
  return spots.sort((a, b) => a[0] - b[0]).map(([, laid]) => laid);
}

/** The three places, with no fire. */
export const GARDEN_PLACES_LAID: readonly GardenPlaceLaid[] = gardenPlacesLaid();

/** Where the pigeon waits with a postcard: at the head of the stepping stones, clear of the stall and the oven and seen in a young garden's closest view. */
const MAIL_AT: readonly [number, number] = [176, 346];
/** How large the pigeon stands, of the size it is painted at. */
const MAIL_SIZE = 0.62;
export const GARDEN_MAIL_LAID: GardenPlaceLaid<'mail'> = laidAt('mail', 'mail-pigeon', MAIL_AT, MAIL_SIZE);
/** The same pigeon in the air over that spot, its wings up and its wings down. */
export const GARDEN_MAIL_FLYING = [laidAt('mail', 'critter-pigeon-up', MAIL_AT, MAIL_SIZE), laidAt('mail', 'critter-pigeon-down', MAIL_AT, MAIL_SIZE)] as const;

/**
 * Where the stones laid for Hevalo build, both inside a young garden's closest view: the clay oven on the meadow between the
 * stepping stones and his tree, and the water mill behind the garden's far edge, smaller for standing further away.
 */
const BUILD_AT: Readonly<Record<GardenBuild, { at: readonly [number, number]; scale: number }>> = {
  oven: { at: [228, 344], scale: 1 },
  mill: { at: [266, 186], scale: 0.82 },
};

const laidThere = (build: GardenBuild, picture: GardenPictureName): GardenPlaceLaid<GardenBuild> => laidAt(build, picture, BUILD_AT[build].at, BUILD_AT[build].scale);

/** The places being built and built, back to front: the first with its outline chalked from the start, the next once the one before it stands. */
export function gardenBuildsLaid(stones: number): ReadonlyArray<GardenPlaceLaid<GardenBuild>> {
  const [oven, mill] = [buildAt('oven', stones), buildAt('mill', stones)];
  return [...(oven.stands ? [laidThere('mill', `mill-${mill.laid}` as GardenPictureName)] : []), laidThere('oven', `oven-${oven.laid}` as GardenPictureName)];
}

/** What shows on a place at work or with something ready, painted over it: its fire, the bread on its cloth, the flour at its door. */
export function gardenBuildOver(build: GardenBuild, a: GardenAsking): ReadonlyArray<{ picture: GardenPictureName; box: GardenBox }> {
  const over = (picture: GardenPictureName): { picture: GardenPictureName; box: GardenBox } => ({ picture, box: laidThere(build, picture).box });
  if (build === 'mill') return [...(a.making.mill ? [over('build-dust')] : []), ...(a.goods.flour ? [over('build-flour')] : [])];
  const asked = (good: GardenGood): boolean => a.waiting.some((ask) => ask.wants.includes(good) && !ask.given.includes(good));
  // One thing lies on the cloth: what he asks for before what he does not.
  const [ready] = (['kulice', 'bread'] as const).filter((good) => a.goods[good]).sort((x, y) => Number(asked(y)) - Number(asked(x)));
  return [...(a.making.oven ? [over('build-fire')] : []), ...(ready ? [over(`build-${ready}`)] : [])];
}

/** What he asks for, painted large by itself: for his bubble, his card, and the moment it is handed to him. */
export const wantPictureOf = (want: GardenWant): GardenPictureName => `good-${want}` as GardenPictureName;

/** The village’s cart on the grass in front of Hevalo’s tree, inside a young garden’s closest view, clear of the Newroz fire. */
const CART_AT: readonly [number, number] = [261, 393];
const CART_SCALE = 1.08;
export const GARDEN_CART_LAID: GardenPlaceLaid<'cart'> = laidAt('cart', 'cart', CART_AT, CART_SCALE);

/** Where things stand in the cart, from its foot and in the painting's units: along its bed, heaped up behind its near side, and how large each may be. */
const BED = { from: 9.6, to: 18.6, floor: -12.2, wide: 10.5, high: 13 };

export interface GardenPainted {
  picture: GardenPictureName;
  box: GardenBox;
  /** still to come: painted pale, to show what the village would like */
  wished?: boolean;
}

/** What the village would like, or the bundle it brings back, each standing inside the cart; the near side and the wheel are painted over them. */
function cartLoadAt(cart: GardenCart, [x, y]: readonly [number, number], k: number, bundle: { picture: GardenPictureName; scale: number }): GardenPainted[] {
  if (cart.at === 'back') return [{ picture: bundle.picture, box: pictureBox(bundle.picture, x, y, k * bundle.scale) }];
  return cart.wants.map((want, i) => {
    const picture = wantPictureOf(want);
    const { w, h } = GARDEN_PICTURES[picture];
    const fits = Math.min((BED.wide * GARDEN_ART_SCALE) / w, (BED.high * GARDEN_ART_SCALE) / h);
    const along = cart.wants.length === 1 ? 0.5 : i / (cart.wants.length - 1);
    return { picture, box: pictureBox(picture, x + (BED.from + (BED.to - BED.from) * along) * k, y + BED.floor * k, fits * k), wished: !cart.loaded.includes(want) };
  });
}

const CART_K = depthScale(CART_AT[1]) * CART_SCALE;
/** What is painted over the empty cart on the meadow, back to front: what stands in it, its near side and the wheel. */
export const gardenCartOver = (cart: GardenCart): GardenPainted[] => [
  ...cartLoadAt(cart, CART_AT, CART_K, { picture: 'cart-bundle', scale: 1 }),
  ...(['cart-side', 'cart-wheel'] as const).map((picture) => ({ picture, box: pictureBox(picture, ...CART_AT, CART_K) })),
];

/** The cart painted large on its own page: how many times finer than the garden those pictures are, and the whole of it from its corner, one unit of the painting a point. */
const CART_CARD_FINER = 4;
export function gardenCartCard(cart: GardenCart): { width: number; height: number; parts: GardenPainted[] } {
  const k = 1 / CART_CARD_FINER;
  const large = pictureBox('cart-card', 0, 0, k);
  // What stands in the cart may reach over the donkey's ears.
  const load = cartLoadAt(cart, [0, 0], 1, { picture: 'cart-bundle-card', scale: k });
  const [left, top] = [large.left, Math.min(large.top, ...load.map((l) => l.box.top))];
  const all: GardenPainted[] = [{ picture: 'cart-card', box: large }, ...load, { picture: 'cart-front-card', box: pictureBox('cart-front-card', 0, 0, k) }];
  return { width: large.width, height: large.top + large.height - top, parts: all.map(({ box, ...part }) => ({ ...part, box: { ...box, left: box.left - left, top: box.top - top } })) };
}

/** What an animal likes, as its own picture: any flower as a tulip, the mill as it stands, and all else grown. */
export function likePictureOf(like: VisitorLike): GardenPictureName {
  if (like === 'mill') return `mill-${BUILD_STONES.mill}` as GardenPictureName;
  if (like === 'wheat') return wantPictureOf(like);
  return grownPictureOf(like === 'flower' ? 'tulips' : like);
}

/** The top of Hevalo's head where he stands under his tree, in the scene: what his bubble points at. */
export const HEVALO_HEAD: readonly [number, number] = [PLACE_AT.orchard[0] - 9 * depthScale(PLACE_AT.orchard[1]), PLACE_AT.orchard[1] - 19 * depthScale(PLACE_AT.orchard[1])];

/**
 * How large each animal stands, of the size it is painted at: the small ones a little larger than life so they can be told
 * apart on a phone, but none but the stork higher than half of Hamo.
 */
const VISITOR_SIZE: Readonly<Record<GardenVisitorKey, number>> = {
  butterflies: 0.58,
  hedgehog: 0.58,
  hoopoe: 0.55,
  tortoise: 0.6,
  cat: 0.56,
  partridge: 0.62,
  stork: 0.72,
  nightingale: 0.56,
  hen: 0.6,
  frog: 0.56,
  duck: 0.6,
  ladybird: 0.56,
  woodpecker: 0.6,
  hare: 0.54,
};

/** Where an animal is painted, its feet on the grass of its square, where its shadow falls, and the top of it, which its bubble points at. */
export function visitorBox({ kind, u, v }: { kind: GardenVisitorKey; u: number; v: number }, picture: GardenPictureName = visitorPictureOf(kind)): GardenBox {
  const [x, y] = squareMiddle(u, v);
  return pictureBox(picture, x, y + 1.5, depthScale(y) * VISITOR_SIZE[kind]);
}
export function visitorHead(visitor: { kind: GardenVisitorKey; u: number; v: number }): readonly [number, number] {
  const box = visitorBox(visitor);
  return [box.left + box.width / 2, box.top];
}

/** The spot painted under a point of the scene, the front-most of those laid out there, or null. */
export function placeUnder<P>(spots: ReadonlyArray<GardenPlaceLaid<P>>, x: number, y: number): P | null {
  'worklet';
  for (let i = spots.length - 1; i >= 0; i--) if (paintedUnder(spots[i]!, x, y)) return spots[i]!.place;
  return null;
}

/** The same with nothing laid out yet; the fire counts while it stands. */
export const placeAt = (x: number, y: number, fire: NewrozStage | null = null): GardenMeadowSpot | null =>
  placeUnder(fire === null ? GARDEN_PLACES_LAID : gardenPlacesLaid(fire), x, y);

/** A visiting animal's picture where it stands in the garden. */
export const visitorPictureOf = (kind: GardenVisitorKey): GardenPictureName => `visitor-${kind}` as GardenPictureName;

/** A visiting animal's close-up in the album, painted large enough to stay sharp there; one not yet met shows as its silhouette. */
export const visitorAlbumPictureOf = (kind: GardenVisitorKey): GardenPictureName => `album-${kind}` as GardenPictureName;

/**
 * The picture a garden is known by on a profile: its most grown tree, else its most grown other thing, the one nearest
 * the middle first; null while the garden is bare.
 */
export function gardenEmblem(garden: GardenGlimpse): GardenPictureName | null {
  const ring = (t: GardenGlimpse['things'][number]): number => Math.max(Math.abs(t.u - 3), Math.abs(t.v - 3));
  // Asked wherever a profile or a badge row is, so what this app has no picture for is passed over here too.
  const pick = garden.things.filter((t) => isGardenKey(t.kind)).sort((a, b) => Number(isTree(b.kind)) - Number(isTree(a.kind)) || b.stage - a.stage || ring(a) - ring(b))[0];
  return pick ? gardenPictureOf(pick.kind, pick.stage, pick.ready, pick.level) : null;
}
