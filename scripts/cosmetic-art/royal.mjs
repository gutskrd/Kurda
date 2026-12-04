/**
 * The royal set, worn only by Hevalo+ members and never sold: a gold crown set with the flag's colours, a gold
 * ring with the same crown at its head, and royal velvet brocaded in gold (its scene is drawn here, its cloth by
 * velvet.mjs). They are drawn as the shop's pieces are, but kept in lists of their own, so the shop's lists and
 * their files' numbers stay as they are.
 */
import { crescent, rim, softly, specks, strokes, within } from './brush.mjs';
import { linear, radial } from './icons.mjs';
import { Canvas, between, n, pt, random, sunRays } from './kit.mjs';
import { BOX, P, ring, round, tangent } from './ring.mjs';
import { Scene } from './backgrounds.mjs';
import { glow } from './nature.mjs';
import { hemAt } from './velvet.mjs';
import { Still } from './still.mjs';

const rad = (deg) => (deg * Math.PI) / 180;
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const poly = (points) => `M${points.map(pt).join(' L')} Z`;
/** The dark of the cuts and edges in gold. */
const INK = '#2a1606';

// ─────────────────────────────────────────────────────────────── the crown

/** The crown's band: an ellipse at its top edge and a narrower one at its foot, seen a little from above. */
const TOP = { cy: 290, rx: 150, ry: 32 };
const FOOT = { cy: 380, rx: 138, ry: 30 };
const CX = 256;
/** A point on the band: `deg` round it (0 facing us), `t` of the way down from its top edge to its foot. */
const band = (deg, t) => {
  const cy = TOP.cy + (FOOT.cy - TOP.cy) * t;
  const rx = TOP.rx + (FOOT.rx - TOP.rx) * t;
  const ry = TOP.ry + (FOOT.ry - TOP.ry) * t;
  return [CX + rx * Math.sin(rad(deg)), cy + ry * Math.cos(rad(deg))];
};
/** The front of the band between `t0` and `t1`, from `from` to `to` degrees round it. */
const strip = (t0, t1, from = -90, to = 90) => {
  const out = [];
  for (let d = from; d <= to; d += 3) out.push(band(d, t0));
  for (let d = to; d >= from; d -= 3) out.push(band(d, t1));
  return poly(out);
};
/** A line along the band at `t`, as an open path. */
const course = (t, from = -90, to = 90) => {
  const out = [];
  for (let d = from; d <= to; d += 3) out.push(band(d, t));
  return `M${out.map(pt).join(' L')}`;
};

/** The five points standing on the band: where they stand, how far either side of it their feet reach, how tall. */
const POINTS = [
  { at: -72, half: 17, tall: 108, pearl: 17 },
  { at: -38, half: 17, tall: 138, pearl: 19 },
  { at: 0, half: 21, tall: 172, pearl: 22 },
  { at: 38, half: 17, tall: 138, pearl: 19 },
  { at: 72, half: 17, tall: 108, pearl: 17 },
];

/** How brightly the gold faces us `deg` round the band: lit on the left, where the light comes from, falling off to the right. */
const litAt = (deg) => 0.5 - Math.sin(rad(deg + 18)) * 0.5;

/** A gold colour for how lit it is, 0 deep in shade to 1 in full light. */
function gold(l) {
  const stops = [[0, '#3a1c04'], [0.25, '#86480a'], [0.5, '#cf8c1c'], [0.72, '#f4be3a'], [0.88, '#ffe27c'], [1, '#fff8da']];
  const v = Math.max(0, Math.min(1, l));
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [a0, c0] = stops[i - 1];
      const [a1, c1] = stops[i];
      const k = (v - a0) / (a1 - a0);
      const x = [1, 3, 5].map((j) => parseInt(c0.slice(j, j + 2), 16));
      const y = [1, 3, 5].map((j) => parseInt(c1.slice(j, j + 2), 16));
      return `#${x.map((c, j) => Math.round(c + (y[j] - c) * k).toString(16).padStart(2, '0')).join('')}`;
    }
  }
  return stops[stops.length - 1][1];
}

/** The gold across the band's front: lit on the left with a bright streak, turning dark to the right. */
const bandGold = (cv, l = 0) =>
  linear(cv, [[0, gold(0.3 + l)], [0.1, gold(0.6 + l)], [0.24, gold(0.86 + l)], [0.31, gold(1)], [0.39, gold(0.8 + l)], [0.58, gold(0.62 + l)], [0.8, gold(0.38 + l)], [1, gold(0.14 + l)]], CX - TOP.rx, 0, CX + TOP.rx, 0);

