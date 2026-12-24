/**
 * What the share cards place beside the lesson road's landmarks: Hevalo and Hamo posed (`castSvg`; a pose only
 * recombines the rig's layers), Hevalo's apple (`appleSvg`) and the postmark a card's stamp is cancelled with
 * (`postmarkSvg`). Painted like the word pictures with no gradient, blur, mask or clip.
 */
import {
  characterArt,
  cropBody,
  cropBox,
  eyesFor,
  pupilShift,
  type BrowState,
  type CharacterArt,
  type CharacterCrop,
  type EyeState,
  type MouthShape,
} from '../characters/index.js';
import { CANVAS, escapeXml, n, n2, prefixFor, type Pt } from './svg.js';
import { VALLEY, ellipsePath } from './valley.js';
// The word pictures' own tones and shapes, so an apple here matches the apple there.
import { BARK, LEAF, RED, oval, type Tone } from './word-pictures.js';

/** A bitten apple's flesh. */
const FLESH: Tone = ['#f8e6b4', '#e3cb90', '#fff5d8'];
/** The shade patch things stand on, as under the word pictures. */
const GROUND = VALLEY.earthShade;

const f = n;
/** A circle as a path, so many can share one element; the radius is rounded first so its two arcs meet exactly. */
const O = (cx: number, cy: number, r: number): string => {
  const q = Math.round(r * 10) / 10;
  return ellipsePath(cx, cy, q, q);
};

/** What a drawing is painted with: flat fills and round-ended lines. */
class Brush {
  private out = '';

  fill(d: string, hex: string, more = ''): void {
    this.out += `<path d="${d}" fill="${hex}"${more}/>`;
  }

