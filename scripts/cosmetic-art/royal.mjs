/**
 * The royal set, worn only by Hevalo+ members and never sold: a gold crown set with the flag's colours, a gold
 * ring with a great emerald at its head, and royal velvet where two winged stags leap toward a star in gold leaf
 * (the stag is traced in stag.mjs). They are drawn as the shop's pieces are, but kept in lists of their own,
 * so the shop's lists and their files' numbers stay as they are.
 */
import { crescent, rim, softly, specks, strokes, within } from './brush.mjs';
import { linear, radial } from './icons.mjs';
import { hooks, n, pt, steppedDiamond, sunRays } from './kit.mjs';
import { BOX, P, ring, round, tangent } from './ring.mjs';
import { Scene } from './backgrounds.mjs';
import { bounds, stag, star } from './stag.mjs';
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

/**
 * The great emerald, stood upright: a step cut whose steps fall away from its table on every side, each face lit as
 * it turns toward the light at the upper left, the green glowing up through it at the lower right; held in an
 * eight-sided bezel of gold by four claws at its cut corners.
 */
function greatEmerald(cv, [x, y], hw, hh, cut) {
  const corners = (w, h, c) => [[x - w + c, y - h], [x + w - c, y - h], [x + w, y - h + c], [x + w, y + h - c], [x + w - c, y + h], [x - w + c, y + h], [x - w, y + h - c], [x - w, y - h + c]];
  const oct = (w, h, c) => poly(corners(w, h, c));
  const bezel = oct(hw + 5.5, hh + 5.5, cut + 2.2);
  cv.add(`<path d="${bezel}" fill="${INK}" fill-opacity="0.6" transform="translate(2.5 3.5)" filter="${softly(cv, 2.6)}"/>`);
  cv.add(`<path d="${bezel}" fill="${linear(cv, [[0, gold(1)], [0.35, gold(0.8)], [0.7, gold(0.5)], [1, gold(0.28)]], x - hw, y - hh, x + hw, y + hh)}" stroke="${INK}" stroke-width="1.5"/>`);
  cv.add(`<path d="${oct(hw + 4.2, hh + 4.2, cut + 1.7)}" fill="none" stroke="${gold(1)}" stroke-width="1" stroke-opacity="0.7" transform="translate(-0.5 -0.6)"/>`);
  cv.add(`<path d="${oct(hw + 1.4, hh + 1.4, cut + 0.5)}" fill="${INK}" fill-opacity="0.75"/>`);
  // the steps: three rings of faces from the girdle in to the table, each face as bright as it turns to the light
  const green = (l) => {
    const stops = [[-1.2, '#011c0c'], [-0.4, '#04461f'], [0.2, '#0a8040'], [0.7, '#2fc474'], [1, '#b2f9d2']];
    for (let i = 1; i < stops.length; i++) {
      if (l <= stops[i][0]) {
        const [a0, c0] = stops[i - 1];
        const [a1, c1] = stops[i];
        const k = (l - a0) / (a1 - a0);
        const p = [1, 3, 5].map((j) => parseInt(c0.slice(j, j + 2), 16));
        const q = [1, 3, 5].map((j) => parseInt(c1.slice(j, j + 2), 16));
        return `#${p.map((c, j) => Math.round(c + (q[j] - c) * k).toString(16).padStart(2, '0')).join('')}`;
      }
    }
    return stops[stops.length - 1][1];
  };
  const facing = [-90, -45, 0, 45, 90, 135, 180, -135];
  const steps = [1, 0.8, 0.62, 0.46];
  let faces = '';
  let edges = '';
  for (let s = 0; s < steps.length - 1; s++) {
    const o = corners(hw * steps[s], hh * steps[s], cut * steps[s]);
    const i = corners(hw * steps[s + 1], hh * steps[s + 1], cut * steps[s + 1]);
    for (let f = 0; f < 8; f++) {
      const g = (f + 1) % 8;
      // faces nearer the table catch less of the light and more of the stone's own green
      const l = Math.cos(rad(facing[(f + 1) % 8] + 135)) * (1 - s * 0.18) + (s === 1 ? -0.2 : 0);
      faces += `<path d="${poly([o[f], o[g], i[g], i[f]])}" fill="${green(l)}"/>`;
      edges += `M${pt(o[g])} L${pt(i[g])} `;
    }
  }
  cv.add(faces);
  const table = oct(hw * 0.46, hh * 0.46, cut * 0.46);
  cv.add(`<path d="${table}" fill="${linear(cv, [[0, '#2fbf72'], [0.5, '#0f8a48'], [1, '#07572d']], x - hw * 0.4, y - hh * 0.46, x + hw * 0.4, y + hh * 0.46)}"/>`);
  // the light that comes back up through the stone, at its lower right
  cv.add(`<ellipse cx="${n(x + hw * 0.25)}" cy="${n(y + hh * 0.35)}" rx="${n(hw * 0.5)}" ry="${n(hh * 0.4)}" fill="#6ff2ac" fill-opacity="0.35" filter="${softly(cv, 3)}"/>`);
  for (const k of steps) edges += `${oct(hw * k, hh * k, cut * k)} `;
  cv.add(`<path d="${edges}" fill="none" stroke="#c9ffe2" stroke-width="0.8" stroke-opacity="0.4" stroke-linejoin="round"/>`);
  cv.add(`<path d="${oct(hw, hh, cut)}" fill="none" stroke="#01200e" stroke-width="1.2"/>`);
  // the table's shine: a sheet of light across its upper left and a bright point
  cv.add(`<path d="${poly([[x - hw * 0.4, y - hh * 0.3], [x - hw * 0.05, y - hh * 0.46], [x + hw * 0.12, y - hh * 0.46], [x - hw * 0.4, y - hh * 0.05]])}" fill="#eafff3" fill-opacity="0.55"/>`);
  cv.add(`<path d="M${n(x - hw + cut + 1)} ${n(y - hh + 2.2)} L${n(x - hw + 2.2)} ${n(y - hh + cut + 1.6)} L${n(x - hw + 2.2)} ${n(y - hh * 0.2)}" fill="none" stroke="#f2fff8" stroke-width="2.4" stroke-opacity="0.85" stroke-linecap="round" stroke-linejoin="round"/>`);
  // the claws, one over each cut corner, lit along their upper left
  const o = corners(hw, hh, cut);
  for (const [a, b, turn] of [[0, 7, -45], [1, 2, 45], [3, 4, 135], [5, 6, -135]]) {
    const [cx, cy] = lerp(o[a], o[b], 0.5);
    const out = [cx + Math.cos(rad(turn - 90)) * 1.6, cy + Math.sin(rad(turn - 90)) * 1.6];
    cv.add(`<ellipse cx="${n(out[0])}" cy="${n(out[1])}" rx="3.6" ry="4.6" transform="rotate(${turn} ${n(out[0])} ${n(out[1])})" fill="${radial(cv, [[0, gold(1)], [0.55, gold(0.7)], [1, gold(0.3)]], out[0] - 1.5, out[1] - 1.8, 6)}" stroke="${INK}" stroke-width="1.1"/>`);
    cv.add(`<circle cx="${n(out[0] - 1.1)}" cy="${n(out[1] - 1.4)}" r="1.1" fill="#fffbe8" fill-opacity="0.9"/>`);
  }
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
/** Where the great emerald's middle stands, out from the ring's: its bezel's inner edge just clear of the face. */
const HEAD = 206;

/** The stones round the ring, from its upper right on round its foot: the great emerald takes the place at its head. */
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
    ku: 'Xeleka Zimrûtê',
    en: 'Emerald ring',
    // a ring of gold as a jeweller makes one: hammered, a twisted wire round its outer edge and a beaded one round
    // its inner, a scroll of fine wire running round between them; stones set round it — rubies, emeralds and the
    // sun on white enamel at its foot — and a great emerald standing at its head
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
      // the great emerald at the ring's head, standing out past its outer edge so the face stays clear
      s.paint((cv) => greatEmerald(cv, P(-90, HEAD), 21, 28, 7.5));
      return s.done({ finish: { paint: 0.8, grain: 0.01, contrast: 0.08, saturation: 1.03, ink: { colour: INK, width: 2 } } });
    },
  },
];

