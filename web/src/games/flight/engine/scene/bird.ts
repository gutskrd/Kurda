/**
 * The pigeon in the round, feather by feather. Its wings are built the way a wing is, on three bones that open and fold,
 * each quill standing on its own place along them and the small feathers in rows over their roots, so a beat, a glide and a
 * dive all come from the bones. They are laid out anew for every picture; the feathers of the body never change and are
 * laid out once for each plumage. No two feathers are alike: each has its own tone, its own ragged edge and its own angle.
 */
import { type Pose, type Tones } from '../pigeon';
import { TAU, clamp, clamp01, hexRgb, mix, mixHex, smooth } from '../paint';
import { buffer, lay, program, shape, type GL } from './gl';
import { LIGHT, shine, type Light } from './light';
import { cross, modelOf, unit, type Frame, type Mat4, type Vec3 } from './math';

/** What a face is made of, which tells the shader how to paint it. */
const SKIN = 0;
const SMOOTH = 1;
const FLUFF = 2;
const COVERT = 3;
const SECOND = 4;
const PRIMARY = 5;
const TAIL = 6;

const STRIDE = 28;
const PARTS = [[0, 3, 'float', 0], [1, 3, 'sbyte', 12], [4, 1, 'byte', 15], [2, 2, 'float', 16], [3, 4, 'byte', 24]] as const;

/** From beak to tail: how far back, how high its middle, half its width and half its height. */
const BODY: ReadonlyArray<readonly [z: number, y: number, w: number, h: number]> = [
  [-0.545, 0.028, 0.012, 0.011],
  [-0.535, 0.032, 0.02, 0.018],
  [-0.505, 0.041, 0.027, 0.026],
  [-0.485, 0.05, 0.036, 0.038],
  [-0.465, 0.06, 0.056, 0.058],
  [-0.435, 0.068, 0.073, 0.075],
  [-0.395, 0.07, 0.082, 0.083],
  [-0.35, 0.062, 0.081, 0.084],
  [-0.3, 0.046, 0.085, 0.092],
  [-0.24, 0.028, 0.104, 0.112],
  [-0.17, 0.012, 0.133, 0.137],
  [-0.09, 0.002, 0.156, 0.152],
  [0.0, -0.002, 0.164, 0.154],
  [0.09, 0.0, 0.156, 0.142],
  [0.18, 0.006, 0.136, 0.12],
  [0.27, 0.014, 0.11, 0.094],
  [0.36, 0.021, 0.086, 0.068],
  [0.45, 0.025, 0.068, 0.044],
  [0.53, 0.026, 0.052, 0.026],
  [0.58, 0.026, 0.02, 0.01],
];
const AROUND = 18;

/** Which quills a wing and the tail carry. */
const PRIMARIES = [0.48, 0.555, 0.58, 0.565, 0.535, 0.5, 0.47, 0.44, 0.415, 0.395];
const SECONDARIES = 11;
const TERTIALS = 4;
const TAILS = 12;
/** Places along a quill; the shader cuts its rounded and frayed outline. */
const ALONG = [0, 0.14, 0.34, 0.54, 0.7, 0.84, 0.94, 1];
const HALF = ALONG.map((t) => (t < 0.1 ? 0.5 : 1));
const ROWS = ALONG.length;
const QUILL = ROWS * 3;
const COVER_LONG = 14;
const COVER_DEEP = 6;
const COVER = COVER_LONG * COVER_DEEP;
const QUILLS = (PRIMARIES.length + SECONDARIES + TERTIALS) * 2 + TAILS;
/** The rows of small feathers over the wing's bones, from the back one forward: where along the skin, how long, how many. */
const COVER_ROWS = [
  [0.6, 0.128, 16, 0.0285],
  [0.42, 0.088, 18, 0.0245],
  [0.24, 0.066, 21, 0.021],
  [0.09, 0.05, 25, 0.0175],
  [-0.02, 0.036, 30, 0.0145],
] as const;
const SMALL = COVER_ROWS.reduce((sum, row) => sum + row[2], 0);
const CARD = 6;
const WING_TOP = COVER + SMALL * CARD;
const MOVING = QUILLS * QUILL + 2 * WING_TOP;

const chance = (n: number): number => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/** One bird's moving vertices as they are laid out: written through both views of the same bytes. */
const bytes = new ArrayBuffer(MOVING * STRIDE);
const floats = new Float32Array(bytes);
const signed = new Int8Array(bytes);
const plain = new Uint8Array(bytes);

type Rgb = readonly [number, number, number];

/** A small feather is a strip of two faces, bent over what it lies on. */
function cardOrder(out: number[], a: number): void {
  out.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a + 2, a + 3, a + 4, a + 3, a + 5, a + 4);
}

