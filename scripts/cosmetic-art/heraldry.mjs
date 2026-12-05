/**
 * Heraldic figures for the royal set, flat as cut paper: Hevalo's stag in profile, his wings, and the four-point star.
 * Every figure is a list of outlines filled in one colour, so its parts merge into a single silhouette; `cut` gives
 * those outlines the short, uneven snips of a scissor-cut edge.
 *
 * The stag is built on Hevalo's anatomy (shared deer-mark.ts, characters/hevalo.ts): a deer's real proportions, never
 * thinner, and his antlers, a stout beam sweeping up and back with three rounded tines, the tallest at the top.
 */
import { pt } from './kit.mjs';

const rad = (deg) => (deg * Math.PI) / 180;
const unit = ([x, y]) => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};

/** Points along a smooth curve through `points` (Catmull-Rom), `per` to each span, closed into a loop or open. */
export function smooth(points, { closed = true, per = 10 } = {}) {
  const count = points.length;
  const at = (i) => (closed ? points[(i + count) % count] : points[Math.max(0, Math.min(count - 1, i))]);
  const out = [];
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per;
      out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)));
    }
  }
  if (!closed) out.push(points[count - 1]);
  return out;
}

/** Half a circle of radius `r` about `p`, from `side` round through `ahead` to the opposite side (both unit vectors). */
function round(p, side, ahead, r) {
  const out = [];
  for (let k = 1; k < 12; k++) {
    const a = (k / 12) * Math.PI;
    out.push([p[0] + r * (side[0] * Math.cos(a) + ahead[0] * Math.sin(a)), p[1] + r * (side[1] * Math.cos(a) + ahead[1] * Math.sin(a))]);
  }
  return out;
}

/** A tine, a beam or a tail: an outline round the smooth curve through `spine`, `widths` across at its points, round at both ends. */
export function limb(spine, widths, { per = 8 } = {}) {
  const line = smooth(spine, { closed: false, per });
  const last = line.length - 1;
  const width = (i) => {
    const t = (i / last) * (widths.length - 1);
    const j = Math.min(widths.length - 2, Math.floor(t));
    const f = t - j;
    return widths[j] + (widths[j + 1] - widths[j]) * f * f * (3 - 2 * f);
  };
  const ahead = (i) => unit([line[Math.min(last, i + 1)][0] - line[Math.max(0, i - 1)][0], line[Math.min(last, i + 1)][1] - line[Math.max(0, i - 1)][1]]);
  const left = [];
  const right = [];
  line.forEach((p, i) => {
    const [tx, ty] = ahead(i);
    const h = width(i) / 2;
    left.push([p[0] - ty * h, p[1] + tx * h]);
    right.push([p[0] + ty * h, p[1] - tx * h]);
  });
  const [ex, ey] = ahead(last);
  const [sx, sy] = ahead(0);
  return [...left, ...round(line[last], [-ey, ex], [ex, ey], width(last) / 2), ...right.reverse(), ...round(line[0], [sy, -sx], [-sx, -sy], width(0) / 2)];
}

/** One bone of a leg: from `a` to `b`, `wa` and `wb` across, round at both ends so the joints between bones are round. */
function bone(a, b, wa, wb) {
  const t = unit([b[0] - a[0], b[1] - a[1]]);
  const nrm = [-t[1], t[0]];
  const side = (p, w, s) => [p[0] + nrm[0] * (w / 2) * s, p[1] + nrm[1] * (w / 2) * s];
  return [side(a, wa, 1), side(b, wb, 1), ...round(b, nrm, t, wb / 2), side(b, wb, -1), side(a, wa, -1), ...round(a, [-nrm[0], -nrm[1]], [-t[0], -t[1]], wa / 2)];
}

/**
 * A leg through its joints ([x, y, width]: the top inside the body, the knee or hock, the fetlock, the pastern's foot)
 * and its hoof: a small blunt wedge on the end of the pastern, its toe forward, its sole square to the pastern.
 */
export function leg(joints) {
  const out = [];
  for (let i = 1; i < joints.length; i++) {
    const [ax, ay, wa] = joints[i - 1];
    const [bx, by, wb] = joints[i];
    out.push(bone([ax, ay], [bx, by], wa, wb));
  }
  const [px, py, w] = joints[joints.length - 1];
  const [qx, qy] = joints[joints.length - 2];
  const t = unit([px - qx, py - qy]);
  const f = [-t[1], t[0]][0] >= 0 ? [-t[1], t[0]] : [t[1], -t[0]];
  const at = (a, b) => [px + t[0] * a * w + f[0] * b * w, py + t[1] * a * w + f[1] * b * w];
  out.push([at(-0.35, -0.55), at(-0.45, 0.5), at(0.55, 0.98), at(0.6, 0.1), at(0.55, -0.55)]);
  return out;
}