// ─────────────────────────────────────────────────────────────── the royal field

/** Royal velvet, lit where the emblem stands and deepest at the edges, in the violet of Hevalo+'s night plate, and its brocade's thread. */
const VELVET = { heart: '#2c1670', mid: '#170a45', edge: '#070320', thread: '#6b4fd8' };

/**
 * Where the emblem stands: in the middle, inside the band a profile's banner shows at every width (a phone shows the
 * middle 420 rows of the picture, a wide screen only the middle 238), and clear of the menu in the banner's upper
 * corner and of the face rising into its lower one, even a framed face on the phone, which rises highest.
 */
const EMBLEM = { cx: 640, top: 262, bottom: 442 };

/**
 * The emblem in the stag's own units about the middle: two of the traced stags leaping toward each other, wings
 * raised, a star between their heads and a smaller one over each back.
 */
function emblem() {
  const gap = 22;
  const twins = [stag([-gap - 401, 0], 1, 1), stag([gap + 401, 0], 1, -1)];
  // in the stag's units his feet stand on y 0 and his antlers reach y -567
  const stars = [star([0, -560], 70), star([-66, -626], 22), star([66, -626], 22)];
  const all = [...twins.flatMap((t) => t.solid), ...stars];
  const [x0, y0, x1, y1] = bounds(all);
  const k = (EMBLEM.bottom - EMBLEM.top) / (y1 - y0);
  const place = (o) => o.map(([x, y]) => [EMBLEM.cx + (x - (x0 + x1) / 2) * k, EMBLEM.top + (y - y0) * k]);
  return {
    figures: twins.flatMap((t) => [...t.solid, ...t.holes]).map(place),
    stars: stars.map(place),
    k,
  };
}

const path = (outlines) => outlines.map((o) => `M${o.map(pt).join(' L')} Z`).join(' ');

