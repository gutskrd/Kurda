/**
 * The Hevalo+ rosette (plus-seal.ts) struck as a gold medallion and painted in the gifts' gouache (gift-paint.ts): its
 * twelve lobes, a rim, a struck ring and the crown pressed in dark, seen face on or turned a little so its milled edge
 * shows. The Hevalo+ gift pictures (plus-gift.ts) and the gold unwrap (plus-unwrap.ts) both strike it here, so the
 * member's seal is the same piece of gold wherever it is given.
 */
import { n, type Drawing, type Pt } from './svg.js';
import { brush, ellipse, outline, paint, polygon, roundish, scaleAbout, side, streaks, tremble, within, type Rnd } from './gift-paint.js';

/** The gold of the medallion: its face, one step of light and one of shade, the rim and edge, and the crown's dark. */
export const PLUS_GOLD = {
  face: '#f4bb33',
  light: '#ffe189',
  shade: '#d8931a',
  rim: '#e6a526',
  edge: '#a8690c',
  ridge: '#c9861a',
  deep: '#7a4a08',
  crown: '#5f3a07',
  glint: '#fff6d4',
} as const;

export interface MedalPlace {
  cx: number;
  cy: number;
  /** the rosette's mean radius */
  r: number;
  /** how much narrower it looks than it is tall, turned: 1 face on */
  squash?: number;
  /** how far its milled edge shows to the right, as a share of `r`; 0 face on */
  depth?: number;
}

const LOBES = 12;
/** How deep the lobes are, as a share of the radius: the seal's own scallop. */
const WAVE = 0.032;

/**
 * The rosette's outline at `grow` times its radius: a round lobe each twelfth of the way, meeting the next in a crisp
 * notch as a struck scallop does, the first lobe at the top.
 */
export function rosettePoints({ cx, cy, r, squash = 1 }: MedalPlace, grow = 1, count = 144): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2;
    const rr = r * grow * (1 - WAVE + 2 * WAVE * Math.pow(Math.abs(Math.cos((LOBES / 2) * (a + Math.PI / 2))), 0.7));
    out.push([cx + Math.cos(a) * rr * squash, cy + Math.sin(a) * rr]);
  }
  return out;
}

/** Where the tip of lobe `i` lies (0 at the top, clockwise), at `grow` times the radius. */
export function lobeTip({ cx, cy, r, squash = 1 }: MedalPlace, i: number, grow = 1): Pt {
  const a = (i / LOBES) * Math.PI * 2 - Math.PI / 2;
  const rr = r * grow * (1 + WAVE);
  return [cx + Math.cos(a) * rr * squash, cy + Math.sin(a) * rr];
}

/** A point of the face in the seal's own units (−1 to 1 across its radius), turned as the medallion is. */
const onFace = ({ cx, cy, r, squash = 1 }: MedalPlace, u: number, v: number): Pt => [cx + u * r * squash, cy + v * r];

/**
 * The crown, in the seal's units: three points over a band, a ball on each point.
 */
const CROWN_BODY: readonly Pt[] = [[-0.38, 0.24], [-0.45, -0.17], [-0.21, 0.03], [0, -0.29], [0.21, 0.03], [0.45, -0.17], [0.38, 0.24]];
const CROWN_BAND: readonly Pt[] = [[-0.4, 0.31], [0.4, 0.31], [0.4, 0.42], [-0.4, 0.42]];
/** Each ball sits on its point, overlapping it, so the three read as the crown's tips and never apart from it. */
const CROWN_BALLS: ReadonlyArray<readonly [number, number, number]> = [[-0.45, -0.21, 0.085], [0, -0.34, 0.09], [0.45, -0.21, 0.085]];

/**
 * The medallion: the milled edge first where it is turned, then the face in its gold with one shade and one light, the
 * rim, the struck ring, the crown pressed in, and a brushed highlight. `fine` keeps the small things (the ring, the
 * crown's lit wall, the streaks) for a picture with room for them.
 */
