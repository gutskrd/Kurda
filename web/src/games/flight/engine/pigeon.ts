/**
 * The pigeon seen from straight above: flat planes lit from the upper left, one shade and one highlight a form. It beats,
 * glides, banks, folds its wings shut to shoot through a cloud, and turns over in a roll or a loop.
 */
import { LETTER_BIRDS } from '@kurda/shared';
import { hexRgb, mixHex, type Pen } from './paint';

/** The darkest darks, kept cool: wing tips, tail bands and the shade every colour steps toward. */
const INK = '#1c1d22';
const DUSK = '#1b2236';
const CHARCOAL = '#22242c';
const PUPIL = '#141a2c';
const CERE = '#fbf8f2';
const RING = '#ee8a5f';

export interface Plumage {
  head: string;
  back: string;
  rump: string;
  wing: string;
  /** the wing's two bars and how strongly they show, if it has them */
  bars: readonly [string, number] | null;
  prim: string;
  tail: string;
  band: string | null;
  beak: string;
  cere: string;
  ring: string;
  white?: boolean;
}

/** A plumage with its one shade step and one highlight step worked out. */
export interface Tones extends Plumage {
  wingShade: string;
  second: string;
  backShade: string;
  edge: string;
  primEdge: string;
  primLine: string;
  line: string | null;
}

/** The app's three reference kinds and the members' golden bird, mapped onto the back of a bird seen from above. */
const KINDS: Record<string, Plumage> = {
  grey: { head: '#687878', back: '#8d9c9c', rump: '#c6cece', wing: '#b4bcbc', bars: [INK, 0.7], prim: '#4b4c55', tail: '#7a8888', band: INK, beak: '#505858', cere: '#f8f8f6', ring: '#e88058' },
  white: {
    head: '#fdfdfd',
    back: '#fbfcfd',
    rump: '#ffffff',
    wing: '#ffffff',
    bars: null,
    prim: '#eef2f5',
    tail: '#f4f7f9',
    band: null,
    beak: '#f2b8bd',
    cere: '#fcd4d8',
    ring: '#ecc49a',
    white: true,
  },
  brown: {
    head: '#ab8a7e',
    back: '#c8b4ac',
    rump: '#ddd0ca',
    wing: '#d8c9c1',
    bars: ['#9c7e76', 0.55],
    prim: '#9a7c72',
    tail: '#b9a198',
    band: '#8c6e66',
    beak: '#505858',
    cere: '#fcfcfc',
    ring: '#d46c48',
  },
  gold: {
    head: '#d8931a',
    back: '#f4bb33',
    rump: '#f8d47e',
    wing: '#fcc23c',
    bars: ['#b8740f', 0.62],
    prim: '#7a4a08',
    tail: '#a8690c',
    band: '#7a4a08',
    beak: '#7a4a08',
    cere: '#fff6d4',
    ring: '#1f9e6e',
  },
};

/** The grey's markings in another colour, every shade derived from that colour as the grey's are from grey. */
function dyed(hex: string): Plumage {
  const [r, g, b] = hexRgb(hex);
  return {
    head: mixHex(hex, DUSK, 0.3),
    back: hex,
    rump: mixHex(hex, '#ffffff', 0.5),
    wing: mixHex(hex, '#f6f8ff', 0.4),
    bars: [mixHex(hex, CHARCOAL, 0.8), 0.62],
    prim: mixHex(hex, CHARCOAL, 0.62),
    tail: mixHex(hex, CHARCOAL, 0.22),
    band: mixHex(hex, CHARCOAL, 0.8),
    beak: mixHex(hex, CHARCOAL, 0.58),
    cere: CERE,
    // an orange eye ring would not show on an orange bird
    ring: r > g + 50 && g > b + 30 ? '#ffd27a' : RING,
  };
}

function tones(p: Plumage): Tones {
  return {
    ...p,
    wingShade: mixHex(p.wing, DUSK, p.white ? 0.1 : 0.16),
    second: mixHex(p.wing, p.white ? '#c9d6e2' : DUSK, p.white ? 0.32 : 0.2),
    backShade: mixHex(p.back, DUSK, p.white ? 0.08 : 0.15),
    edge: mixHex(p.wing, '#ffffff', 0.55),
    primEdge: mixHex(p.prim, '#ffffff', p.white ? 0.6 : 0.22),
    primLine: mixHex(p.prim, p.white ? '#aebdcb' : DUSK, 0.35),
    line: p.white ? '#d3dde6' : null,
  };
}

