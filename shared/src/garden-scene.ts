/**
 * Where the garden's painted pictures go on the hill, the same in both apps. The scene is the 360 by 460 painting; a
 * garden is drawn in five layers: the hill with its open land, the soil beds, every shadow at once at one alpha, the
 * things from the back to the front, and the sea of cloud in front of the hill.
 */
import { GARDEN_SIDE, inBed, isTree, onBoard, type GardenGlimpse, type GardenKey, type GardenLevel, type GardenStage } from './garden.js';
import { GARDEN_ART_SCALE, GARDEN_PICTURES, type GardenPictureName } from './garden-pictures.js';
import { GARDEN_MASK_CELL, GARDEN_MASKS } from './garden-masks.js';

export const GARDEN_SCENE_WIDTH = 360;
export const GARDEN_SCENE_HEIGHT = 460;

/** Half a square's width and height on the hill, and the far corner of the grid, in scene units. */
const HALF_W = 21;
const HALF_H = 11;
const CORNER: readonly [number, number] = [180, 252 - GARDEN_SIDE * HALF_H];

/** A point on the grid: u runs down to the right, v down to the left, [0, 0] is the far corner. */
export const gardenPoint = (u: number, v: number): [number, number] => [CORNER[0] + (u - v) * HALF_W, CORNER[1] + (u + v) * HALF_H];

/** The middle of a square. */
export const squareMiddle = (u: number, v: number): [number, number] => gardenPoint(u + 0.5, v + 0.5);

/** The square under a point of the scene, or null off the grid. */
export function squareAt(x: number, y: number): [number, number] | null {
  const a = (x - CORNER[0]) / HALF_W;
  const b = (y - CORNER[1]) / HALF_H;
  const u = Math.floor((a + b) / 2);
  const v = Math.floor((b - a) / 2);
  return onBoard(u, v) ? [u, v] : null;
}

/** The corners of a square, for outlining it when something is being moved. */
export const squareCorners = (u: number, v: number): Array<[number, number]> => [gardenPoint(u, v), gardenPoint(u + 1, v), gardenPoint(u + 1, v + 1), gardenPoint(u, v + 1)];

/** The picture that shows a kind at a stage: a bed's seeds and seedlings, a tree's own stage, a fruit tree bearing. */
export function gardenPictureOf(kind: GardenKey, stage: GardenStage, ready = false): GardenPictureName {
  if (inBed(kind)) return stage === 0 ? 'seeds' : stage === 1 ? 'seedlings' : (kind as GardenPictureName);
  if (isTree(kind)) {
    const fruit = `${kind}-fruit`;
    if (ready && fruit in GARDEN_PICTURES) return fruit as GardenPictureName;
    return `${kind}-${stage}` as GardenPictureName;
  }
  return kind as GardenPictureName;
}

/** The picture a kind shows grown, for the seed shop and the shed. */
export const grownPictureOf = (kind: GardenKey): GardenPictureName => gardenPictureOf(kind, 2, true);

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

/** Things nearer the viewer are drawn a little larger, as the painting has them. */
const scaleAt = (u: number, v: number): number => 0.84 + ((u + v) / 12) * 0.1;

/** One thing laid out: its picture, the box it is drawn in, and its shadow's box when it casts one. */
export interface GardenPlaced<T> {
  thing: T;
  picture: GardenPictureName;
  box: GardenBox;
  shadow: { picture: GardenPictureName; box: GardenBox } | null;
  /** the soil bed under it, for what grows in one */
  bed: GardenBox | null;
}

/** What the layout needs of a thing. */
export interface GardenSpot {
  kind: GardenKey;
  u: number;
  v: number;
  stage: GardenStage;
  ready: boolean;
}

/**
 * Lays out the things standing in a garden, back to front: the order they are drawn in. A thing in a bed stands a
 * little up on its soil; one on the grass a little down into it, as in the painting.
 */