export function paintMedal(dr: Drawing, rnd: Rnd, place: MedalPlace, { fine = true } = {}): Pt[] {
  const { r, depth = 0 } = place;
  const face = tremble(rosettePoints(place), rnd, 0.04);
  if (depth > 0) {
    // the milled edge: the face's outline carried back to the right, one copy over the last, each lobe a ridge
    const t = r * depth;
    const steps = Math.max(4, Math.round(t / 0.5));
    for (let i = steps; i >= 1; i--) {
      const back = face.map(([x, y]): Pt => [x + (t * i) / steps, y - (t * i) / steps / 6]);
      paint(dr, outline(back), i === steps ? PLUS_GOLD.deep : PLUS_GOLD.edge);
    }
    const ridges = face.map(([x, y]): Pt => [x + t * 0.55, y - t / 12]);
    within(dr, outline(face.map(([x, y]): Pt => [x + t, y - t / 6])), () => paint(dr, outline(ridges), PLUS_GOLD.ridge, 0.55));
  }
  paint(dr, outline(face), PLUS_GOLD.rim);
  side(dr, face, -r * 0.05, -r * 0.05, PLUS_GOLD.shade);
  side(dr, face, r * 0.035, r * 0.035, PLUS_GOLD.light, { grow: 0.995 });
  // the field inside the rim, struck a little lower, so a thin step of shade lies along its upper left
  const field = roundish(place.cx, place.cy, r * 0.82 * (place.squash ?? 1), r * 0.82, rnd, { wobble: 0.004, tremor: 0.1, count: 56 });
  paint(dr, outline(field), PLUS_GOLD.face);
  side(dr, field, r * 0.028, r * 0.028, PLUS_GOLD.shade, { grow: 0.995 });
  within(dr, outline(field), () => {
    if (fine) paint(dr, streaks(rnd, [place.cx - r, place.cy - r, place.cx + r, place.cy + r], 26, -38, r * 0.22, r * 0.035), PLUS_GOLD.light, 0.35);
    // the struck ring, with its lit lower edge
    if (fine) {
      const ring = roundish(place.cx, place.cy, r * 0.69 * (place.squash ?? 1), r * 0.69, rnd, { wobble: 0.004, tremor: 0.08, count: 48 });
      const inner = scaleAbout(ring, place.cx, place.cy, 0.955);
      dr.add(`<path d="${outline(ring)}${outline(inner)}" fill="${PLUS_GOLD.shade}" fill-rule="evenodd"/>`);
      const lit = ring.map(([x, y]): Pt => [x + r * 0.012, y + r * 0.02]);
      within(dr, outline(ring), () => dr.add(`<path d="${outline(lit)}${outline(scaleAbout(lit, place.cx, place.cy, 0.985))}" fill="${PLUS_GOLD.light}" fill-rule="evenodd" fill-opacity="0.8"/>`));
    }
  });
  if (fine) {
    // the rim's pearling: a raised dot at every lobe and every notch, lit on its upper left
    let shade = '';
    let lit = '';
    for (let i = 0; i < LOBES * 2; i++) {
      const [x, y] = lobeTip(place, i / 2, 0.88);
      const d = r * 0.03;
      shade += ellipse(x + d * 0.35, y + d * 0.45, d * (place.squash ?? 1), d);
      lit += ellipse(x, y, d * (place.squash ?? 1), d);
    }
    paint(dr, shade, PLUS_GOLD.edge);
    paint(dr, lit, PLUS_GOLD.light);
  }
  pressCrown(dr, place, fine);
  // one highlight: a brushed arc of light over the upper left of the face
  const arc: Pt[] = [onFace(place, -0.66, 0.2), onFace(place, -0.6, -0.3), onFace(place, -0.32, -0.62), onFace(place, 0.06, -0.72)];
  within(dr, outline(face), () => paint(dr, brush(arc, r * 0.11, rnd, { start: 0.2, end: 0.1, peak: 0.45, count: 16 }), PLUS_GOLD.glint, 0.75));
  return face;
}

/**
 * The crown pressed into the field: dark, its lower right wall catching the light, as a stamped recess does. Its sides
 * are straight and its corners rounded by a stroke of its own colour, as the seal's crown is, so its points stay sharp
 * enough to carry their balls at any size.
 */
function pressCrown(dr: Drawing, place: MedalPlace, fine: boolean): void {
  const { r } = place;
  const squash = place.squash ?? 1;
  const shape = (dx: number, dy: number): string => {
    const at = ([u, v]: Pt): Pt => {
      const [x, y] = onFace(place, u, v);
      return [x + dx, y + dy];
    };
    const balls = CROWN_BALLS.map(([u, v, b]) => {
      const [x, y] = at([u, v]);
      return ellipse(x, y, r * b * squash, r * b);
    });
    return `${polygon(CROWN_BODY.map(at))}${polygon(CROWN_BAND.map(at))}${balls.join('')}`;
  };
  const round = ` stroke-width="${n(r * 0.035)}" stroke-linejoin="round"`;
  // the recess's lit wall, laid a hair below and right of the crown, which then covers all but its edge
  if (fine) dr.add(`<path d="${shape(r * 0.03, r * 0.03)}" fill="${PLUS_GOLD.light}" stroke="${PLUS_GOLD.light}"${round}/>`);
  dr.add(`<path d="${shape(0, 0)}" fill="${PLUS_GOLD.crown}" stroke="${PLUS_GOLD.crown}"${round}/>`);
}