function movingOrder(): Uint16Array {
  const out: number[] = [];
  for (let q = 0; q < QUILLS; q++) {
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < 2; c++) {
        const a = q * QUILL + r * 3 + c;
        out.push(a, a + 1, a + 3, a + 1, a + 4, a + 3);
      }
    }
  }
  for (let w = 0; w < 2; w++) {
    const from = QUILLS * QUILL + w * WING_TOP;
    for (let i = 0; i < COVER_LONG - 1; i++) {
      for (let j = 0; j < COVER_DEEP - 1; j++) {
        const a = from + i * COVER_DEEP + j;
        out.push(a, a + 1, a + COVER_DEEP, a + 1, a + COVER_DEEP + 1, a + COVER_DEEP);
      }
    }
    for (let k = 0; k < SMALL; k++) cardOrder(out, from + COVER + k * CARD);
  }
  return new Uint16Array(out);
}

/** A place on the body, `z` from beak to tail and `a` round it from the back. */
function skinAt(z: number, a: number, lift: number): Vec3 {
  let i = 0;
  while (i < BODY.length - 2 && BODY[i + 1]![0] < z) i++;
  const p = BODY[i]!;
  const q = BODY[i + 1]!;
  const u = clamp01((z - p[0]) / (q[0] - p[0]));
  const up = Math.cos(a);
  const w = mix(p[2], q[2], u) + lift;
  // the breast is deeper than the back is high
  const h = (mix(p[3], q[3], u) + lift) * (up < 0 ? 1.12 : 0.9);
  return [Math.sin(a) * w, mix(p[1], q[1], u) + up * h, z];
}
function faceAt(z: number, a: number): Vec3 {
  const p = skinAt(z - 0.012, a, 0);
  const q = skinAt(z + 0.012, a, 0);
  const l = skinAt(z, a - 0.05, 0);
  const r = skinAt(z, a + 0.05, 0);
  return unit(cross([r[0] - l[0], r[1] - l[1], r[2] - l[2]], [p[0] - q[0], p[1] - q[1], p[2] - q[2]]));
}

const EYE_AT: Vec3 = [0.074, 0.084, -0.438];

/** The body: a dark skin, the feathers laid over it row by row from the tail to the beak, the bare parts and the eyes. */
function bodyOf(p: Tones): { data: Uint8Array; order: Uint16Array } {
  const points: Array<readonly [Vec3, Vec3, number, number, Rgb, number, number]> = [];
  const order: number[] = [];
  const put = (at: Vec3, n: Vec3, u: number, v: number, c: Rgb, kind: number, seed = 0): number => points.push([at, n, u, v, c, kind, seed]) - 1;
  // the sheen of a pigeon's neck, green where it catches the light
  const sheen = p.white ? p.head : mixHex(p.head, '#2f7f6c', 0.35);
  const belly = mixHex(p.back, '#ffffff', p.white ? 0 : 0.1);
  const inkAt = (z: number, up: number): string => {
    if (z < -0.498) return p.beak;
    if (z < -0.47) return mixHex(p.cere, p.head, clamp01((z + 0.49) / 0.02));
    if (z < -0.33) return p.head;
    if (z < -0.2) return mixHex(p.head, sheen, smooth(clamp01((z + 0.35) / 0.08)));
    const back = mixHex(sheen, p.back, smooth(clamp01((z + 0.2) / 0.09)));
    const tail = z > 0.42 ? p.tail : mixHex(back, p.rump, smooth(clamp01((z - 0.15) / 0.12)));
    return mixHex(belly, tail, smooth(clamp01(up * 1.6 + 0.55)));
  };
  BODY.forEach(([z], i) => {
    for (let j = 0; j <= AROUND; j++) {
      const a = (j / AROUND) * TAU;
      const bare = z < -0.468;
      const at = skinAt(z, a, 0);
      const ink = hexRgb(inkAt(z, Math.cos(a)));
      put(at, faceAt(clamp(z, -0.53, 0.56), a), a, z, bare ? ink : [ink[0] * 0.85, ink[1] * 0.85, ink[2] * 0.85], bare ? SMOOTH : SKIN);
      if (i < BODY.length - 1 && j < AROUND) {
        const k = i * (AROUND + 1) + j;
        order.push(k, k + 1, k + AROUND + 1, k + 1, k + AROUND + 2, k + AROUND + 1);
      }
    }
  });
  let row = 0;
  for (let z = 0.52; z > -0.474; row++) {
    const near = skinAt(z, Math.PI / 2, 0)[0];
    const long = z > -0.12 ? 0.07 : z > -0.3 ? mix(0.036, 0.07, (z + 0.3) / 0.18) : 0.026;
    const wide = long * (z > -0.3 ? 0.36 : 0.42);
    const count = Math.max(9, Math.round((TAU * near) / (wide * 1.75)));
    for (let j = 0; j < count; j++) {
      const seed = chance(row * 57.3 + j);
      const a = ((j + (row % 2) / 2 + (seed - 0.5) * 0.35) / count) * TAU;
      const own = long * (0.86 + 0.3 * chance(seed * 91));
      const spin = (chance(seed * 53) - 0.5) * 0.22;
      const mid = skinAt(z + own * 0.4, a, 0);
      if (Math.hypot(Math.abs(mid[0]) - EYE_AT[0], mid[1] - EYE_AT[1], mid[2] - EYE_AT[2]) < 0.03) continue;
      const first = points.length;
      for (const t of [0, 0.5, 1]) {
        const at = Math.min(z + own * t, 0.575);
        const girth = Math.max(0.02, skinAt(at, Math.PI / 2, 0)[0]);
        const turn = (spin * own * t) / girth;
        for (const k of [-1, 1]) {
          const b = a + turn + (k * wide) / girth;
          put(skinAt(at, b, 0.0015 + (0.004 + 0.004 * seed) * t * (long / 0.07)), faceAt(clamp(at, -0.5, 0.55), b), k, t, hexRgb(inkAt(z, Math.cos(a))), FLUFF, seed);
        }
      }
      cardOrder(order, first);
    }
    z -= long * 0.4;
  }
  for (const side of [-1, 1]) {
    // the bare skin round the eye, the iris, the pupil and the light in it
    for (const [rad, ink, out, up] of [[0.022, mixHex(p.head, '#8a8f98', 0.5), 0, 0], [0.017, p.ring, 0.002, 0], [0.0098, '#0d1018', 0.004, 0], [0.0032, '#ffffff', 0.0056, 0.0052]] as const) {
      const at: Vec3 = [side * (EYE_AT[0] + out), EYE_AT[1] + up, EYE_AT[2] - up * 0.5];
      const n: Vec3 = unit([side, 0.25, -0.25]);
      const k = put([at[0] + side * 0.003, at[1], at[2]], n, 0, 0, hexRgb(ink), SMOOTH);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        put([at[0] - side * Math.max(0, Math.sin(a)) * rad * 0.35, at[1] + Math.sin(a) * rad, at[2] + Math.cos(a) * rad], n, 0, 0, hexRgb(ink), SMOOTH);
        order.push(k, k + 1 + i, k + 1 + ((i + 1) % 12));
      }
    }
  }
  const data = new ArrayBuffer(points.length * STRIDE);
  const f = new Float32Array(data);
  const s = new Int8Array(data);
  const b = new Uint8Array(data);
  points.forEach(([at, n, u, v, c, kind, seed], k) => {
    const o = k * STRIDE;
    f.set([at[0], at[1], at[2]], o / 4);
    s.set([n[0] * 127, n[1] * 127, n[2] * 127], o + 12);
    b[o + 15] = seed * 255;
    f.set([u, v], o / 4 + 4);
    b.set([c[0], c[1], c[2], kind], o + 24);
  });
  return { data: new Uint8Array(data), order: new Uint16Array(order) };
}