/** An outline moved, turned `turn` degrees about `about`, and scaled `k` from it. */
export function move(outline, { by = [0, 0], turn = 0, about = [0, 0], k = 1 }) {
  const c = Math.cos(rad(turn));
  const s = Math.sin(rad(turn));
  return outline.map(([x, y]) => {
    const dx = (x - about[0]) * k;
    const dy = (y - about[1]) * k;
    return [about[0] + dx * c - dy * s + by[0], about[1] + dx * s + dy * c + by[1]];
  });
}

// ─────────────────────────────────────────────────────────────── the stag

/**
 * His head in its own frame, the poll at the origin and the face toward +x: a forehead falling to a long straight
 * bridge and a blunt muzzle, a jaw deep at the cheek; about two fifths of his height at the shoulder.
 */
const HEAD = [[-3, 4], [0, -1.5], [7, -3], [14, -1.5], [24, 2.5], [33, 5], [38.5, 6.5], [41.5, 10], [41.5, 15.5], [38.5, 19], [31.5, 20.5], [22, 21.5], [13, 24], [5, 23], [-1, 17], [-3, 11]];
const EAR = [[2, -2.5], [-9, -2], [-22, 8], [-11, 10.5], [-1, 8]];

/**
 * One antler after Hevalo's, from its burr, upright in his frame: the beam sweeping up and back and turning forward at
 * its top, which is the tallest tine, and two tines rising forward off its front, stout and rounded as his are.
 */
const ANTLER = [
  { spine: [[0, 0], [-4, -13], [-10, -27], [-12, -41], [-8, -52], [-1, -58]], widths: [12.5, 11.4, 10.8, 10.2, 9.8, 9.4] },
  { spine: [[-2, -9], [7, -14], [13, -22]], widths: [10, 9.4, 9] },
  { spine: [[-10, -29], [0, -35], [5, -43]], widths: [9.8, 9.2, 8.8] },
];

/**
 * The stag's poses, in his own frame: x forward from the back of his rump, y down from the ground, his height at the
 * shoulder 100. Each gives his trunk and neck, where his poll is and how far his head is bowed, his legs (far ones
 * first), his tail, and how his whole body is tipped about his hip. `proud` stands with the near fore leg raised and his
 * head high; `leap` springs, hind legs driving back, fore legs folded under his chest, his neck reaching forward.
 */
const POSES = {
  proud: {
    trunk: [[6, -101], [30, -100], [52, -97], [74, -101], [94, -94], [104, -80], [102, -63], [90, -55], [62, -56], [38, -60], [20, -65], [4, -75], [-3, -89]],
    neck: [[72, -101], [88, -118], [103, -135], [111, -146], [114, -136], [104, -116], [104, -98], [102, -80], [92, -80]],
    poll: [112, -142],
    bow: 40,
    legs: [
      [[24, -70, 24], [20, -50, 15], [11, -30, 10], [14, -9, 8.6], [17, -4.8, 8.6]],
      [[86, -64, 18], [87, -44, 12], [88, -28, 9.6], [89, -9, 8.6], [92, -4.8, 8.6]],
      [[34, -70, 26], [30, -50, 16], [21, -30, 10], [25, -9, 8.6], [28, -4.8, 8.6]],
      [[96, -64, 18], [110, -55, 12], [120, -47, 9.6], [111, -33, 8.6], [111, -27, 8.6]],
    ],
    tail: { spine: [[4, -99], [-2, -97], [-5, -91]], widths: [10, 8, 5.5] },
    tip: 0,
  },
  leap: {
    trunk: [[6, -101], [30, -100], [52, -97], [74, -101], [94, -94], [104, -80], [102, -63], [90, -55], [62, -56], [38, -60], [20, -65], [4, -75], [-3, -89]],
    neck: [[72, -101], [90, -114], [108, -128], [122, -140], [124, -130], [114, -114], [106, -98], [101, -80], [90, -80]],
    poll: [123, -137],
    bow: 30,
    legs: [
      [[22, -72, 24], [6, -62, 15], [-16, -60, 10], [-38, -58, 8.6], [-44, -57, 8.6]],
      [[88, -62, 18], [102, -47, 12], [92, -36, 9.6], [86, -33, 8.6], [82, -32, 8.6]],
      [[34, -72, 26], [16, -54, 16], [-2, -44, 10], [-22, -34, 8.6], [-27, -31, 8.6]],
      [[98, -62, 18], [114, -50, 12], [105, -36, 9.6], [99, -31, 8.6], [95, -30, 8.6]],
    ],
    tail: { spine: [[4, -100], [-3, -104], [-8, -106]], widths: [10, 8, 5.5] },
    tip: -20,
  },
};

/** The hip, which a pose tips his body about. */
const HIP = [30, -70];

/**
 * The wing, raised over his back as heraldry raises it, in its own frame: its root at the origin, its leading edge
 * rising toward -y, and six long feathers fanning up and back off its trailing edge, each ending round.
 */
