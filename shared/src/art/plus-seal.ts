/**
 * The Hevalo+ member's seal, worn right after the name as a verified mark is: a gold rosette with a crown pressed into
 * it. Flat and painted like the coin, with one shade under the lower edge and one highlight on the upper left; below
 * `FINE` pixels the highlight and the inner ring are left out so the crown keeps its shape.
 */
import { curve, type Knot } from '../characters/pen.js';
import { Drawing, checkSize, n, prefixFor } from './svg.js';

export interface PlusSealOptions {
  /** Size in pixels; the drawing is square. */
  size?: number;
  /** The accessible label, which also shows on hover. */
  title?: string;
  idPrefix?: string;
}

/** Below this many pixels the inner ring and the highlight are left out. */
const FINE = 32;

const GOLD = {
  rim: '#9c620b',
  shade: '#df9614',
  face: '#f6bd2f',
  ring: '#e5a21d',
  light: '#ffe48f',
  crown: '#5a3806',
};

/** The rosette's centre, its mean radius, how deep its twelve lobes are, and how many there are. */
const ROSE = { cx: 60, cy: 60, r: 50, wave: 3.6, lobes: 12 };

/** The rosette's outline at `grow` past its mean radius, moved by (dx, dy): a peak and a valley per lobe. */
function rosette(grow: number, dx = 0, dy = 0): string {
  const { cx, cy, r, wave, lobes } = ROSE;
  const knots: Knot[] = [];
  for (let i = 0; i < lobes * 2; i += 1) {
    const a = (i * Math.PI) / lobes - Math.PI / 2;
    const rr = r + grow + (i % 2 === 0 ? wave : -wave);
    knots.push([cx + dx + rr * Math.cos(a), cy + dy + rr * Math.sin(a)]);
  }
  return curve(knots);
}

/**
 * The crown: three points, a ball on each, over a band. Its corners are rounded by a stroke of its own colour, so it
 * reads as pressed metal rather than a cut-out with sharp tips.
 */
const CROWN = {
  body: 'M39 73L35.5 49L48.5 60L60 43.5L71.5 60L84.5 49L81 73Z',
  band: { x: 38, y: 76, w: 44, h: 8, r: 3 },
  balls: [[35.5, 46.5], [60, 40.5], [84.5, 46.5]] as const,
  ball: 4.6,
};

/** The member's seal: a gold rosette, its rim and lower edge darker, with the crown in deep brown. */
export function plusSealSvg(opts: PlusSealOptions = {}): string {
  const size = checkSize(opts.size, 22);
  const fine = size >= FINE;
  const dr = new Drawing(prefixFor(opts.idPrefix, 'plus-seal', fine));
  const { cx, cy } = ROSE;
  // At a small size the rim is heavier, so the rosette keeps its edge on a gold or busy background.
  const rim = fine ? 3.4 : 5;

  dr.add(`<path d="${rosette(rim)}" fill="${GOLD.rim}"/>`);
  // The shade along the lower right, then the face over it, nudged up and to the left.
  dr.add(`<path d="${rosette(0)}" fill="${GOLD.shade}"/>`);
  dr.add(`<path d="${rosette(-2.4, -1.6, -2)}" fill="${GOLD.face}"/>`);
  if (fine) {
    // A struck ring inside the lobes, and a light catching the upper left of the face.
    dr.add(`<circle cx="${cx}" cy="${cy}" r="38" fill="none" stroke="${GOLD.ring}" stroke-width="2.2"/>`);
    dr.add(`<path d="M${n(cx - 40)} ${n(cy - 6)}A40 40 0 0 1 ${n(cx - 8)} ${n(cy - 39)}" fill="none" stroke="${GOLD.light}" stroke-width="3.4" stroke-linecap="round"/>`);
  }

  const { body, band, balls, ball } = CROWN;
  dr.add(`<path d="${body}" fill="${GOLD.crown}" stroke="${GOLD.crown}" stroke-width="3" stroke-linejoin="round"/>`);
  dr.add(`<rect x="${band.x}" y="${band.y}" width="${band.w}" height="${band.h}" rx="${band.r}" fill="${GOLD.crown}"/>`);
  for (const [x, y] of balls) dr.add(`<circle cx="${x}" cy="${y}" r="${ball}" fill="${GOLD.crown}"/>`);
  return dr.svg(size, opts.title ?? 'Hevalo+');
}