interface Inks {
  prim: Rgb;
  primTip: Rgb;
  second: Rgb;
  covert: Rgb;
  under: Rgb;
  tail: Rgb;
}

/** Everything the wing's bones do in one picture. */
interface Wing {
  side: number;
  /** the arm's and the hand's lift above level */
  arm: number;
  hand: number;
  open: number;
  twist: number;
  /** how far the quills' tips are pressed up by the air, or trail below on the way up */
  press: number;
  spread: number;
}

/** A pose's wings: the hand follows the arm a moment later, and draws in on the way up. */
export function wingOf(o: Pose, side: number): Wing {
  const lag = 0.62;
  const beat = Math.sin(o.phase);
  const down = 0.5 - 0.5 * Math.cos(o.phase);
  const g = o.glide;
  const calm = Math.sin(o.time * 2.1 + side) * 0.02;
  let arm = mix(0.14 + 0.72 * beat, 0.1 + calm, g);
  let hand = mix(0.12 + 0.95 * Math.sin(o.phase - lag), 0.05 + calm * 1.6, g);
  let open = mix(mix(0.62, 1, smooth(down)), 1, g);
  let press = mix(Math.cos(o.phase - 0.3) < 0 ? -Math.cos(o.phase - 0.3) * 0.26 : Math.cos(o.phase - 0.3) * -0.1, 0.13, g);
  let twist = mix(-Math.cos(o.phase) * -0.16 + 0.06, 0.15, g);
  let spread = mix(mix(0.75, 1, down), 1, g);
  arm = mix(arm, 0.34, o.tuck);
  hand = mix(hand, 0.1, o.tuck);
  open = mix(open, 0.52, o.tuck);
  spread = mix(spread, 0.5, o.tuck);
  arm = mix(arm, 0.16, o.fold);
  hand = mix(hand, 0.02, o.fold);
  open = mix(open, 0.03, o.fold);
  press = mix(press, 0.02, o.fold);
  twist = mix(twist, 0, o.fold);
  spread = mix(spread, 0.16, o.fold);
  // in a turn the wing outside it reaches higher and wider
  arm -= side * o.bank * 0.12 * (1 - o.fold);
  return { side, arm, hand, open, twist, press, spread };
}