/** A pearl: creamy, lit at its upper left, a little rosy in its shade, with a bright point and the gold it sits in. */
function pearl(cv, [x, y], r) {
  cv.add(`<circle cx="${n(x)}" cy="${n(y + r * 0.7)}" r="${n(r * 0.62)}" fill="${gold(0.4)}"/>`);
  cv.add(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${radial(cv, [[0, '#fffdf6'], [0.45, '#f4ead8'], [0.8, '#cbb9a6'], [1, '#8c7a6c']], x - r * 0.35, y - r * 0.4, r * 1.35)}"/>`);
  cv.add(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${radial(cv, [[0.55, '#d8a6a0', 0], [1, '#b08a8a', 0.35]], x - r * 0.2, y - r * 0.25, r * 1.1)}"/>`);
  cv.add(`<ellipse cx="${n(x - r * 0.36)}" cy="${n(y - r * 0.4)}" rx="${n(r * 0.26)}" ry="${n(r * 0.17)}" transform="rotate(-35 ${n(x - r * 0.36)} ${n(y - r * 0.4)})" fill="#ffffff"/>`);
}

/** A gold setting round a stone whose outline is `d`: its shadow, a collar of gold `rx` by `ry`, lit along its upper left. */
function setting(cv, d, [x, y], rx, ry) {
  cv.add(`<path d="${d}" fill="${INK}" fill-opacity="0.55" transform="translate(2 3)" filter="${softly(cv, 2)}"/>`);
  cv.add(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${gold(0.5)}" stroke="${INK}" stroke-width="1.4"/>`);
  cv.add(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="none" stroke="${gold(0.95)}" stroke-width="1.6" stroke-opacity="0.8" transform="translate(-0.8 -1)"/>`);
}

/** A ruby: an oval cabochon, deep red, glowing through where the light comes out of it at the lower right. */
function ruby(cv, [x, y], rx, ry, collar = 5) {
  const d = `M${n(x - rx)} ${n(y)} A${rx} ${ry} 0 1 0 ${n(x + rx)} ${n(y)} A${rx} ${ry} 0 1 0 ${n(x - rx)} ${n(y)} Z`;
  setting(cv, d, [x, y], rx + collar, ry + collar);
  cv.add(`<path d="${d}" fill="${radial(cv, [[0, '#ff5a64'], [0.35, '#d0142c'], [0.75, '#8a0618'], [1, '#4a0210']], x + rx * 0.25, y + ry * 0.3, ry * 1.2)}" stroke="#3a0208" stroke-width="1.2"/>`);
  cv.add(`<ellipse cx="${n(x + rx * 0.2)}" cy="${n(y + ry * 0.35)}" rx="${n(rx * 0.5)}" ry="${n(ry * 0.35)}" fill="#ff8a7a" fill-opacity="0.35" filter="${softly(cv, 3 * Math.min(1, rx / 18))}"/>`);
  cv.add(`<ellipse cx="${n(x - rx * 0.35)}" cy="${n(y - ry * 0.45)}" rx="${n(rx * 0.32)}" ry="${n(ry * 0.18)}" transform="rotate(-30 ${n(x - rx * 0.35)} ${n(y - ry * 0.45)})" fill="#fff4f2" fill-opacity="0.92"/>`);
}

/** An emerald: cut in steps, its corners cut off, a deep clear green with the steps catching the light. */
function emerald(cv, [x, y], hw, hh, cut, collar = 5) {
  const oct = (w, h, c) => poly([[x - w + c, y - h], [x + w - c, y - h], [x + w, y - h + c], [x + w, y + h - c], [x + w - c, y + h], [x - w + c, y + h], [x - w, y + h - c], [x - w, y - h + c]]);
  setting(cv, oct(hw, hh, cut), [x, y], hw + collar, hh + collar);
  cv.add(`<path d="${oct(hw, hh, cut)}" fill="${linear(cv, [[0, '#4ad88a'], [0.45, '#0f8a48'], [1, '#03401e']], x - hw, y - hh, x + hw, y + hh)}" stroke="#02280f" stroke-width="1.2"/>`);
  cv.add(`<path d="${oct(hw * 0.55, hh * 0.62, cut * 0.5)}" fill="${linear(cv, [[0, '#1aa65e'], [1, '#05542a']], x, y - hh, x, y + hh)}" stroke="#7ef0b0" stroke-width="0.9" stroke-opacity="0.55"/>`);
  for (const [a, b] of [[[x - hw + cut, y - hh], [x - hw * 0.55 + cut * 0.5, y - hh * 0.62]], [[x + hw - cut, y + hh], [x + hw * 0.55 - cut * 0.5, y + hh * 0.62]], [[x - hw, y + hh - cut], [x - hw * 0.55, y + hh * 0.62 - cut * 0.5]], [[x + hw, y - hh + cut], [x + hw * 0.55, y - hh * 0.62 + cut * 0.5]]]) {
    cv.add(`<path d="M${pt(a)} L${pt(b)}" stroke="#bfffd8" stroke-width="0.9" stroke-opacity="0.45"/>`);
  }
  const k = Math.min(1, hw / 15);
  cv.add(`<path d="M${n(x - hw + cut + 1 * k)} ${n(y - hh + 2 * k)} L${n(x - hw + 2 * k)} ${n(y - hh + cut + 2 * k)} L${n(x - hw + 2 * k)} ${n(y)}" fill="none" stroke="#eafff2" stroke-width="${n(2.4 * k)}" stroke-opacity="0.85" stroke-linecap="round"/>`);
}

/** The sun of twenty-one gold rays and its disc, raised on a round of white enamel `R` across in a gold bezel. */
function sunStone(cv, [x, y], R) {
  const k = R / 31;
  const disc = (r) => `M${n(x - r)} ${n(y)} A${n(r)} ${n(r)} 0 1 0 ${n(x + r)} ${n(y)} A${n(r)} ${n(r)} 0 1 0 ${n(x - r)} ${n(y)} Z`;
  setting(cv, disc(R + 6 * k), [x, y], R + 6 * k, R + 6 * k);
  cv.add(`<path d="${disc(R)}" fill="${radial(cv, [[0, '#fffefa'], [0.7, '#f4efe4'], [1, '#d8cdbb']], x - 10 * k, y - 12 * k, R * 1.3)}" stroke="${INK}" stroke-width="1.2"/>`);
  // (a small sun has its rays broadened, or they are lost)
  const rays = sunRays(x, y, 10 * k, R - 4 * k, 21, 0.11 + (1 - Math.min(1, k)) * 0.08);
  const sun = `${rays} ${disc(11.5 * k)}`;
  cv.add(`<path d="${sun}" fill="#5a3606" fill-opacity="0.45" transform="translate(${n(1.2 * k)} ${n(1.6 * k)})" filter="${softly(cv, 0.8 * k)}"/>`);
  cv.add(`<path d="${sun}" fill="${linear(cv, [[0, '#fff0a0'], [0.45, '#f2b62e'], [1, '#b8740e']], x - R, y - R, x + R, y + R)}"/>`);
  cv.add(`<path d="${disc(11.5 * k)}" fill="${radial(cv, [[0, '#fff6c0'], [0.6, '#f6c03a'], [1, '#c8840e']], x - 3 * k, y - 4 * k, 13 * k)}"/>`);
  cv.add(`<ellipse cx="${n(x - R * 0.45)}" cy="${n(y - R * 0.5)}" rx="${n(R * 0.3)}" ry="${n(R * 0.14)}" transform="rotate(-35 ${n(x - R * 0.45)} ${n(y - R * 0.5)})" fill="#ffffff" fill-opacity="0.55" filter="${softly(cv, 1.5 * k)}"/>`);
}

/**
 * The crown, painted: a band of gold seen a little from above, rolled at its top and foot and beaded along both;
 * five points standing on it, each a pearl at its tip and a ridge down its middle catching the light; and set
 * into the band, the flag's colours from left to right — a ruby, the gold sun of twenty-one rays on white enamel,
 * an emerald. Its steps are added to `s`; `at` and `scale` place it, and `tall` stands its points lower where it must sit low.
 */
export function paintCrown(s, rnd, { at = [0, 0], scale = 1, shadow = true, tall = 1 } = {}) {
  const placed = (draw) => (cv) => {
    cv.add(`<g transform="translate(${n(at[0])} ${n(at[1])}) translate(${CX} ${CX}) scale(${n(scale)}) translate(${-CX} ${-CX})">`);
    draw(cv);
    cv.add('</g>');
  };

  // its shadow on whatever it stands on
  if (shadow) s.paint(placed((cv) => cv.add(`<ellipse cx="${CX + 8}" cy="${FOOT.cy + FOOT.ry - 4}" rx="${FOOT.rx + 6}" ry="22" fill="#000" fill-opacity="0.5"/>`)), { blur: 10 * scale });

  const opening = `M${CX - TOP.rx} ${TOP.cy} A${TOP.rx} ${TOP.ry} 0 1 0 ${CX + TOP.rx} ${TOP.cy} A${TOP.rx} ${TOP.ry} 0 1 0 ${CX - TOP.rx} ${TOP.cy} Z`;
  const pointPath = (p) => {
    const l = band(p.at - p.half, 0.1);
    const r = band(p.at + p.half, 0.1);
    const foot = band(p.at, 0);
    const tip = [foot[0] + Math.sin(rad(p.at)) * p.tall * 0.12, foot[1] - p.tall];
    // the sides drawn in a little toward the middle near the tip, as a point of a crown is cut
    const pull = (from) => {
      const m = lerp(from, tip, 0.62);
      return [m[0] + (foot[0] - from[0]) * 0.07, m[1]];
    };
    return { d: `M${pt(l)} Q${pt(pull(l))} ${pt(tip)} Q${pt(pull(r))} ${pt(r)} Z`, l, r, foot, tip, mid: band(p.at, 0.1) };
  };
  const points = POINTS.map((p) => ({ ...p, ...pointPath({ ...p, tall: p.tall * tall }) }));

  // the inside of the crown, seen over the front of the band: the back of the band, lit along its rim and in
  // shadow below it
  s.paint(placed((cv) => {
    cv.add(`<path d="${opening}" fill="${linear(cv, [[0, '#a8782a'], [0.22, '#6a4210'], [0.6, '#341c06'], [1, '#1c0e02']], 0, TOP.cy - TOP.ry, 0, TOP.cy + TOP.ry)}"/>`);
    cv.add(`<g clip-path="${within(cv, opening)}">`);
    strokes(cv, rnd, opening, [CX - TOP.rx, TOP.cy - TOP.ry, CX + TOP.rx, TOP.cy + TOP.ry], { count: 220, colours: ['#c8963a', '#2a1404', '#8a5a18'], flow: () => 0, length: 18, width: 2, opacity: [0.06, 0.18] });
    cv.add('</g>');
    // (the back rim, its top edge in the light)
    cv.add(`<path d="M${CX - TOP.rx} ${TOP.cy} A${TOP.rx} ${TOP.ry} 0 0 1 ${CX + TOP.rx} ${TOP.cy}" fill="none" stroke="${gold(0.55)}" stroke-width="7"/>`);
    cv.add(`<path d="M${CX - TOP.rx + 10} ${TOP.cy - 8} A${TOP.rx - 4} ${TOP.ry - 2} 0 0 1 ${CX + 40} ${TOP.cy - TOP.ry + 1}" fill="none" stroke="${gold(0.95)}" stroke-width="2.4" stroke-opacity="0.8" stroke-linecap="round"/>`);
  }));

  // the points: each a flat blade of gold standing on the band, a ridge down its middle — lit to the left of it,
  // shaded to the right — and a line cut in round its edge
  s.paint(placed((cv) => {
    for (const p of points) {
      const l = litAt(p.at);
      cv.add(`<path d="${p.d}" fill="${gold(0.3 + l * 0.35)}"/>`);
      const left = `M${pt(p.l)} Q${pt(lerp(lerp(p.l, p.tip, 0.5), p.mid, 0.16))} ${pt(p.tip)} L${pt(p.mid)} Z`;
      const right = `M${pt(p.mid)} L${pt(p.tip)} Q${pt(lerp(lerp(p.r, p.tip, 0.5), p.mid, 0.16))} ${pt(p.r)} Z`;
      cv.add(`<g clip-path="${within(cv, p.d)}">`);
      cv.add(`<path d="${left}" fill="${linear(cv, [[0, gold(0.55 + l * 0.4)], [1, gold(0.35 + l * 0.4)]], ...p.tip, ...p.mid)}"/>`);
      cv.add(`<path d="${right}" fill="${linear(cv, [[0, gold(0.22 + l * 0.35)], [1, gold(0.08 + l * 0.3)]], ...p.tip, ...p.mid)}"/>`);
      cv.add(`<path d="M${pt(p.mid)} L${pt(p.tip)}" stroke="${gold(1)}" stroke-width="2.2" stroke-opacity="${n(0.5 + l * 0.4)}"/>`);
      // (a line cut in a little inside its edge, dark in the cut and bright on the lip below it)
      const inner = (q) => lerp(q, [(p.l[0] + p.r[0] + p.tip[0]) / 3, (p.l[1] + p.r[1] + p.tip[1]) / 3], 0.3);
      const bevel = `M${pt(inner(p.l))} L${pt(inner(p.tip))} L${pt(inner(p.r))}`;
      cv.add(`<path d="${bevel}" fill="none" stroke="${gold(1)}" stroke-width="1.6" stroke-opacity="0.55" stroke-linejoin="round" transform="translate(0.8 1)"/>`);
      cv.add(`<path d="${bevel}" fill="none" stroke="${INK}" stroke-width="1.4" stroke-opacity="0.55" stroke-linejoin="round"/>`);
      strokes(cv, rnd, p.d, [Math.min(p.l[0], p.tip[0]) - 4, p.tip[1], Math.max(p.r[0], p.tip[0]) + 4, p.mid[1]], { count: 70, colours: [gold(1), gold(0.2), gold(0.6)], flow: () => -90, length: 16, width: 2, opacity: [0.06, 0.18] });
      cv.add('</g>');
      rim(cv, p.d, { colour: INK, width: 2.2, opacity: 0.5, soft: 0.8 });
      cv.add(`<path d="${p.d}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-opacity="0.85" stroke-linejoin="round"/>`);
    }
  }));

  // the band: gold turning away at either side, a bright streak where it faces the light; rolled at its top and
  // its foot, a row of beads along each roll, and the stones set in the field between
  const front = strip(0, 1);
  s.paint(placed((cv) => {
    cv.add(`<path d="${front}" fill="${bandGold(cv)}"/>`);
    cv.add(`<g clip-path="${within(cv, front)}">`);
    // (the field between the rolls a little sunk, so a little darker, and the rolls standing proud of it)
    cv.add(`<path d="${strip(0.19, 0.81)}" fill="#5a2a02" fill-opacity="0.16"/>`);
    for (const [t0, t1] of [[0, 0.19], [0.81, 1]]) {
      cv.add(`<path d="${strip(t0, t0 + (t1 - t0) * 0.45)}" fill="#fff6d0" fill-opacity="0.3" filter="${softly(cv, 1.5)}"/>`);
      cv.add(`<path d="${strip(t0 + (t1 - t0) * 0.75, t1)}" fill="#3a1802" fill-opacity="0.32" filter="${softly(cv, 1.5)}"/>`);
    }
    strokes(cv, rnd, front, [CX - TOP.rx, TOP.cy, CX + TOP.rx, FOOT.cy + FOOT.ry], { count: 420, colours: [gold(1), gold(0.3), gold(0.8)], flow: () => 0, length: 22, width: 2, opacity: [0.04, 0.12] });
    // the beads along the rolls, close as a beaded wire
    for (const t of [0.095, 0.905]) {
      for (let d = -86; d <= 86; d += 4.3) {
        const [x, y] = band(d, t);
        const r = 3.4;
        const l = litAt(d);
        cv.add(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r * Math.max(0.3, Math.cos(rad(d))))}" ry="${n(r)}" fill="${radial(cv, [[0, gold(0.9 + l * 0.2)], [0.6, gold(0.45 + l * 0.35)], [1, gold(0.15 + l * 0.1)]], x - r * 0.35, y - r * 0.45, r * 1.4)}"/>`);
      }
    }
    // the light falling on its upper left and the shade on the right, as on any rounded thing
    cv.add('</g>');
    crescent(cv, front, [-26, 0], { colour: '#1c0c02', opacity: 0.42, soft: 16 });
    rim(cv, front, { colour: INK, width: 2.4, opacity: 0.45, soft: 1 });
    cv.add(`<path d="${course(0)}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-opacity="0.8"/>`);
    cv.add(`<path d="${course(1)}" fill="none" stroke="${INK}" stroke-width="1.8" stroke-opacity="0.8"/>`);
    specks(cv, rnd, front, [CX - TOP.rx, TOP.cy, CX + TOP.rx, FOOT.cy + FOOT.ry], { count: 120, colours: ['#fff8dc', '#4a2a08'], size: [0.5, 1.2], opacity: [0.15, 0.4] });
  }));

  // the stones, each in a gold setting: a ruby at the left, the sun in the middle, an emerald at the right
  s.paint(placed((cv) => {
    ruby(cv, band(-37, 0.5), 18, 25);
    emerald(cv, band(37, 0.5), 15, 23, 6);
    sunStone(cv, band(0, 0.5), 31);
  }));

  // the pearls on the points
  s.paint(placed((cv) => {
    for (const p of points) pearl(cv, [p.tip[0], p.tip[1] - p.pearl * 0.55], p.pearl);
  }));
}