const WING = {
  sail: [[0, 6], [8, -20], [10, -46], [4, -72], [-6, -94], [-20, -110], [-30, -112], [-34, -96], [-38, -78], [-38, -58], [-32, -40], [-24, -22], [-12, -6]],
  feathers: [
    [[-12, -92], [-30, -124]],
    [[-16, -78], [-42, -112]],
    [[-18, -64], [-50, -96]],
    [[-18, -50], [-55, -76]],
    [[-16, -36], [-53, -54]],
    [[-12, -22], [-43, -33]],
  ],
};

/** A wing as outlines, rooted at `at`, turned `turn` degrees and scaled `k`. */
function wing(at, turn, k) {
  const parts = [smooth(WING.sail), ...WING.feathers.map(([a, b]) => limb([a, [(a[0] + b[0]) / 2 - 2, (a[1] + b[1]) / 2], b], [16, 14, 8]))];
  return parts.map((o) => move(o, { by: at, turn, k }));
}

/**
 * The stag in `pose`, as outlines in his frame (see POSES): `body` (legs, trunk, neck, tail, head and ears) and `rack`
 * (the far antler set back and leaning, so the rack reads as two); `winged`, he carries a pair of wings raised over his
 * back, the far one higher.
 */
export function stag(pose, { winged = false } = {}) {
  const p = POSES[pose];
  const head = (o) => move(o, { by: p.poll, turn: p.bow, k: 1.08 });
  const burr = head([[4, -2]])[0];
  const antler = (by, turn, k = 1) => ANTLER.map((a) => move(limb(a.spine, a.widths), { by: [burr[0] + by[0], burr[1] + by[1]], turn, k: k * 1.1 }));
  const tip = (o) => move(o, { turn: p.tip, about: HIP });
  const wings = winged ? [...wing([64, -104], -2, 0.8), ...wing([76, -96], -16, 0.88)] : [];
  const body = [...wings, ...p.legs.map(leg).flat(), smooth(p.trunk), smooth(p.neck), limb(p.tail.spine, p.tail.widths), head(smooth(HEAD)), head(smooth(EAR))].map(tip);
  const rack = [...antler([-3, 1], -32, 0.94), ...antler([1, 0], 10)].map(tip);
  return { body, rack, outlines: [...body, ...rack] };
}

// ─────────────────────────────────────────────────────────────── the star

/**
 * The four-point star: long points up and down, shorter ones to the sides, its sides drawn in toward its heart, so
 * its points are fine and its middle full. `r` is its height from the middle, `wide` the side points' share of it.
 */
export function star([cx, cy], r, { wide = 0.72, waist = 0.2 } = {}) {
  const tips = [[0, -r], [r * wide, 0], [0, r], [-r * wide, 0]];
  const out = [];
  for (let i = 0; i < 4; i++) {
    const a = tips[i];
    const b = tips[(i + 1) % 4];
    const c = [(a[0] + b[0]) * waist, (a[1] + b[1]) * waist];
    for (let k = 0; k < 14; k++) {
      const t = k / 14;
      const m = 1 - t;
      out.push([cx + m * m * a[0] + 2 * m * t * c[0] + t * t * b[0], cy + m * m * a[1] + 2 * m * t * c[1] + t * t * b[1]]);
    }
  }
  return out;
}

// ─────────────────────────────────────────────────────────────── paper

/**
 * A scissor-cut edge: the outline walked in snips of `step` give or take, each cut a little off the line, straight
 * between, as paper is cut by hand.
 */
export function cut(outline, rnd, { step = 7, jag = 1.2 } = {}) {
  const out = [];
  const count = outline.length;
  let since = 0;
  let next = step * (0.6 + rnd() * 0.8);
  for (let i = 0; i < count; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % count];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!l) continue;
    let t = 0;
    while (since + l * (1 - t) >= next) {
      t += (next - since) / l;
      since = 0;
      next = step * (0.6 + rnd() * 0.8);
      const off = (rnd() * 2 - 1) * jag;
      out.push([a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / l) * off, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / l) * off]);
    }
    since += l * (1 - t);
  }
  return out;
}

/** Twice an outline's signed area: which way round it runs. */
const winding = (o) => o.reduce((s, [x, y], i) => s + x * o[(i + 1) % o.length][1] - o[(i + 1) % o.length][0] * y, 0);

/** Outlines as one path, straight between their points, all run the same way round so where they overlap stays filled. */
export const pathOf = (outlines) => outlines.map((o) => `M${(winding(o) < 0 ? [...o].reverse() : o).map(pt).join(' L')} Z`).join(' ');

/** The bounds of several outlines, [x0, y0, x1, y1]. */
export function bounds(outlines) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const o of outlines) {
    for (const [x, y] of o) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  return [x0, y0, x1, y1];
}