const SHOULDER: Vec3 = [0.088, 0.07, -0.13];
const BONE = [0.2, 0.28, 0.23] as const;

/** Where the wing tip is, in the bird's own space: the trails of a fast flight hang from it. */
export function tipOf(o: Pose, side: number): Vec3 {
  const w = wingOf(o, side);
  const reach = 0.12 + 0.86 * w.open;
  return [side * (SHOULDER[0] + reach * Math.cos((w.arm + w.hand) / 2)), SHOULDER[1] + reach * Math.sin((w.arm * 0.6 + w.hand) / 1.6), mix(0.52, 0.02, w.open)];
}

let head = 0;
function vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: Rgb, kind: number, seed = 0): void {
  const o = head * STRIDE;
  const i = o >> 2;
  floats[i] = x;
  floats[i + 1] = y;
  floats[i + 2] = z;
  const n = 127 / (Math.hypot(nx, ny, nz) || 1);
  signed[o + 12] = nx * n;
  signed[o + 13] = ny * n;
  signed[o + 14] = nz * n;
  plain[o + 15] = seed * 255;
  floats[i + 4] = u;
  floats[i + 5] = v;
  plain[o + 24] = c[0];
  plain[o + 25] = c[1];
  plain[o + 26] = c[2];
  plain[o + 27] = kind;
  head += 1;
}

/** One quill from `base` along `dir`, its flat side facing `up`: cupped, rounded at the tip and bent by the air. */
function quill(bx: number, by: number, bz: number, dx: number, dy: number, dz: number, ux: number, uy: number, uz: number, long: number, wide: number, bend: number, side: number, c: Rgb, kind: number, seed: number): void {
  // across the quill, toward the wing's leading edge
  const ax = (uy * dz - uz * dy) * side;
  const ay = (uz * dx - ux * dz) * side;
  const az = (ux * dy - uy * dx) * side;
  for (let r = 0; r < ROWS; r++) {
    const t = ALONG[r]!;
    const w = HALF[r]! * wide;
    const l = t * long;
    const lift = bend * t * t * long;
    const lean = -2 * bend * t;
    for (let k = -1; k <= 1; k++) {
      const cup = k === 0 ? 0 : -w * 0.16;
      vertex(
        bx + dx * l + ux * (lift + cup) + ax * w * k,
        by + dy * l + uy * (lift + cup) + ay * w * k,
        bz + dz * l + uz * (lift + cup) + az * w * k,
        ux + dx * lean + ax * k * 0.28,
        uy + dy * lean + ay * k * 0.28,
        uz + dz * lean + az * k * 0.28,
        k,
        t,
        c,
        kind,
        seed,
      );
    }
  }
}