// ─────────────────────────────────────────────────────────────── the crown icon

/** The members' icons: drawn and written as the shop's are, under names of their own. */
export const ROYAL_ICONS = [
  {
    key: 'tac',
    ku: 'Tac',
    en: 'Crown',
    // a crown of gold, painted: a band seen a little from above with its inside showing, five points standing on
    // it each with a pearl at its tip, and the flag's colours set into the band — a ruby, the gold sun on white
    // enamel, an emerald
    still(rnd) {
      const s = new Still(rnd);
      paintCrown(s, rnd, { at: [0, -6], scale: 1.18 });
      return s.done({ finish: { paint: 1.2, grain: 0.01, contrast: 0.1, saturation: 1.04, ink: true } });
    },
  },
];

// ─────────────────────────────────────────────────────────────── the crown ring

/** The crown ring's band, from its edge at the face out. */
const BAND = { inner: 172, outer: 200, mid: 186 };

/** The stones round the ring, from its upper right on round its foot: the crown takes the place at its head. */
const STONES = [[-45, 'ruby'], [0, 'emerald'], [45, 'ruby'], [90, 'sun'], [135, 'ruby'], [180, 'emerald'], [225, 'ruby']];

/** A curl of wire leaving the stem `r` out at `a` degrees, heading the way the ring runs, and winding `hand` way into a spiral. */
function curl(r, a, hand, r0) {
  const out = [];
  const c = P(a, r - hand * r0);
  const start = hand > 0 ? a : a + 180;
  for (let t = 0; t <= 1.0001; t += 1 / 24) {
    const th = rad(start + hand * t * 470);
    const rr = r0 * (1 - 0.72 * t);
    out.push([c[0] + Math.cos(th) * rr, c[1] + Math.sin(th) * rr]);
  }
  return { d: `M${out.map(pt).join(' L')}`, end: out[out.length - 1] };
}