  /** A stroke for things that are lines: a stalk, a postmark's rings. */
  line(d: string, hex: string, width: number): void {
    this.out += `<path d="${d}" fill="none" stroke="${hex}" stroke-width="${f(width)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  /**
   * A form with one face and one step of shade: the whole shape in shade, and its face over it scaled `k` toward (ax, ay)
   * near the lit upper-left edge, so the shade shows as a band to the lower right.
   */
  form(d: string, t: Tone, ax: number, ay: number, k = 0.88): void {
    this.fill(d, t[1]);
    this.fill(d, t[0], ` transform="matrix(${n2(k)} 0 0 ${n2(k)} ${f(ax * (1 - k))} ${f(ay * (1 - k))})"`);
  }

  /** The soft patch of shade a thing stands on. */
  ground(rx: number, cx = 60, cy = 104): void {
    this.out += `<path d="${ellipsePath(cx, cy, rx, rx * 0.15)}" fill="${GROUND}" fill-opacity="0.45"/>`;
  }

  toString(): string {
    return this.out;
  }
}

/** A picture on the 120-unit canvas, decorative and hidden from screen readers unless given a `title`. */
function picture(body: string, prefix: string, size: number | undefined, title: string | undefined, view = `0 0 ${CANVAS} ${CANVAS}`, ratio = 1): string {
  const width = size ?? CANVAS;
  if (!(width > 0) || !Number.isFinite(width)) throw new RangeError(`art: size must be a positive number, got ${String(size)}`);
  const label = title ? ` role="img" aria-labelledby="${prefix}t"><title id="${prefix}t">${escapeXml(title)}</title>` : ' aria-hidden="true" focusable="false">';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(width)}" height="${n2(width * ratio)}" viewBox="${view}"${label}${body}</svg>`;
}

export interface ArtOptions {
  /** Display width in points or pixels; the canvas's 120 by default. */
  size?: number;
  /** The accessible label; without one the picture is decorative and hidden. */
  title?: string;
  idPrefix?: string;
}

// ───────────────────────────────────────────────────────────── the apple

/** One cubic Bézier: start, two handles, end. */
type Cubic = readonly [Pt, Pt, Pt, Pt];

/** The word pictures' apple outline as six cubics, from the dip under the stalk round by the left, bottom and right. */
const APPLE: readonly Cubic[] = [
  [[60, 41], [49, 31], [22, 35], [22, 63]],
  [[22, 63], [22, 86], [39, 104], [51, 104]],
  [[51, 104], [55, 104], [57, 102], [60, 102]],
  [[60, 102], [63, 102], [65, 104], [69, 104]],
  [[69, 104], [81, 104], [98, 86], [98, 63]],
  [[98, 63], [98, 35], [71, 31], [60, 41]],
];

/** The middle of the apple's flesh, which a bite is taken toward. */
const HEART: Pt = [60, 72];

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The part of a cubic from `t0` to `t1` as its own cubic (de Casteljau subdivision, twice). */
function part(c: Cubic, t0: number, t1: number): Cubic {
  const head = (q: Cubic, t: number): Cubic => {
    const ab = lerp(q[0], q[1], t);
    const bc = lerp(q[1], q[2], t);
    const cd = lerp(q[2], q[3], t);
    const abc = lerp(ab, bc, t);
    const bcd = lerp(bc, cd, t);
    return [q[0], ab, abc, lerp(abc, bcd, t)];
  };
  const tail = (q: Cubic, t: number): Cubic => {
    const ab = lerp(q[0], q[1], t);
    const bc = lerp(q[1], q[2], t);
    const cd = lerp(q[2], q[3], t);
    const abc = lerp(ab, bc, t);
    const bcd = lerp(bc, cd, t);
    return [lerp(abc, bcd, t), bcd, cd, q[3]];
  };
  const rest = tail(c, t0);
  return t1 >= 1 ? rest : head(rest, (t1 - t0) / (1 - t0));
}

const p2 = (p: Pt): string => `${f(p[0])} ${f(p[1])}`;
const curveTo = (c: Cubic): string => `C${p2(c[1])} ${p2(c[2])} ${p2(c[3])}`;

/** A bite out of the apple: where on the outline it starts and ends (curve index and position along it) and how many tooth marks it leaves. */
interface Bite {
  from: readonly [curve: number, t: number];
  to: readonly [curve: number, t: number];
  dents: number;
  /** How far its middle reaches toward the heart. */
  depth: number;
}

/** The bite that gives Hevalo away when he is caught with the apple. */
const FIRST_BITE: readonly Bite[] = [{ from: [4, 0.9], to: [5, 0.42], dents: 3, depth: 5 }];

/** A point `by` units nearer the apple's heart. */
function deeper(p: Pt, by: number): Pt {
  const reach = Math.hypot(HEART[0] - p[0], HEART[1] - p[1]) || 1;
  return [p[0] + ((HEART[0] - p[0]) / reach) * by, p[1] + ((HEART[1] - p[1]) / reach) * by];
}

/** The tooth-mark endpoints between `a` and `b`, along a line sagging `depth` toward the heart, so a big bite is a hollow, not a straight cut. */
function toothline(a: Pt, b: Pt, count: number, depth: number): Pt[] {
  const sag = deeper(lerp(a, b, 0.5), depth * 2);
  return Array.from({ length: count + 1 }, (_, k) => {
    const t = k / count;
    return lerp(lerp(a, sag, t), lerp(sag, b, t), t);
  });
}

/** The round tooth marks through `pts`, each bulging toward the heart, as arcs. */
function dents(pts: readonly Pt[]): string {
  let d = '';
  for (let k = 1; k < pts.length; k++) {
    const [a, b] = [pts[k - 1]!, pts[k]!];
    const r = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.56;
    // An arc with sweep 1 bulges to the left of its direction, since the canvas's y runs down.
    const cross = (b[0] - a[0]) * (HEART[1] - a[1]) - (b[1] - a[1]) * (HEART[0] - a[0]);
    d += `A${f(r)} ${f(r)} 0 0 ${cross < 0 ? 1 : 0} ${p2(b)}`;
  }
  return d;
}

/** The apple's light source: its shade is the whole apple and its face the same apple scaled toward this point. */
const LIT: Pt = [32, 44];

/**
 * The apple's outline with these bites taken (in order round it), and the flesh each shows. With `k` below 1 it is the
 * lit face: the outline scaled toward `LIT` but with the bites exactly where the whole apple's are, so the face never
 * shows past a bite's edge.
 */
function bitten(bites: readonly Bite[], k = 1): { skin: string; flesh: string } {
  const lit = (p: Pt): Pt => [LIT[0] + (p[0] - LIT[0]) * k, LIT[1] + (p[1] - LIT[1]) * k];
  const face = (c: Cubic): Cubic => [lit(c[0]), lit(c[1]), lit(c[2]), lit(c[3])];
  let skin = `M${p2(lit(APPLE[0]![0]))}`;
  let flesh = '';
  let at: readonly [number, number] = [0, 0];
  const run = (from: readonly [number, number], to: readonly [number, number]): void => {
    for (let i = from[0]; i <= to[0]; i++) {
      const t0 = i === from[0] ? from[1] : 0;
      const t1 = i === to[0] ? to[1] : 1;
      if (t1 > t0) skin += curveTo(face(part(APPLE[i]!, t0, t1)));
    }
  };
  for (const bite of bites) {
    run(at, bite.from);
    const a = part(APPLE[bite.from[0]]!, bite.from[1], 1)[0];
    const b = part(APPLE[bite.to[0]]!, bite.to[1], 1)[0];
    const marks = toothline(a, b, bite.dents, bite.depth);
    skin += k === 1 ? dents(marks) : `L${p2(a)}${dents(marks)}L${p2(lit(b))}`;
    // The flesh is the same row of marks set a little deeper and joined to the first: a band along the bite.
    const inner = marks.map((p) => deeper(p, 7)).reverse();
    flesh += `M${p2(a)}${dents(marks)}L${p2(inner[0]!)}${dents(inner)}Z`;
    at = bite.to;
  }
  run(at, [APPLE.length - 1, 1]);
  return { skin: `${skin}Z`, flesh };
}

/** The apple painted with these bites out of it: its shade, lit face, each bite's flesh, and the patch of light. */
function apple(b: Brush, bites: readonly Bite[]): void {
  const whole = bitten(bites);
  b.fill(whole.skin, RED[1]);
  b.fill(bitten(bites, 0.88).skin, RED[0]);
  if (whole.flesh) b.fill(whole.flesh, FLESH[0]);
  b.fill(oval(39, 58, 5, 9, 20), RED[2]);
}

/** Hevalo's apple, whole, as in the word pictures. */
export function appleSvg(opts: ArtOptions = {}): string {
  const brush = new Brush();
  brush.ground(32);
  brush.line('M60 41C59 32 62 25 67 20', BARK[0], 4.5);
  brush.form('M63 31C68 19 82 16 92 21C88 33 74 38 63 31Z', LEAF, 64, 24, 0.84);
  brush.line('M67 29C74 26 81 23 88 22', LEAF[2], 1.4);
  apple(brush, []);
  return picture(String(brush), prefixFor(opts.idPrefix, 'apple'), opts.size, opts.title);
}

// ───────────────────────────────────────────────────────────── the postmark

/** The postmark a card's stamp is cancelled with: two rings, a date bar across them, and wavy lines running off over the stamp, in one ink. */
export function postmarkSvg(opts: ArtOptions & { ink: string }): string {
  if (!/^#[0-9a-f]{6}$/.test(opts.ink)) throw new RangeError(`art: a postmark's ink is a six-digit colour, not ${String(opts.ink)}`);
  const brush = new Brush();
  brush.line(O(40, 60, 31), opts.ink, 2.4);
  brush.line(O(40, 60, 22), opts.ink, 1.4);
  brush.line('M24 55H56M24 65H56', opts.ink, 1.4);
  let waves = '';
  for (const y of [38, 49, 60, 71, 82]) waves += `M74 ${y}q5.5 -5 11 0t11 0t11 0t11 0`;
  brush.line(waves, opts.ink, 2.2);
  return picture(String(brush), prefixFor(opts.idPrefix, 'postmark', opts.ink.slice(1)), opts.size, opts.title);
}

// ───────────────────────────────────────────────────────────── the two friends, posed

/** How a character holds itself in a pose: only what the rig can already do. */
interface Pose {
  mouth?: MouthShape;
  eyes?: EyeState;
  brows?: BrowState;
  /** Head tilt about the neck, in degrees. */
  tilt?: number;
  /** Each deer ear's lift in degrees (up is positive): left, right. */
  ears?: readonly [number, number];
  /** Degrees the near end of Hamo's moustache lifts. */
  lift?: number;
  /** The bitten apple held in the deer's mouth. */
  apple?: boolean;
}

const POSES = {
  hevalo: {
    // Caught with the apple in his mouth, a bite already gone.
    caught: { eyes: 'wide', ears: [14, 14], apple: true },
    pleased: { eyes: 'happy', mouth: 'grin', ears: [8, 8] },
    curious: { tilt: 9, ears: [16, -6], brows: 'one' },
  },
  hamo: {
    // Pleased with you or with himself: the near end of the moustache goes up.
    proud: { eyes: 'happy', lift: 7, brows: 'raised' },
    laughing: { eyes: 'happy', mouth: 'grin', brows: 'raised', lift: 4, tilt: -3 },
    telling: { mouth: 'a', brows: 'raised' },
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, Pose>>>>;

export type CastWho = keyof typeof POSES;
export type CastPose<K extends CastWho = CastWho> = K extends CastWho ? keyof (typeof POSES)[K] : never;

const turned = (inner: string, deg: number, about: { x: number; y: number }): string =>
  deg === 0 ? inner : `<g transform="rotate(${n(deg)} ${n(about.x)} ${n(about.y)})">${inner}</g>`;

/** The bitten apple in the deer's teeth below the nose, in his units (face 512 across, mouth near 255, 440), with crumbs. */
function heldApple(): string {
  const brush = new Brush();
  apple(brush, FIRST_BITE);
  const [x, y, k, turn] = [255, 478, 1.36, -8];
  const crumbs = [[150, 470, 7], [128, 498, 5], [362, 462, 6], [386, 492, 4.5]].map(([cx, cy, r]) => O(cx!, cy!, r!)).join('');
  return `<g transform="translate(${n(x - 60 * k)} ${n(y - 66 * k)}) scale(${n2(k)}) rotate(${n(turn)} 60 66)">${String(brush)}</g><path d="${crumbs}" fill="${FLESH[1]}"/>`;
}

function assemble(art: CharacterArt, pose: Pose, crop: CharacterCrop): string {
  const mouth = art.mouths[pose.mouth ?? 'rest'];
  const brows = art.brows?.states[pose.brows ?? 'neutral'] ?? '';
  const state = pose.eyes ?? 'open';
  let head: string;
  let extra = '';
  if (art.rig) {
    // The deer: his ears and pupils are separate layers, and his lids lie over the open eyes.
    const rig = art.rig;
    const [left, right] = pose.ears ?? [0, 0];
    const shift = pupilShift(art, { x: 0, y: 0 }, 0);
    const pupil = (side: 'left' | 'right'): string => `<g transform="translate(${n(shift[side].x)} ${n(shift[side].y)})">${rig.look[side].art}</g>`;
    const lids = state === 'open' ? '' : eyesFor(art, state);
    head =
      rig.crown +
      turned(rig.ears.left.art, left, rig.ears.left.pivot) +
      turned(rig.ears.right.art, -right, rig.ears.right.pivot) +
      rig.face +
      rig.look.whites +
      pupil('left') +
      pupil('right') +
      lids +
      brows +
      mouth +
      art.overlay;
    if (pose.apple) extra = heldApple();
  } else {
    const whiskers = art.moustache ? art.moustache.body + turned(art.moustache.end.art, pose.lift ?? 0, art.moustache.end.pivot) : art.overlay;
    head = (art.brows?.bare ?? art.head) + (art.hair?.art ?? '') + eyesFor(art, state) + brows + mouth + whiskers;
  }
  return cropBody(art, crop) + turned(head, pose.tilt ?? 0, art.headPivot) + extra;
}

export interface CastOptions<K extends CastWho = CastWho> {
  who: K;
  pose: CastPose<K>;
  /** The whole figure, head to waist, or head and shoulders (the default). */
  crop?: Exclude<CharacterCrop, 'head'>;
  /** Display width; the crop's own width in drawing units by default. */
  width?: number;
  title?: string;
  idPrefix?: string;
}

/** Hevalo or Hamo in one of the cards' poses, as a standalone picture. */
export function castSvg<K extends CastWho>(opts: CastOptions<K>): string {
  const poses = Object.prototype.hasOwnProperty.call(POSES, opts.who) ? (POSES[opts.who] as Readonly<Record<string, Pose>>) : undefined;
  const pose = poses && Object.prototype.hasOwnProperty.call(poses, opts.pose) ? poses[opts.pose as string] : undefined;
  if (!pose) throw new RangeError(`art: ${String(opts.who)} has no pose called ${String(opts.pose)}`);
  const crop = opts.crop ?? 'bust';
  const prefix = prefixFor(opts.idPrefix, 'cast', opts.who, String(opts.pose), crop);
  const art = characterArt(opts.who, prefix);
  const frame = cropBox(art, crop);
  const width = opts.width ?? frame.w;
  if (!(width > 0) || !Number.isFinite(width)) throw new RangeError(`art: width must be a positive number, got ${String(opts.width)}`);
  const view = `${n(frame.x)} ${n(frame.y)} ${n(frame.w)} ${n(frame.h)}`;
  return picture(assemble(art, pose, crop), prefix, width, opts.title ?? art.name, view, frame.h / frame.w);
}