function layWing(w: Wing, ink: Inks, cover: () => void): void {
  const { side, open } = w;
  const a1 = mix(-1.42, -0.5, open);
  const a2 = mix(1.3, 0.4, open);
  const a3 = mix(-1.5, -0.12, open);
  const [l1, l2, l3] = BONE;
  const elbow = [Math.cos(a1) * l1, Math.sin(a1) * l1] as const;
  const wrist = [elbow[0] + Math.cos(a2) * l2, elbow[1] + Math.sin(a2) * l2] as const;
  const ct = Math.cos(w.twist);
  const st = Math.sin(w.twist);
  /** The wing's own axes at a lift of `a`: outward, forward, and up from its face. */
  const axes = (a: number): readonly [number, number, number, number, number, number, number, number, number] => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    return [side * c, s, 0, side * s * st, -c * st, -ct, -side * s * ct, c * ct, -st];
  };
  const A = axes(w.arm);
  const wx = side * SHOULDER[0] + A[0] * wrist[0] + A[3] * wrist[1];
  const wy = SHOULDER[1] + A[1] * wrist[0] + A[4] * wrist[1];
  const wz = SHOULDER[2] + A[2] * wrist[0] + A[5] * wrist[1];
  const quillAt = (px: number, py: number, pz: number, ax: readonly number[], angle: number, long: number, wide: number, bend: number, stack: number, c: Rgb, kind: number, own: number): void => {
    const seed = chance(own + side * 40);
    long *= 0.985 + 0.03 * seed;
    angle += (chance(seed * 31) - 0.5) * 0.035;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    quill(px + ax[6]! * stack, py + ax[7]! * stack, pz + ax[8]! * stack, ax[0]! * ca + ax[3]! * sa, ax[1]! * ca + ax[4]! * sa, ax[2]! * ca + ax[5]! * sa, ax[6]!, ax[7]!, ax[8]!, long, wide, bend, side, c, kind, seed);
  };
  PRIMARIES.forEach((long, i) => {
    // the outermost quill first; the inner ones lie over it and turn more and more toward the tail
    const t = i / (PRIMARIES.length - 1);
    const at = 1 - t;
    const H = axes(mix(w.hand, w.arm, t * t * 0.55));
    const bx = Math.cos(a3) * l3 * at;
    const by = Math.sin(a3) * l3 * at;
    const openAngle = -0.2 - 1.18 * t ** 0.92;
    const shut = -1.5 - 0.05 * t;
    const angle = mix(shut, mix(mix(-0.75, -1.4, t), openAngle, w.spread), clamp01(open * 1.15));
    quillAt(wx + H[0] * bx + H[3] * by, wy + H[1] * bx + H[4] * by, wz + H[2] * bx + H[5] * by, H, angle, long, 0.044 + t * 0.004, w.press * (1 - t * 0.55), i * 0.0024, ink.prim, PRIMARY, i);
  });
  for (let i = 0; i < SECONDARIES; i++) {
    const t = i / (SECONDARIES - 1);
    const x = mix(wrist[0], elbow[0], t);
    const y = mix(wrist[1], elbow[1], t);
    const angle = mix(-1.52, -1.42 - t * 0.2, open);
    const long = mix(0.385, 0.35, t);
    quillAt(side * SHOULDER[0] + A[0] * x + A[3] * y, SHOULDER[1] + A[1] * x + A[4] * y, SHOULDER[2] + A[2] * x + A[5] * y, A, angle, long, 0.037, w.press * 0.35, 0.026 + i * 0.002, ink.second, SECOND, 12 + i);
  }
  for (let i = 0; i < TERTIALS; i++) {
    const t = (i + 0.6) / TERTIALS;
    const x = elbow[0] * (1 - t);
    const y = elbow[1] * (1 - t);
    quillAt(side * SHOULDER[0] + A[0] * x + A[3] * y, SHOULDER[1] + A[1] * x + A[4] * y, SHOULDER[2] + A[2] * x + A[5] * y, A, mix(-1.5, -1.6, open), mix(0.37, 0.42, t), 0.044, 0.03, 0.05 + i * 0.003, ink.second, SECOND, 25 + i);
  }
  // the small feathers over the bones: from the leading edge back over the roots of the quills
  cover();
  const H = axes(w.hand);
  const tipX = Math.cos(a3) * l3 * 1.04;
  const tipY = Math.sin(a3) * l3 * 1.04;
  /** The skin over the bones at `t`, from the shoulder out to the hand's end: where it starts, which way it runs back, its face. */
  const column = (t: number): { at: Vec3; along: Vec3; face: Vec3; back: number; thick: number; onHand: number } => {
    const onHand = clamp01((t - 0.6) / 0.4);
    const onArm = clamp01(t / 0.6);
    // the skin between shoulder and wrist runs ahead of the elbow
    const px = mix(-0.01, wrist[0], onArm);
    const py = mix(0.012, wrist[1] + 0.012, onArm) + Math.sin(onArm * Math.PI) * -0.012 * open;
    const dir = mix(mix(-1.55, -1.5, onArm), mix(-1.5, mix(-1.45, -0.62, w.spread), open), onHand);
    const N = onHand > 0 ? axes(mix(w.arm, w.hand, smooth(onHand))) : A;
    const at: Vec3 =
      onHand > 0
        ? [wx + H[0] * tipX * onHand + H[3] * (tipY * onHand + 0.012), wy + H[1] * tipX * onHand + H[4] * (tipY * onHand + 0.012), wz + H[2] * tipX * onHand + H[5] * (tipY * onHand + 0.012)]
        : [side * SHOULDER[0] + A[0] * px + A[3] * py, SHOULDER[1] + A[1] * px + A[4] * py, SHOULDER[2] + A[2] * px + A[5] * py];
    const ca = Math.cos(dir);
    const sa = Math.sin(dir);
    return { at, along: [N[0] * ca + N[3] * sa, N[1] * ca + N[4] * sa, N[2] * ca + N[5] * sa], face: [N[6], N[7], N[8]], back: mix(0.2, 0.075, smooth(onHand)), thick: mix(0.046, 0.016, t), onHand };
  };
  const humpOf = (v: number, thick: number, onHand: number): number => Math.sin(clamp01(v * 1.35 + 0.1) * Math.PI * 0.72) * thick + 0.03 * (1 - onHand) * v;
  for (let i = 0; i < COVER_LONG; i++) {
    const t = i / (COVER_LONG - 1);
    const { at, along: d, face: N, back, thick, onHand } = column(t);
    for (let j = 0; j < COVER_DEEP; j++) {
      const v = j / (COVER_DEEP - 1);
      const l = back * v;
      const hump = humpOf(v, thick, onHand);
      const slant = v < 0.12 ? -0.9 : (v - 0.35) * 0.55;
      vertex(at[0] + d[0] * l + N[0] * hump, at[1] + d[1] * l + N[1] * hump, at[2] + d[2] * l + N[2] * hump, N[0] + d[0] * slant, N[1] + d[1] * slant, N[2] + d[2] * slant, t * 9, v, ink.under, SKIN);
    }
  }
  COVER_ROWS.forEach(([from, long, count, wide], r) => {
    for (let i = 0; i < count; i++) {
      const seed = chance(r * 71 + i * 3.7);
      const t = clamp((i + 0.5 + (r % 2 ? 0.25 : -0.25) + (seed - 0.5) * 0.3) / count, 0, 1);
      const { at, along: d, face: N, back, thick, onHand } = column(t);
      const ax = side * (N[1] * d[2] - N[2] * d[1]);
      const ay = side * (N[2] * d[0] - N[0] * d[2]);
      const az = side * (N[0] * d[1] - N[1] * d[0]);
      const own = long * (0.9 + 0.22 * chance(seed * 17)) * mix(1, 0.78, onHand);
      const lean = (chance(seed * 23) - 0.5) * 0.2;
      const half = wide * mix(1, 0.7, onHand) * mix(0.62, 1, open);
      for (let q = 0; q < 3; q++) {
        const u = q / 2;
        const l = back * from + own * u;
        const v = l / back;
        const hump = humpOf(Math.max(0, v), thick, onHand) + (v < 0 ? v * thick : 0) + 0.003 + (0.004 + 0.006 * seed) * u + r * 0.0012;
        const slant = clamp((v - 0.3) * 0.6, -0.6, 0.4) - 0.1;
        for (let k = -1; k <= 1; k += 2) {
          const across = half * k + lean * own * u;
          vertex(at[0] + d[0] * l + N[0] * hump + ax * across, at[1] + d[1] * l + N[1] * hump + ay * across, at[2] + d[2] * l + N[2] * hump + az * across, N[0] + d[0] * slant, N[1] + d[1] * slant, N[2] + d[2] * slant, k, u, ink.covert, COVERT, seed);
        }
      }
    }
  });
}