/** The members' frames: drawn and written as the shop's are, under names of their own. */
export const ROYAL_FRAMES = [
  {
    key: 'tac',
    ku: 'Xeleka Tacê',
    en: 'Crown ring',
    // a ring of gold as a jeweller makes one: hammered, a twisted wire round its outer edge and a beaded one round
    // its inner, a scroll of fine wire running round between them; stones set round it — rubies, emeralds and the
    // sun on white enamel at its foot — and the crown sitting on it at its head
    still(rnd) {
      const s = new Still(rnd);
      const field = ring(193, 179);
      // how lit the ring is at `a` degrees round it: the light comes from the upper left
      const lit = (a) => 0.5 + Math.cos(rad(a + 135)) * 0.5;
      s.paint((cv) => {
        const band = ring(BAND.outer, BAND.inner);
        cv.add(`<path d="${band}" fill="${linear(cv, [[0, gold(0.98)], [0.35, gold(0.82)], [0.68, gold(0.6)], [1, gold(0.36)]], 110, 90, 410, 430)}"/>`);
        // the field between the wires, sunk a little and hammered, and a line cut along either edge of it
        cv.add(`<path d="${field}" fill="#5a2a02" fill-opacity="0.12"/>`);
        specks(cv, rnd, band, BOX, { count: 1600, colours: [gold(1), gold(0.2), gold(0.85)], size: [0.8, 2], opacity: [0.08, 0.26] });
        strokes(cv, rnd, band, BOX, { count: 500, colours: [gold(1), gold(0.3), gold(0.7)], flow: tangent, length: 10, width: 1.6, opacity: [0.04, 0.14] });
        for (const [r, lip] of [[193, 1], [179, -1]]) {
          cv.add(`<path d="${round(r)}" fill="none" stroke="${INK}" stroke-width="1.2" stroke-opacity="0.7"/>`);
          cv.add(`<path d="${round(r + lip * 1.3)}" fill="none" stroke="${gold(1)}" stroke-width="0.9" stroke-opacity="0.55"/>`);
        }
        // the scroll: a stem waving round the field, and off every crest and every hollow a curl of wire winding in
        // on itself, a grain of gold at its heart; each wire laid down as a shadow, the gold, and a bright edge
        const waves = 32;
        const stem = [];
        for (let a = 0; a < 360; a += 1.25) stem.push(P(a, BAND.mid + Math.sin(rad(a * waves)) * 3));
        let wire = `M${stem.map(pt).join(' L')} Z`;
        let grains = '';
        for (let i = 0; i < waves; i++) {
          for (const [k, hand] of [[0.25, 1], [0.75, -1]]) {
            const a = (i + k) * (360 / waves);
            const { d, end } = curl(BAND.mid + hand * 3, a, hand, 3.6);
            wire += ` ${d}`;
            grains += `<circle cx="${n(end[0])}" cy="${n(end[1])}" r="1.1"/>`;
          }
        }
        cv.add(`<path d="${wire}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-opacity="0.45" transform="translate(0.7 1)" stroke-linecap="round" stroke-linejoin="round"/>`);
        cv.add(`<path d="${wire}" fill="none" stroke="${gold(0.82)}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`);
        cv.add(`<path d="${wire}" fill="none" stroke="${gold(1)}" stroke-width="0.6" stroke-opacity="0.7" transform="translate(-0.3 -0.4)"/>`);
        cv.add(`<g fill="${gold(0.95)}">${grains}</g>`);
        // the twisted wire round the outer edge: a rope of gold, each twist dark in its groove and lit on its back
        cv.add(`<path d="${round(196.6)}" fill="none" stroke="${gold(0.72)}" stroke-width="6.4"/>`);
        let twists = '';
        for (let a = 0; a < 360; a += 2.4) {
          const l = lit(a);
          twists += `<path d="M${pt(P(a, 193.6))} L${pt(P(a + 1.9, 199.6))}" stroke="${gold(0.15 + l * 0.2)}" stroke-width="1.1"/>`;
          twists += `<path d="M${pt(P(a + 0.7, 194.2))} L${pt(P(a + 2.1, 198.4))}" stroke="${gold(0.75 + l * 0.3)}" stroke-width="1.3" stroke-opacity="0.8" stroke-linecap="round"/>`;
        }
        cv.add(twists);
        // the beaded wire round the inner edge
        let beads = '';
        for (let a = 0; a < 360; a += 1.6) {
          const [x, y] = P(a, 175.4);
          const l = lit(a + 180);
          beads += `<circle cx="${n(x)}" cy="${n(y)}" r="2.2" fill="${gold(0.5 + l * 0.35)}"/><circle cx="${n(x - 0.6)}" cy="${n(y - 0.7)}" r="0.9" fill="${gold(1)}" fill-opacity="${n(0.5 + l * 0.4)}"/>`;
        }
        cv.add(beads);
        // the ring rounded, as a ring of metal is: lit along its outer edge at the upper left and its inner edge at
        // the lower right, deep along the others
        crescent(cv, band, [5, 6], { colour: '#fff8da', opacity: 0.6, soft: 3 });
        crescent(cv, band, [-5, -6], { colour: '#2a1202', opacity: 0.5, soft: 4 });
        // and polished, so the light lies on it broadly at the upper left and it falls into shade at the lower right
        cv.add(`<g clip-path="${within(cv, band)}">`);
        for (const [a, colour, opacity] of [[-135, '#fffbe6', 0.5], [45, '#3a1a02', 0.35]]) {
          const [x, y] = P(a, BAND.mid);
          cv.add(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="80" ry="16" transform="rotate(${a + 90} ${n(x)} ${n(y)})" fill="${colour}" fill-opacity="${opacity}" filter="${softly(cv, 10)}"/>`);
        }
        cv.add('</g>');
        for (const r of [BAND.outer, BAND.inner]) cv.add(`<path d="${round(r)}" fill="none" stroke="${INK}" stroke-width="1.8"/>`);
      });
      // the stones in their settings, standing a little proud of the band
      s.paint((cv) => {
        for (const [a, kind] of STONES) {
          const at = P(a, BAND.mid);
          if (kind === 'ruby') ruby(cv, at, 9.5, 9.5, 3.6);
          else if (kind === 'emerald') {
            cv.add(`<g transform="rotate(${n(a + 90)} ${n(at[0])} ${n(at[1])})">`);
            emerald(cv, at, 8, 9.5, 3.2, 3.6);
            cv.add('</g>');
          } else sunStone(cv, at, 14.5);
        }
      });
      // the crown sitting on the ring at its head, its shade on the gold under it
      s.paint((cv) => cv.add(`<ellipse cx="260" cy="90" rx="48" ry="6" fill="#1c0c02" fill-opacity="0.55"/>`), { blur: 3 });
      paintCrown(s, rnd, { at: [0, -213], scale: 0.31, shadow: false, tall: 0.85 });
      return s.done({ finish: { paint: 0.8, grain: 0.01, contrast: 0.08, saturation: 1.03, ink: { colour: INK, width: 2 } } });
    },
  },
];

// ─────────────────────────────────────────────────────────────── the velvet

/** The brocade's lattice: ogee cells `cw` across and `ch` tall, each row of them shifted half a cell from the last. */
const CELL = { cw: 290, ch: 400 };
/** How wide the flat pattern is drawn: wider than the picture, as the folds take some of it up. */
const SPAN = 1700;

/** One side of an ogee cell, from its point at `a` to its widest at `b`: an S, upright where it leaves and arrives. */
const ogee = (a, b) => `M${pt(a)} C${pt([a[0], a[1] + (b[1] - a[1]) * 0.55])} ${pt([b[0], b[1] - (b[1] - a[1]) * 0.55])} ${pt(b)}`;

/** A boteh, the almond with its tip curled over, at (x, y), `size` tall, standing up or (turned 180) hanging. */
function boteh([x, y], size, turn) {
  const k = size / 60;
  const at = (px, py) => [x + px * k, y + py * k];
  const shape = (s) => `M${pt(at(0, 26 * s))} C${pt(at(-24 * s, 26 * s))} ${pt(at(-26 * s, -6 * s))} ${pt(at(-11 * s, -18 * s))} C${pt(at(-4 * s, -24 * s))} ${pt(at(4 * s, -30 * s))} ${pt(at(2 * s, -40 * s))} C${pt(at(14 * s, -32 * s))} ${pt(at(20 * s, -12 * s))} ${pt(at(16 * s, 6 * s))} C${pt(at(13 * s, 18 * s))} ${pt(at(9 * s, 26 * s))} ${pt(at(0, 26 * s))} Z`;
  const curl = `M${pt(at(2, -40))} C${pt(at(-6, -50))} ${pt(at(-16, -44))} ${pt(at(-12, -36))}`;
  let dots = '';
  for (const [px, py] of [[0, 14], [-6, 4], [2, -6], [6, 4]]) dots += `<circle cx="${n(at(px, py)[0])}" cy="${n(at(px, py)[1])}" r="${n(2.2 * k)}"/>`;
  return `<g transform="rotate(${turn} ${n(x)} ${n(y)})"><path d="${shape(1)}" fill="none" stroke-width="${n(3.2 * k)}"/><path d="${curl}" fill="none" stroke-width="${n(2.6 * k)}" stroke-linecap="round"/><path d="${shape(0.55)}" fill="none" stroke-width="${n(1.8 * k)}"/><g stroke="none">${dots}</g></g>`;
}

/** A palmette at (x, y): five lobes fanned upward from a cup, the middle one tallest. */
function palmette([x, y], size) {
  const k = size / 30;
  let lobes = '';
  for (const [a, len] of [[-64, 0.62], [-32, 0.82], [0, 1], [32, 0.82], [64, 0.62]]) {
    const tip = [x + Math.sin(rad(a)) * 24 * len * k, y - 4 * k - Math.cos(rad(a)) * 24 * len * k];
    const side = [Math.cos(rad(a)) * 4.6 * k, Math.sin(rad(a)) * 4.6 * k];
    const base = [x, y - 3 * k];
    lobes += `M${pt(base)} Q${pt([(base[0] + tip[0]) / 2 - side[0], (base[1] + tip[1]) / 2 - side[1]])} ${pt(tip)} Q${pt([(base[0] + tip[0]) / 2 + side[0], (base[1] + tip[1]) / 2 + side[1]])} ${pt(base)} Z `;
  }
  const cup = `M${n(x - 9 * k)} ${n(y - 4 * k)} Q${n(x)} ${n(y + 9 * k)} ${n(x + 9 * k)} ${n(y - 4 * k)} Q${n(x)} ${n(y + 2 * k)} ${n(x - 9 * k)} ${n(y - 4 * k)} Z`;
  return `<path d="${lobes}" stroke="none"/><path d="${cup}" stroke="none"/>`;
}

/**
 * The brocade, flat: an ogee lattice of doubled gold cord; in every cell the sun of twenty-one rays in a ring, a
 * boteh standing above it and another hanging below; a palmette where the cells meet. Gold only, on nothing — the
 * velvet painter lights it as metal and lays it over the folds.
 */
function brocade() {
  const cv = new Canvas(SPAN, 720);
  const { cw, ch } = CELL;
  const cells = [];
  for (let r = -2; r <= Math.ceil(720 / (ch / 2)) + 2; r++) {
    for (let c = -1; c <= Math.ceil(SPAN / cw) + 1; c++) cells.push([c * cw + (r % 2 ? cw / 2 : 0) + 40, r * (ch / 2) + 60]);
  }
  let lattice = '';
  for (const [x, y] of cells) lattice += `${ogee([x, y - ch / 2], [x - cw / 2, y])} ${ogee([x, y - ch / 2], [x + cw / 2, y])} `;
  cv.add(`<path d="${lattice}" fill="none" stroke="#b8893a" stroke-width="5.4"/>`);
  cv.add(`<path d="${lattice}" fill="none" stroke="#4a2e08" stroke-width="1.4"/>`);
  let suns = '';
  let rings = '';
  let botehs = '';
  let palmettes = '';
  for (const [x, y] of cells) {
    suns += `${sunRays(x, y, 15, 34, 21, 0.1)} M${n(x - 10.5)} ${n(y)} A10.5 10.5 0 1 0 ${n(x + 10.5)} ${n(y)} A10.5 10.5 0 1 0 ${n(x - 10.5)} ${n(y)} Z `;
    rings += `M${n(x - 40)} ${n(y)} A40 40 0 1 0 ${n(x + 40)} ${n(y)} A40 40 0 1 0 ${n(x - 40)} ${n(y)} Z `;
    botehs += boteh([x, y - 112], 62, 0) + boteh([x, y + 112], 62, 180);
    palmettes += palmette([x + cw / 2, y + 6], 32);
  }
  cv.add(`<path d="${suns}" fill="#e2b04c"/>`);
  cv.add(`<path d="${rings}" fill="none" stroke="#d6a442" stroke-width="3.2"/>`);
  cv.add(`<g stroke="#dcaa46" fill="#dcaa46">${botehs}</g>`);
  cv.add(`<g fill="#e6b652">${palmettes}</g>`);
  return cv.svg();
}

/** The swag across the top of the picture: where its ends are, how far it sags, and how its cloth lies. */
const SWAG = { x0: 520, y0: -60, x1: 1360, y1: 110, sag: 240, top: -160, folds: 3.6, depth: 24, belly: 40 };

/** The swag's hem as a line: points along it `step` apart, each with the way down from it, beginning where it shows. */
function hemLine(step) {
  const raw = [];
  for (let x = SWAG.x0 + 4; x <= 1300; x += 1) raw.push([x, hemAt(SWAG, x)]);
  const out = [];
  let since = step;
  for (let i = 1; i < raw.length; i++) {
    since += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    if (since < step || raw[i][1] < -30) continue;
    since = 0;
    const t = unit2([raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]]);
    out.push({ at: raw[i], along: t, down: [-t[1], t[0]] });
  }
  return out;
}
const unit2 = ([x, y]) => {
  const l = Math.hypot(x, y);
  return [x / l, y / l];
};
const off = (p, by) => [p.at[0] + p.down[0] * by, p.at[1] + p.down[1] * by];

/** The fringe's cords: hanging from under the braid, `step` apart, each `long` give or take. */
function cords(rnd, step, long, start) {
  return hemLine(step).slice(start).map((p) => ({ top: off(p, 12), long: long + between(rnd, -5, 5), sway: between(rnd, -1.5, 1.5) }));
}

/** A bullion cord hanging from `top`: a tube of gold, twisted, dark down its far side, bright down its near side. */
function cordMarks({ top, long, sway }) {
  const [x, y] = top;
  const foot = [x + sway, y + long];
  const tube = `M${pt(top)} L${pt(foot)}`;
  let twist = '';
  for (let d = 3; d < long - 2; d += 3.4) {
    const t = d / long;
    const cx = x + sway * t;
    twist += `M${n(cx - 2.3)} ${n(y + d - 1.3)} L${n(cx + 2.3)} ${n(y + d + 1.3)} `;
  }
  return { tube, twist, foot };
}

/** The gold braid along the swag's hem and the bullion fringe under it, or, with `shadow`, only their shape in black. */
function trimming(rnd, shadow) {
  const hem = hemLine(2);
  const line = (by) => `M${hem.map((p) => pt(off(p, by))).join(' L')}`;
  const back = cords(rnd, 6.2, 60, 1);
  const front = cords(rnd, 6.2, 66, 0).map((c, i) => ({ ...c, top: [c.top[0] + 3.1, c.top[1] + 0.6 + (i % 2) * 0.4] }));
  if (shadow) {
    let all = '';
    for (const c of [...back, ...front]) all += `M${pt(c.top)} L${pt([c.top[0] + c.sway, c.top[1] + c.long])} `;
    return `<path d="${line(3)}" fill="none" stroke="#000" stroke-width="20"/><path d="${all}" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round"/>`;
  }
  let out = '';
  // the cords at the back, in the braid's shadow, then those in front
  for (const [set, base, lit, dark, width] of [[back, '#7a4e14', '#b8862e', '#3a2206', 4.4], [front, '#b88426', '#f8dc8a', '#4a2c08', 4.8]]) {
    let tubes = '';
    let shine = '';
    let twists = '';
    let ends = '';
    for (const c of set) {
      const { tube, twist, foot } = cordMarks(c);
      tubes += `${tube} `;
      shine += `M${pt([c.top[0] - 1, c.top[1] + 2])} L${pt([foot[0] - 1, foot[1] - 2])} `;
      twists += twist;
      ends += `<circle cx="${n(foot[0])}" cy="${n(foot[1])}" r="${n(width * 0.62)}"/>`;
    }
    out += `<path d="${tubes}" fill="none" stroke="${dark}" stroke-width="${n(width + 1.6)}" stroke-linecap="round"/>`;
    out += `<path d="${tubes}" fill="none" stroke="${base}" stroke-width="${width}" stroke-linecap="round"/>`;
    out += `<path d="${shine}" fill="none" stroke="${lit}" stroke-width="1.4" stroke-opacity="0.85" stroke-linecap="round"/>`;
    out += `<path d="${twists}" fill="none" stroke="${dark}" stroke-width="1" stroke-opacity="0.75"/>`;
    out += `<g fill="${base}" stroke="${dark}" stroke-width="1">${ends}</g>`;
  }
  // the heading the cords hang from: a row of small gold knots
  let knots = '';
  for (const p of hemLine(7)) knots += `<circle cx="${n(off(p, 12)[0])}" cy="${n(off(p, 12)[1])}" r="3.4"/>`;
  out += `<g fill="#d8a640" stroke="#4a2c08" stroke-width="1">${knots}</g>`;
  // the braid: a band of gold woven in lozenges, a dark edge and a bright lip along either side of it
  out += `<path d="${line(2)}" fill="none" stroke="#3a2206" stroke-width="21"/>`;
  out += `<path d="${line(2)}" fill="none" stroke="#c48e2c" stroke-width="18"/>`;
  for (const by of [-5.5, 9.5]) out += `<path d="${line(by)}" fill="none" stroke="#f4d27c" stroke-width="1.6" stroke-opacity="0.9"/>`;
  let lozenges = '';
  let seeds = '';
  for (const p of hemLine(11)) {
    const c = off(p, 2);
    const [ax, ay] = p.along;
    const [dx, dy] = p.down;
    lozenges += `M${pt([c[0] - ax * 5.6, c[1] - ay * 5.6])} L${pt([c[0] + dx * 5, c[1] + dy * 5])} L${pt([c[0] + ax * 5.6, c[1] + ay * 5.6])} L${pt([c[0] - dx * 5, c[1] - dy * 5])} Z `;
    seeds += `<circle cx="${n(c[0] + ax * 5.5)}" cy="${n(c[1] + ay * 5.5)}" r="1.4"/>`;
  }
  out += `<path d="${lozenges}" fill="#f0c862" stroke="#5a3608" stroke-width="1"/>`;
  out += `<g fill="#5a3608">${seeds}</g>`;
  // a twisted cord along its top edge
  let twist = '';
  for (const p of hemLine(3.2)) {
    const a = off(p, -9.5);
    twist += `M${pt([a[0] - p.along[0] * 1.6 - p.down[0] * 2.4, a[1] - p.along[1] * 1.6 - p.down[1] * 2.4])} L${pt([a[0] + p.along[0] * 1.6 + p.down[0] * 2.4, a[1] + p.along[1] * 1.6 + p.down[1] * 2.4])} `;
  }
  out += `<path d="${line(-9.5)}" fill="none" stroke="#b07a22" stroke-width="5.4"/>`;
  out += `<path d="${twist}" fill="none" stroke="#f2cf78" stroke-width="1.5" stroke-linecap="round"/>`;
  return out;
}

/** The members' backgrounds: drawn and written as the shop's are, under names of their own. */
export const ROYAL_BACKGROUNDS = [
  {
    key: 'qedife',
    ku: 'Qedîfeya Şahane',
    en: 'Royal velvet',
    // royal velvet hanging in soft folds, deep violet, brocaded in gold — an ogee lattice, the sun in every cell,
    // boteh and palmette — a swag of it across the top right with a gold braid and a heavy bullion fringe, and a
    // shaft of warm light falling across it from a high window; the gold kept faint and the room dim at the left,
    // where a name and a face are laid over it
    scene(rnd) {
      const s = new Scene(rnd);
      const light = { angle: 0.62, at: [700, 360], width: 340, colour: '#ffe2b4' };
      const d = [Math.cos(light.angle), Math.sin(light.angle)];
      const nrm = [-d[1], d[0]];
      const edge = (t, side) => [light.at[0] + d[0] * t + nrm[0] * side * (light.width / 2), light.at[1] + d[1] * t + nrm[1] * side * (light.width / 2)];
      const shaftPath = `M${pt(edge(-1800, -1))} L${pt(edge(1800, -1))} L${pt(edge(1800, 1))} L${pt(edge(-1800, 1))} Z`;
      // (the fringe is cut once, so its shadow falls from the same cords)
      const cut = s.seed();
      s.painted('velvet', {}, {
        brocade: brocade(),
        span: SPAN,
        folds: [
          { wave: 290, depth: 30, lean: 0.06, phase: 0.4 },
          { wave: 170, depth: 15, lean: -0.05, phase: 2.1 },
          { wave: 104, depth: 6, lean: 0.1, phase: 4 },
        ],
        swag: SWAG,
        quiet: { x: 300, y: 500, rx: 520, ry: 300, keep: 0.2 },
        colours: { body: '#3a1468', sheen: '#7660ac', glint: '#fff0c4' },
        light: [-0.55, -0.5, 0.67],
      });
      s.layer({ blur: 6 }, (cv) => cv.add(`<g transform="translate(9 12)" opacity="0.55">${trimming(random(cut), true)}</g>`));
      s.layer({ blur: 0.4 }, (cv) => cv.add(trimming(random(cut), false)));
      // the room's shade everywhere the light does not fall
      s.layer({ blur: 44 }, (cv) => cv.add(`<path d="M-200,-200 H1480 V920 H-200 Z ${shaftPath}" fill="#0a0312" fill-opacity="0.5" fill-rule="evenodd"/>`));
      // the light itself, strongest where it comes in high on the left, brightening the cloth in its own colours
      const shaft = (cv, strength) => {
        const g = cv.id('shaft');
        cv.def(`<linearGradient id="${g}" gradientUnits="userSpaceOnUse" x1="${n(light.at[0] - d[0] * 900)}" y1="${n(light.at[1] - d[1] * 900)}" x2="${n(light.at[0] + d[0] * 900)}" y2="${n(light.at[1] + d[1] * 900)}"><stop offset="0" stop-color="${light.colour}" stop-opacity="${n(0.6 * strength)}"/><stop offset="0.55" stop-color="${light.colour}" stop-opacity="${n(0.34 * strength)}"/><stop offset="1" stop-color="${light.colour}" stop-opacity="${n(0.14 * strength)}"/></linearGradient>`);
        cv.add(`<path d="${shaftPath}" fill="url(#${g})"/>`);
      };
      s.layer({ blur: 30, blend: 'light' }, (cv) => {
        shaft(cv, 1);
        // (and what spills from it up under the swag, enough to show its folds)
        glow(cv, { x: 960, y: 110, r: 420, colour: light.colour, opacity: 0.32 });
      });
      s.layer({ blur: 30, blend: 'screen' }, (cv) => {
        shaft(cv, 0.22);
        glow(cv, { x: light.at[0] - d[0] * 760, y: light.at[1] - d[1] * 760, r: 560, colour: light.colour, opacity: 0.4 });
      });
      return s.done({
        bloom: { threshold: 0.72, strength: 0.4, radius: 22, tint: '#ffd890' },
        diffuse: { radius: 16, strength: 0.16, soften: 0.06 },
        grade: { lift: [0.012, 0.004, 0.02], gain: [1.02, 0.99, 1], saturation: 1.05, contrast: 0.12, shadows: ['#12041e', 0.35], highlights: ['#fff0d8', 0.12] },
        vignette: { strength: 0.45, colour: '#06010c' },
        grain: 0.01,
      });
    },
  },
];