export function layOutGarden<T extends GardenSpot>(things: readonly T[]): Array<GardenPlaced<T>> {
  return [...things]
    .sort((a, b) => a.u + a.v - (b.u + b.v) || a.u - b.u)
    .map((thing) => {
      const [x, y0] = squareMiddle(thing.u, thing.v);
      const bed = inBed(thing.kind);
      const y = y0 + (bed ? -0.5 : 1.5);
      const scale = scaleAt(thing.u, thing.v);
      const picture = gardenPictureOf(thing.kind, thing.stage, thing.ready);
      const shade = `${picture}.shadow`;
      return {
        thing,
        picture,
        box: pictureBox(picture, x, y, scale),
        shadow: shade in GARDEN_PICTURES ? { picture: shade as GardenPictureName, box: pictureBox(shade as GardenPictureName, x, y, scale) } : null,
        bed: bed ? pictureBox('bed', x, y0) : null,
      };
    });
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const unpacked = new Map<GardenPictureName, Uint8Array>();

/** A mask's bytes, unpacked from base64 the first time it is asked for. */
function maskBytes(name: GardenPictureName): Uint8Array | null {
  const known = unpacked.get(name);
  if (known) return known;
  const text = GARDEN_MASKS[name];
  if (text === undefined) return null;
  const out = new Uint8Array(Math.floor((text.replace(/=+$/, '').length * 3) / 4));
  let bits = 0;
  let held = 0;
  let at = 0;
  for (const char of text) {
    if (char === '=') break;
    bits = (bits << 6) | BASE64.indexOf(char);
    held += 6;
    if (held >= 8) {
      held -= 8;
      out[at++] = (bits >> held) & 0xff;
    }
  }
  unpacked.set(name, out);
  return out;
}

/** Whether a picture is painted at a point of it, in its own pixels; one without a mask counts as painted all over. */
export function paintedAt(name: GardenPictureName, px: number, py: number): boolean {
  const p = GARDEN_PICTURES[name];
  if (px < 0 || py < 0 || px >= p.w || py >= p.h) return false;
  const bytes = maskBytes(name);
  if (!bytes) return true;
  const cell = Math.floor(py / GARDEN_MASK_CELL) * Math.ceil(p.w / GARDEN_MASK_CELL) + Math.floor(px / GARDEN_MASK_CELL);
  return ((bytes[cell >> 3] ?? 0) & (1 << (cell & 7))) !== 0;
}

/**
 * The thing under a point of the scene: the front-most one painted there, so a tree behind another can still be picked
 * where it shows; else the one standing on the square under the point; else null.
 */
export function thingAt<T extends GardenSpot>(laid: ReadonlyArray<GardenPlaced<T>>, x: number, y: number): T | null {
  for (let i = laid.length - 1; i >= 0; i--) {
    const { box, picture, thing } = laid[i]!;
    if (x < box.left || y < box.top || x >= box.left + box.width || y >= box.top + box.height) continue;
    const p = GARDEN_PICTURES[picture];
    if (paintedAt(picture, ((x - box.left) / box.width) * p.w, ((y - box.top) / box.height) * p.h)) return thing;
  }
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

/** The hill's picture for the land open now, and the clouds in front of it, both laid where they were painted. */
export const hillPicture = (level: GardenLevel): GardenPictureName => `hill-${level}` as GardenPictureName;
export const hillBox = (level: GardenLevel): GardenBox => pictureBox(hillPicture(level), 0, 0);
export const cloudsBox = (): GardenBox => pictureBox('clouds', 0, 0);

/**
 * The picture a garden is known by on a profile: its most grown tree, else its most grown other thing, the one nearest
 * the middle first; null while the garden is bare.
 */
export function gardenEmblem(garden: GardenGlimpse): GardenPictureName | null {
  const ring = (t: GardenGlimpse['things'][number]): number => Math.max(Math.abs(t.u - 3), Math.abs(t.v - 3));
  const pick = [...garden.things].sort((a, b) => Number(isTree(b.kind)) - Number(isTree(a.kind)) || b.stage - a.stage || ring(a) - ring(b))[0];
  return pick ? gardenPictureOf(pick.kind, pick.stage, pick.ready) : null;
}