export interface Bird {
  frame: Frame;
  size: number;
  pose: Pose;
  /** how far it leans its head back to level */
  level: number;
  /** how far the tail is fanned, from shut to braking */
  fan: number;
  tones: Tones;
}

const VERTEX = `
layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in vec2 uv; layout(location=3) in vec4 ink; layout(location=4) in float seed;
uniform mat4 uLens, uModel; uniform float uLevel;
out vec3 vNormal, vInk, vRel; out vec2 vUv; flat out int vKind; flat out float vSeed; out float vAlong;
uniform vec3 uEye;
void main() {
  vKind = int(ink.a * 255. + .5);
  vec3 p = at, n = normal;
  vAlong = at.z;
  // the head stays level while the body leans into a turn
  float w = vKind < ${COVERT} ? smoothstep(-.2, -.36, p.z) * uLevel : 0.;
  float c = cos(w), s = sin(w);
  p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy;
  vec4 world = uModel * vec4(p, 1.);
  vNormal = mat3(uModel) * n; vInk = ink.rgb; vUv = uv; vSeed = seed; vRel = world.xyz - uEye;
  gl_Position = uLens * world;
}`;
const FRAGMENT = `
${LIGHT}
in vec3 vNormal, vInk, vRel; in vec2 vUv; flat in int vKind; flat in float vSeed; in float vAlong; out vec4 outInk;
uniform vec3 uBar, uBand, uPrimEdge; uniform vec3 uMarks; uniform vec3 uLifted;
float chance(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float wander(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(chance(i), chance(i + 1.), f); }
void main() {
  vec3 n = normalize(vNormal);
  vec3 eye = normalize(-vRel);
  // feathers lie in each other's shade, which makes a grey bird darker than its colours say; a white one is white all through,
  // and a coloured one keeps its colour without turning deep
  float least = min(vInk.r, min(vInk.g, vInk.b)), gay = smoothstep(.1, .34, max(vInk.r, max(vInk.g, vInk.b)) - least);
  vec3 c = linear(vInk) * mix(mix(.34, 1., gay), .85, smoothstep(.76, .92, least));
  c = mix(c, vec3(dot(c, vec3(.3, .55, .15))), gay * .2);
  float x = vUv.x, t = vUv.y, ax = abs(x);
  float cover = 1., ao = 1., under = 0., glow = 0., sheen = .05;
  if (vKind == ${SKIN}) { c *= .55; if (dot(n, eye) < 0.) { n = -n; c *= 1.5; } }
  if (vKind > ${SMOOTH}) {
    // the outline: rounded at the tip, the outer quills narrowed toward it, and the barbs apart here and there
    float side = x > 0. ? 1. : 7.;
    float wide = 1.;
    float slant = t + ax * .1;
    if (vKind == ${FLUFF}) wide = sqrt(max(0., 1. - pow(max((t - .3) / .7, 0.), 2.2)));
    else if (vKind == ${COVERT}) wide = sqrt(max(0., 1. - pow(max((t - .5) / .5, 0.), 2.4)));
    else if (vKind == ${SECOND}) wide = sqrt(max(0., 1. - pow(max((t - .84) / .16, 0.), 2.2)));
    else if (vKind == ${TAIL}) wide = sqrt(max(0., 1. - pow(max((t - .92) / .08, 0.), 2.6)));
    else wide = (x > 0. ? mix(.72, .46, smoothstep(.25, .6, t)) : mix(1., .62, smoothstep(.4, .75, t))) * sqrt(max(0., 1. - pow(max((t - .74) / .26, 0.), 2.4)));
    float small = vKind < ${SECOND} ? 1. : 0.;
    float fray = wander(slant * mix(11., 5., small) + vSeed * 91. + side);
    wide -= smoothstep(.8, 1., fray) * mix(.42, .15, small) * smoothstep(.12, .4, t);
    wide -= (wander(slant * mix(120., 34., small) + vSeed * 37. + side) - .3) * mix(.028, .16, small);
    float edge = wide - ax;
    cover = clamp(edge / max(fwidth(ax) * 1.4, 1e-4) + .5, 0., 1.);
    if (cover < .06) discard;
    if (vKind > ${COVERT} && dot(n, eye) < 0.) { n = -n; under = 1.; }
    // the feather's own rounding, from the way its lines run across the picture
    vec3 px = dFdx(vRel), py = dFdy(vRel);
    vec2 ux = dFdx(vUv), uy = dFdy(vUv);
    vec3 across = normalize((px * uy.y - py * ux.y) * sign(ux.x * uy.y - ux.y * uy.x) + 1e-9);
    vec3 along = normalize((py * ux.x - px * uy.x) * sign(ux.x * uy.y - ux.y * uy.x) + 1e-9);
    float close = 1. - smoothstep(.02, .09, max(fwidth(x), fwidth(t)));
    // seen from farther off, single feathers melt into one coat
    float apart = mix(.16, .8, 1. - smoothstep(.03, .2, max(fwidth(x) * .5, fwidth(t))));
    float barb = wander((t * mix(3.2, 1., small) + ax * .32) * 46. + vSeed * 53. + side) - .5;
    n = normalize(n + across * x * mix(.34, .5 * apart, small) + along * ((t - .62) * mix(.12, .5 * apart, small) + barb * .5 * close));
    // no two feathers have quite the same tone
    c *= 1. + (vSeed - .5) * mix(.26, .34 * apart, small);
    c *= mix(vec3(1.05, 1., .94), vec3(.95, 1., 1.05), chance(vSeed * 77.));
    c *= 1. + barb * .34 * close;
    if (vKind == ${FLUFF} || vKind == ${COVERT}) {
      ao = mix(1., mix(.3, 1., smoothstep(.12, .62, t)), apart);
      c = mix(c, c * 1.3, smoothstep(.3, .02, edge) * .55 * apart);
      c *= mix(.8, 1., smoothstep(.0, .22, ax + (1. - t) * .1));
      sheen = .09;
    } else {
      // the vane on the leading side is pale and narrow, the other runs in under the next quill
      float hid = smoothstep(.95, .1, -x);
      ao = mix(.5, 1., hid) * (.6 + .4 * smoothstep(.1, .5, t));
      c = mix(c, c * .45, smoothstep(.07, .02, ax) * .7);
      c = mix(c, c * 1.22, smoothstep(.16, .0, edge) * .6);
      if (vKind == ${PRIMARY}) {
        c = mix(c, linear(uPrimEdge), smoothstep(.12, .0, edge) * .4 * step(0., x) * step(t, .9));
        c *= mix(1.3, .72, smoothstep(.15, .95, t));
      }
      if (vKind == ${SECOND}) c = mix(c, linear(uBar) * (.8 + .4 * vSeed), uMarks.x * (1. - under) * smoothstep(.6, .66, t + barb * .03) * smoothstep(.87, .82, t + barb * .03));
      if (vKind == ${TAIL}) {
        c = mix(c, linear(uBand), uMarks.y * smoothstep(.7, .75, t + barb * .03) * smoothstep(.97, .93, t));
        ao = mix(.6, 1., smoothstep(1., .3, ax));
      }
      if (under > .5) c = mix(c, uLifted * uLifted, vKind == ${PRIMARY} ? .42 : .6);
      glow = .5;
      sheen = .1;
    }
  }
  float d = dot(n, uSun);
  float wrap = max((d + .12) / 1.12, 0.);
  vec3 light = uSunColour * wrap * mix(.55, 1., ao) + (uSky * (.6 + .4 * n.y) + mix(vec3(dot(uBounce, vec3(.4))), uBounce, .55) * (.5 - .5 * n.y) * 1.3) * ao;
  // light comes through a wing held against the sun
  light += uSunColour * max(-d, 0.) * glow * ao;
  vec3 h = normalize(eye + uSun);
  float shine = pow(max(dot(n, h), 0.), 18.) * sheen * step(0., d);
  float rim = pow(1. - max(dot(n, eye), 0.), 3.5);
  c = c * light + uSunColour * shine + rim * (uSky * .1 + uSunColour * .22 * max(dot(-eye, uSun) + .3, 0.)) * ao * (vKind < ${SECOND} ? 1. : .4);
  // the play of green and rose on the neck
  if (vKind == ${FLUFF}) {
    float neck = smoothstep(-.34, -.28, vAlong) * smoothstep(-.14, -.2, vAlong) * uMarks.z;
    c += neck * mix(vec3(.05, .2, .13), vec3(.18, .07, .12), smoothstep(.45, .95, dot(n, eye))) * (.25 * uSky + uSunColour * pow(max(dot(n, h), 0.), 5.)) * ao;
  }
  if (vKind == ${SMOOTH}) c += uSunColour * pow(max(dot(n, h), 0.), 60.) * .5;
  outInk = vec4(screen(c), cover);
}`;