/**
 * The brocade woven into the velvet, a shade lighter than the cloth: hooked, stepped diamonds as a Kurdish kilim has
 * them, each round an eight-point star, set a half drop apart and fading out round the emblem so nothing crowds it.
 */
function brocade(cv) {
  const [w, h] = [128, 112];
  let motifs = '';
  let hooked = '';
  for (let c = -1; c <= 1280 / w + 1; c++) {
    for (let r = -1; r <= 720 / h + 1; r++) {
      const x = c * w;
      const y = r * h + (c % 2 ? h / 2 : 0);
      motifs += `${steppedDiamond(x, y, 64, 56, 4)} ${steppedDiamond(x, y, 40, 34, 3)} `;
      hooked += hooks(x, y, 64, 56, 1, 8, VELVET.thread, 2);
      const s = 8;
      const i = s * 0.34;
      motifs += `M${pt([x, y - s])} L${pt([x + i, y - i])} L${pt([x + s, y])} L${pt([x + i, y + i])} L${pt([x, y + s])} L${pt([x - i, y + i])} L${pt([x - s, y])} L${pt([x - i, y - i])} Z `;
    }
  }
  const fade = cv.id('fade');
  cv.def(`<radialGradient id="${fade}g" gradientUnits="userSpaceOnUse" cx="640" cy="348" r="620" gradientTransform="translate(640 348) scale(1 0.6) translate(-640 -348)"><stop offset="0.3" stop-color="#000"/><stop offset="0.7" stop-color="#fff"/></radialGradient><mask id="${fade}"><rect width="1280" height="720" fill="url(#${fade}g)"/></mask>`);
  cv.add(`<g mask="url(#${fade})"><path d="${motifs}" fill="none" stroke="${VELVET.thread}" stroke-width="2" fill-rule="evenodd"/>${hooked}</g>`);
}

/**
 * The royal field: royal velvet with a kilim brocade woven faintly into it, and the emblem struck in gold leaf on it:
 * lit along its upper edges, dark along its lower ones, and standing a little proud of the cloth.
 */
export function royalField(rnd) {
  const { figures, stars, k } = emblem();
  const shapes = `${path(figures)} ${path(stars)}`;
  const [, y0, , y1] = bounds([...figures, ...stars]);
  const s = new Scene(rnd);
  s.layer({}, (cv) => {
    cv.add(`<rect width="1280" height="720" fill="${radial(cv, [[0, VELVET.heart], [0.42, VELVET.mid], [1, VELVET.edge]], 640, 348, 760)}"/>`);
    // the nap catching the light in a broad soft band across the middle, as velvet does
    cv.add(`<ellipse cx="640" cy="330" rx="520" ry="150" fill="#6a4fd0" fill-opacity="0.14" filter="${softly(cv, 60)}"/>`);
  });
  s.layer({ opacity: 0.28 }, brocade);
  // the gold's shadow on the cloth, and its warmth on the velvet round the middle star
  s.layer({ blur: 4, opacity: 0.6 }, (cv) => cv.add(`<path d="${shapes}" fill="#05011a" fill-rule="evenodd" transform="translate(0 ${n(5 * k * 3)})"/>`));
  s.layer({ blur: 26, blend: 'screen', opacity: 0.55 }, (cv) => cv.add(`<path d="${path([stars[0]])}" fill="#f6c24a"/>`));
  s.layer({}, (cv) => {
    // lit from the upper left, with the bright streak a sheet of leaf catches
    const leaf = linear(cv, [[0, gold(0.9)], [0.3, gold(0.97)], [0.42, gold(0.8)], [0.7, gold(0.62)], [1, gold(0.46)]], 480, y0, 800, y1);
    cv.add(`<path d="${shapes}" fill="${leaf}" fill-rule="evenodd"/>`);
    // the edge struck into the leaf: a dark line under it and a bright one on its upper side
    const clip = within(cv, shapes);
    cv.add(`<g clip-path="${clip}"><path d="${shapes}" fill="none" stroke="${gold(1)}" stroke-width="1.6" stroke-opacity="0.75" transform="translate(-0.6 -0.9)"/>`);
    cv.add(`<path d="${shapes}" fill="none" stroke="${gold(0.22)}" stroke-width="1.6" stroke-opacity="0.6" transform="translate(0.6 0.9)"/></g>`);
    cv.add(`<path d="${shapes}" fill="none" stroke="${gold(0.3)}" stroke-width="0.7" stroke-opacity="0.8" fill-rule="evenodd"/>`);
  });
  return s.done({ bloom: { threshold: 0.8, strength: 0.3, radius: 18, tint: '#ffe2a0' }, vignette: { strength: 0.4, colour: '#05011a' }, grain: 0.008 });
}

/** The members' backgrounds: drawn and written as the shop's are, under names of their own. */
export const ROYAL_BACKGROUNDS = [
  {
    key: 'qedife',
    ku: 'Qedîfeya Şahane',
    en: 'Royal velvet',
    // two winged stags traced from the owner's reference, struck in gold leaf on royal velvet, leaping toward the star
    // between them
    scene: (rnd) => royalField(rnd),
  },
];