const plumages = new Map<string, Tones>();

/** A pigeon's paint by kind: a reference kind by name, or the grey's markings dyed in a colour. */
export function plumageOf(kind: string): Tones {
  let t = plumages.get(kind);
  if (!t) {
    const known = KINDS[kind];
    t = tones(known ?? (/^#[0-9a-f]{6}$/i.test(kind) ? dyed(kind) : KINDS.grey!));
    plumages.set(kind, t);
  }
  return t;
}

/** The learner's own pigeon from its place in LETTER_BIRDS, or the grey one where the index is not a bird. */
export function birdKind(index: number): string {
  return LETTER_BIRDS[index] ?? LETTER_BIRDS[0];
}

const undersides = new Map<Tones, Tones>();

/** Seen from below, as it rolls or loops: a paler belly, the near-white underwing, no bars. */
function undersideOf(p: Tones): Tones {
  let u = undersides.get(p);
  if (!u) {
    u = tones({
      ...p,
      back: mixHex(p.back, '#ffffff', 0.24),
      rump: mixHex(p.back, '#ffffff', 0.34),
      wing: mixHex(p.wing, '#ffffff', 0.62),
      prim: mixHex(p.prim, '#ffffff', 0.16),
      tail: mixHex(p.tail, '#ffffff', 0.1),
      bars: null,
    });
    undersides.set(p, u);
  }
  return u;
}

/** Where a bird is in its wing beat, its turn and its tricks. */
export interface Pose {
  phase: number;
  glide: number;
  tuck: number;
  fold: number;
  bank: number;
  time: number;
  roll: number;
  pitch: number;
}

export const newPose = (): Pose => ({ phase: Math.PI, glide: 1, tuck: 0, fold: 0, bank: 0, time: 0, roll: 0, pitch: 0 });

export interface WingPose {
  p: number;
  ext: number;
  sweep: number;
  spread: number;
  dark: number;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Wing pose from the flap phase: up and flexed on the upstroke, flat, long and fingered on the downstroke. */
export function wingPose(o: Pose, side: number): WingPose {
  const s = Math.sin(o.phase);
  const c = Math.cos(o.phase);
  const down = 0.5 - 0.5 * c;
  let theta = 0.16 + 0.8 * s;
  let ext = lerp(0.68, 1, down);
  let sweep = lerp(0.5, 0.2, down);
  let spread = lerp(0.05, 0.1, down);
  const gl = o.glide;
  const tk = o.tuck;
  theta = lerp(theta, 0.08 + Math.sin(o.time * 2.1 + side) * 0.03, gl);
  ext = lerp(ext, 1, gl);
  sweep = lerp(sweep, 0.27, gl);
  spread = lerp(spread, 0.075, gl);
  theta = lerp(theta, 0.42, tk);
  ext = lerp(ext, 0.5, tk);
  sweep = lerp(sweep, 0.98, tk);
  spread = lerp(spread, 0.03, tk);
  // folded shut to shoot through a cloud: the hand laid back along the body, the primaries stacked over the tail
  const fd = o.fold;
  theta = lerp(theta, 1.1, fd);
  ext = lerp(ext, 0, fd);
  sweep = lerp(sweep, 1.44, fd);
  spread = lerp(spread, 0.012, fd);
  theta -= side * o.bank * 0.55;
  return { p: Math.max(0.22, Math.cos(theta)), ext, sweep, spread, dark: Math.max(0, -Math.sin(theta)) * 0.5 + Math.max(0, Math.sin(theta)) * side * 0.12 };
}

/** How far a bird's wing tips reach either side of it, at scale `k`. */
export function wingReach(o: Pose, k: number): number {
  const w = wingPose(o, 1);
  return (6 + (27 + 46 * (0.6 + 0.4 * w.ext) * 0.95) * w.p) * k;
}

type Pt = [number, number];
const PRIM_LEN = [0.9, 1, 0.98, 0.93, 0.86, 0.78, 0.7, 0.62, 0.55];
const rot = (a: number, x: number, y: number): Pt => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];

/** Points in the wing's own flat frame: x out from the shoulder, y back toward the tail. */
function wingPoints(w: WingPose) {
  const A = 26 * (0.78 + 0.22 * w.ext);
  const Hn = 46 * (0.6 + 0.4 * w.ext);
  const wrist: Pt = [A, -8];
  const pivot = add(wrist, rot(w.sweep, -4, 7));
  const feathers = PRIM_LEN.map((k, i) => {
    const a = w.sweep - 0.05 + i * w.spread;
    const L = Hn * k;
    return { a, base: add(pivot, rot(a, 4, 0)), tip: add(pivot, rot(a, L, 0)), wide: 8.6 - i * 0.22 };
  });
  const last = feathers[feathers.length - 1]!;
  return { A, Hn, wrist, pivot, feathers, trailStart: add(pivot, rot(last.a, PRIM_LEN[8]! * Hn * 0.9, 0)), handFront: add(wrist, rot(w.sweep, Hn * 0.36, -0.5)) };
}

function scallopTo(g: Pen, map: (x: number, y: number) => Pt, fn: (t: number) => Pt, n: number, bulge: number): void {
  for (let i = 1; i <= n; i++) {
    const [ax, ay] = fn((i - 1) / n);
    const [bx, by] = fn(i / n);
    const len = Math.hypot(bx - ax, by - ay) || 1;
    g.quadraticCurveTo(...map((ax + bx) / 2 - ((by - ay) / len) * bulge, (ay + by) / 2 + ((bx - ax) / len) * bulge), ...map(bx, by));
  }
}

/** The wing of a bird seen from the side: open and fingered at the top and bottom of its beat (`open` 1), flexed as it passes the body. */
export function sideWingPose(open: number, dark: number): WingPose {
  return { p: 1, ext: lerp(0.72, 1, open), sweep: lerp(0.5, 0.24, open), spread: lerp(0.05, 0.1, open), dark };
}

/** One open wing; seen from above, its span shortens as it lifts or drops (x times the cosine of its angle). */
function drawWing(g: Pen, side: number, w: WingPose, p: Tones, sil: string | null): void {
  paintOpenWing(g, (x, y) => [side * (6 + x * w.p), -8 + y], w, p, sil);
}

/** One open wing drawn in its own flat frame and placed by `map`, so the bird from above and from the side share it. */
export function paintOpenWing(g: Pen, map: (x: number, y: number) => Pt, w: WingPose, p: Tones, sil: string | null): void {
  const P = wingPoints(w);
  const M = (x: number, y: number): void => g.moveTo(...map(x, y));
  const Lt = (x: number, y: number): void => g.lineTo(...map(x, y));
  const Q = (cx: number, cy: number, x: number, y: number): void => g.quadraticCurveTo(...map(cx, cy), ...map(x, y));
  const dk = (c: string): string => (w.dark > 0.01 ? mixHex(c, DUSK, w.dark * 0.35) : c);
  // the primaries, each a long leaf; spread apart on a downstroke they show the bird's fingered wing tip
  P.feathers.forEach((f, i) => {
    const nx = -Math.sin(f.a);
    const ny = Math.cos(f.a);
    const [bx, by] = f.base;
    const [tx, ty] = f.tip;
    const mx = bx + (tx - bx) * 0.6;
    const my = by + (ty - by) * 0.6;
    const hw = f.wide / 2;
    g.beginPath();
    M(bx - nx * hw, by - ny * hw);
    Q(mx - nx * hw * 1.1, my - ny * hw * 1.1, tx, ty);
    Q(mx + nx * hw * 1.25, my + ny * hw * 1.25, bx + nx * hw, by + ny * hw);
    g.closePath();
    g.fillStyle = sil ?? dk(p.prim);
    g.fill();
    if (!sil) {
      g.strokeStyle = i === 0 ? p.primEdge : p.primLine;
      g.lineWidth = 0.7;
      g.beginPath();
      M(bx - nx * hw * 0.4, by - ny * hw * 0.4);
      Q(mx - nx * hw * 0.75, my - ny * hw * 0.75, tx, ty);
      g.stroke();
    }
  });
  // the broad arm: secondaries trailing in soft scallops from the last primary back to the body
  const [sx, sy] = P.trailStart;
  g.beginPath();
  M(0, -2.5);
  Q(P.A * 0.5, -8, ...P.wrist);
  Lt(...P.pivot);
  Lt(sx, sy);
  scallopTo(g, map, (t) => [lerp(sx, 0, t), lerp(sy, 22, t) + Math.sin(t * Math.PI) * 3], 8, 1.8);
  g.closePath();
  g.fillStyle = sil ?? dk(p.second);
  g.fill();
  if (!sil && p.bars) {
    g.save();
    g.clip();
    g.globalAlpha = p.bars[1] * 0.6;
    g.strokeStyle = p.bars[0];
    g.lineWidth = 2;
    g.lineCap = 'round';
    for (const yb of [13.6, 18.6]) {
      g.beginPath();
      M(-1, yb);
      Q(P.A * 0.36, yb + 2.2, P.A * 0.7, yb - 1.4);
      g.stroke();
    }
    g.restore();
    g.globalAlpha = 1;
  }
  if (!sil && p.line) {
    g.strokeStyle = p.line;
    g.lineWidth = 0.7;
    g.stroke();
  }
  // the pale coverts over the arm and the base of the hand, their back edge a row of feather scallops
  const hf = P.handFront;
  const he = add(hf, rot(w.sweep, -4, 10));
  const hc = add(hf, rot(w.sweep, 3, 4.5));
  g.beginPath();
  M(0, -3);
  Q(P.A * 0.5, -8.5, ...P.wrist);
  Lt(...hf);
  Q(...hc, ...he);
  scallopTo(g, map, (t) => [lerp(he[0], 0, t), lerp(he[1], 11.5, t) + Math.sin(t * Math.PI) * 2.5], 7, 2.1);
  g.closePath();
  // the shadow takes the coverts too: they close the gap at the wrist between the arm and the long feathers
  g.fillStyle = sil ?? dk(p.wing);
  g.fill();
  if (sil) return;
  if (p.line) {
    g.strokeStyle = p.line;
    g.lineWidth = 0.7;
    g.stroke();
  }
  // the lit leading edge
  g.strokeStyle = p.edge;
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  g.beginPath();
  M(1, -3.2);
  Q(P.A * 0.5, -8.7, ...P.wrist);
  Lt(hf[0] - 1, hf[1] - 0.6);
  g.stroke();
}

function bodyPath(g: Pen): void {
  g.beginPath();
  g.moveTo(0, -18);
  g.bezierCurveTo(8, -18, 11, -9, 10.8, -1);
  g.bezierCurveTo(10.6, 8, 7.6, 15, 5, 19);
  g.lineTo(-5, 19);
  g.bezierCurveTo(-7.6, 15, -10.6, 8, -10.8, -1);
  g.bezierCurveTo(-11, -9, -8, -18, 0, -18);
  g.closePath();
}

function tailPath(g: Pen, spread: number): void {
  const R = 25;
  const a = spread;
  const oy = 15;
  g.beginPath();
  g.moveTo(-5.5, oy);
  g.lineTo(-Math.sin(a) * R, oy + Math.cos(a) * R);
  for (let i = 1; i <= 6; i++) {
    const a0 = -a + ((i - 1) / 6) * 2 * a;
    const a1 = -a + (i / 6) * 2 * a;
    const am = (a0 + a1) / 2;
    g.quadraticCurveTo(Math.sin(am) * (R + 2.6), oy + Math.cos(am) * (R + 2.6), Math.sin(a1) * R, oy + Math.cos(a1) * R);
  }
  g.lineTo(5.5, oy);
  g.closePath();
}

/**
 * A wing folded shut over the back, as a pigeon shoots through a gap: pale coverts in front crossed by its two bars,
 * the secondaries' scalloped edge behind them, and the dark primaries stacked to a point over the tail.
 */
function drawFolded(g: Pen, side: number, p: Tones, sil: string | null): void {
  const X = (x: number): number => side * x;
  const outline = (): void => {
    g.beginPath();
    g.moveTo(X(2.2), -12.5);
    g.bezierCurveTo(X(8.6), -13.2, X(12.8), -6, X(12.4), 2.5);
    g.bezierCurveTo(X(12), 13, X(7.8), 25, X(2.2), 35.5);
    g.bezierCurveTo(X(1), 26, X(0.4), 12, X(0.3), 0);
    g.bezierCurveTo(X(0.2), -6, X(0.8), -10.5, X(2.2), -12.5);
    g.closePath();
  };
  const tint = (c: string): string => (side > 0 ? mixHex(c, DUSK, 0.1) : c);
  outline();
  g.fillStyle = sil ?? tint(p.prim);
  g.fill();
  if (sil) return;
  g.save();
  outline();
  g.clip();
  g.strokeStyle = p.primLine;
  g.lineWidth = 0.7;
  for (const x of [4.5, 7.5]) {
    g.beginPath();
    g.moveTo(X(x + 4), 12);
    g.quadraticCurveTo(X(x + 1.5), 24, X(2.4), 34);
    g.stroke();
  }
  g.fillStyle = tint(p.second);
  g.beginPath();
  g.moveTo(X(-1), -14);
  g.lineTo(X(14), -14);
  g.lineTo(X(14), 13);
  for (let i = 0; i < 4; i++) {
    const x0 = 13.5 - i * 3.3;
    const x1 = x0 - 3.3;
    g.quadraticCurveTo(X((x0 + x1) / 2 + 0.4), 17.4 + i * 2.4, X(x1), 14.4 + (i + 1) * 2.2);
  }
  g.lineTo(X(-1), 24);
  g.closePath();
  g.fill();
  g.fillStyle = tint(p.wing);
  g.beginPath();
  g.moveTo(X(-1), -14);
  g.lineTo(X(14), -14);
  g.lineTo(X(14), 6);
  for (let i = 0; i < 4; i++) {
    const x0 = 13.5 - i * 3.6;
    const x1 = x0 - 3.6;
    g.quadraticCurveTo(X((x0 + x1) / 2), 9.6 + i * 2, X(x1), 7 + (i + 1) * 1.9);
  }
  g.lineTo(X(-1), 15);
  g.closePath();
  g.fill();
  if (p.bars) {
    g.globalAlpha = p.bars[1] * 0.75;
    g.strokeStyle = p.bars[0];
    g.lineWidth = 2;
    g.lineCap = 'round';
    for (const yb of [3, 8.5]) {
      g.beginPath();
      g.moveTo(X(12.6), yb - 2.6);
      g.quadraticCurveTo(X(7), yb + 1.6, X(0.6), yb + 3.4);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  g.restore();
  // the lit front edge on the sunward wing
  if (side < 0) {
    g.strokeStyle = p.edge;
    g.lineWidth = 1.1;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(X(3.2), -12.2);
    g.bezierCurveTo(X(8.4), -12.6, X(12), -6, X(11.9), 1);
    g.stroke();
  }
  if (p.line) {
    outline();
    g.strokeStyle = p.line;
    g.lineWidth = 0.7;
    g.stroke();
  }
}

const between = (a: number, b: number, t: number): number => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/** Draws one pigeon at (x, y), facing up the screen; `sil` fills it all in one colour, for its shadow. */
export function drawPigeon(g: Pen, x: number, y: number, o: Pose, plume: Tones, k: number, sil: string | null = null): void {
  let p = plume;
  g.save();
  g.translate(x, y);
  g.rotate(o.bank * 0.28);
  g.scale(k, k);
  // a roll narrows the wings to an edge and turns them over; a loop shortens the bird and, past halfway, flips it head to tail
  const cr = Math.cos(o.roll);
  const cp = Math.cos(o.pitch);
  const under = cr * cp < 0;
  if (o.pitch) g.scale(1, Math.sign(cp || 1) * Math.max(0.14, Math.abs(cp)));
  const wr = Math.sign(cr || 1) * Math.max(0.1, Math.abs(cr));
  const bw = 0.84 + 0.16 * Math.abs(cr);
  if (under && !sil) p = undersideOf(p);
  g.save();
  g.scale(Math.max(0.3, Math.abs(cr)), 1);
  const tailSpread = 0.44 + Math.abs(o.bank) * 0.16 - o.tuck * 0.16 - o.fold * 0.2;
  tailPath(g, tailSpread);
  g.fillStyle = sil ?? p.tail;
  g.fill();
  if (!sil && p.band) {
    g.save();
    tailPath(g, tailSpread);
    g.clip();
    g.strokeStyle = p.band;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 15, 24.5, Math.PI / 2 - tailSpread - 0.3, Math.PI / 2 + tailSpread + 0.3);
    g.stroke();
    g.restore();
  }
  if (!sil && p.line) {
    tailPath(g, tailSpread);
    g.strokeStyle = p.line;
    g.lineWidth = 0.7;
    g.stroke();
  }
  g.restore();
  // as the wings close, the open ones fade out from under the body and the folded ones settle over its back
  const shut = sil ? (o.fold > 0.6 ? 1 : 0) : between(0.45, 0.8, o.fold);
  g.save();
  g.scale(wr, 1);
  if (shut < 1) {
    g.globalAlpha = 1 - shut;
    for (const side of [-1, 1]) drawWing(g, side, wingPose(o, side), p, sil);
    g.globalAlpha = 1;
  }
  g.restore();
  g.save();
  g.scale(bw, 1);
  bodyPath(g);
  g.fillStyle = sil ?? p.back;
  g.fill();
  if (!sil) {
    // the back's far side in shade, the pale rump above the tail
    g.save();
    bodyPath(g);
    g.clip();
    g.fillStyle = p.backShade;
    g.beginPath();
    g.ellipse(8, 2, 6, 22, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = p.rump;
    g.beginPath();
    g.ellipse(0, 16, 5.6, 4.6, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    if (p.line) {
      bodyPath(g);
      g.strokeStyle = p.line;
      g.lineWidth = 0.7;
      g.stroke();
    }
  }
  // upside down, the pink feet tucked up under the tail
  if (under && !sil) {
    for (const s of [-1, 1]) {
      g.fillStyle = '#e3868c';
      g.beginPath();
      g.ellipse(s * 2.8, 12.5, 1.7, 2.6, s * 0.3, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
  if (shut > 0) {
    g.save();
    g.scale(wr, 1);
    g.globalAlpha = shut;
    for (const side of [-1, 1]) drawFolded(g, side, p, sil);
    g.globalAlpha = 1;
    g.restore();
  }
  // the neck and the small round head
  g.save();
  g.rotate(o.bank * 0.18);
  g.fillStyle = sil ?? p.head;
  g.beginPath();
  g.ellipse(0, -15, 8.4, 7.4, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(0, -23.5, 6.6, 7.6, 0, 0, Math.PI * 2);
  g.fill();
  if (!sil) {
    g.fillStyle = mixHex(p.head, '#ffffff', p.white ? 0 : 0.1);
    g.beginPath();
    g.ellipse(-1.6, -25, 3.6, 4.6, -0.2, 0, Math.PI * 2);
    g.fill();
    if (p.line) {
      g.strokeStyle = p.line;
      g.lineWidth = 0.7;
      g.beginPath();
      g.ellipse(0, -23.5, 6.6, 7.6, 0, 0, Math.PI * 2);
      g.stroke();
    }
    // the eyes just bulging from the sides of the head
    for (const s of [-1, 1]) {
      g.fillStyle = p.ring;
      g.beginPath();
      g.ellipse(s * 5.5, -25, 1.1, 1.4, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = PUPIL;
      g.beginPath();
      g.arc(s * 5.8, -25.1, 0.7, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = sil ?? p.beak;
  g.beginPath();
  g.moveTo(-1.9, -30.2);
  g.quadraticCurveTo(-0.6, -35, 0, -36.8);
  g.quadraticCurveTo(0.6, -35, 1.9, -30.2);
  g.closePath();
  g.fill();
  // the cere sits on top of the beak, so it shows only while the back is to the sky and fades as the bird turns over
  const top = Math.max(0, Math.min(1, cr * cp * 2.5));
  if (!sil && top > 0) {
    g.globalAlpha = top;
    g.fillStyle = p.cere;
    g.beginPath();
    g.ellipse(0, -31, 2.1, 1.25, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }
  g.restore();
  g.restore();
}

export { PUPIL as PIGEON_PUPIL };