export interface Birds {
  draw(lensView: Mat4, light: Light, eye: Vec3, list: readonly Bird[]): void;
}

export function makeBirds(gl: GL): Birds {
  const ink = program(gl, VERTEX, FRAGMENT, []);
  const moving = buffer(gl, MOVING * STRIDE);
  const index = movingOrder();
  const order = gl.createBuffer();
  const wings = shape(gl, () => {
    lay(gl, moving, STRIDE, PARTS);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  });
  const bodies = new Map<Tones, { vao: WebGLVertexArrayObject; count: number; inks: Inks }>();
  const bodyFor = (p: Tones): { vao: WebGLVertexArrayObject; count: number; inks: Inks } => {
    let b = bodies.get(p);
    if (!b) {
      const { data, order: list } = bodyOf(p);
      const vao = shape(gl, () => {
        lay(gl, buffer(gl, data), STRIDE, PARTS);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, list, gl.STATIC_DRAW);
      });
      b = { vao, count: list.length, inks: { prim: hexRgb(p.prim), primTip: hexRgb(p.primLine), second: hexRgb(p.second), covert: hexRgb(p.wing), under: hexRgb(mixHex(p.wing, '#ffffff', 0.3)), tail: hexRgb(p.tail) } };
      bodies.set(p, b);
    }
    return b;
  };
  const model = new Float32Array(16);
  return {
    draw(lensView, light, eye, list) {
      ink.use();
      shine(ink, light, eye);
      ink.m('uLens', lensView);
      // each feather's frayed edge is softened by the picture's own samples
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      for (const b of list) {
        const p = b.tones;
        const body = bodyFor(p);
        head = 0;
        const left = wingOf(b.pose, -1);
        const right = wingOf(b.pose, 1);
        const covers = QUILLS * QUILL;
        let after = 0;
        const quills = (PRIMARIES.length + SECONDARIES + TERTIALS) * QUILL;
        layWing(left, body.inks, () => {
          after = head;
          head = covers;
        });
        head = after;
        layWing(right, body.inks, () => {
          after = head;
          head = covers + WING_TOP;
        });
        head = quills * 2;
        // the tail: twelve quills fanned from the rump, the middle pair on top
        const fan = 0.05 + b.fan * 0.52;
        for (let i = 0; i < TAILS; i++) {
          const k = i < TAILS / 2 ? i : TAILS / 2 - 1 - (i - TAILS / 2);
          const out = 1 - k / (TAILS / 2 - 0.5);
          const side = i < TAILS / 2 ? -1 : 1;
          const a = side * out * fan;
          const dip = -0.03 * out * b.fan;
          quill(side * out * 0.034, 0.028 - out * 0.012, 0.44, Math.sin(a), dip, Math.cos(a), 0, 1, 0, 0.45 - out * 0.03, 0.05, 0.03, side, body.inks.tail, TAIL, chance(i * 5.3));
        }
        modelOf(b.frame, b.size, model);
        ink.m('uModel', model);
        ink.f('uLevel', clamp(b.level, -1.2, 1.2));
        ink.v('uBar', hexRgb(p.bars?.[0] ?? p.wing).map((v) => v / 255));
        ink.v('uBand', hexRgb(p.band ?? p.tail).map((v) => v / 255));
        ink.v('uPrimEdge', hexRgb(p.primEdge).map((v) => v / 255));
        ink.v('uLifted', hexRgb(mixHex(p.wing, '#ffffff', 0.4)).map((v) => v / 255));
        ink.f('uMarks', p.bars?.[1] ?? 0, p.band ? 0.85 : 0, p.white ? 0.15 : 1);
        gl.bindVertexArray(body.vao);
        gl.drawElements(gl.TRIANGLES, body.count, gl.UNSIGNED_SHORT, 0);
        gl.bindVertexArray(wings);
        gl.bindBuffer(gl.ARRAY_BUFFER, moving);
        gl.bufferData(gl.ARRAY_BUFFER, floats, gl.DYNAMIC_DRAW);
        gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
      }
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    },
  };
}
