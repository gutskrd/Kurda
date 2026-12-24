/**
 * The ring round someone who shared their day (shared/roj.ts): the Kurdish sun's twenty-one rays standing round their
 * picture, one straight up. The rays set one by one, clockwise from the top, as the day they shared runs out, so the
 * ring says how long is left without a word or a number. Paths only, for react-native-svg and the browser alike; the
 * app colours them.
 */
import { n } from './svg.js';

/** The rays of the sun on Kurdistan's flag. */
export const SUN_RAYS = 21;
/** How much of its share of the circle a ray's foot covers, and how much of the room outside the face it reaches across. */
const FOOT = 0.82;
/** How round a ray's tip is, as a share of its height. */
const TIP = 0.24;

export interface SunRing {
  /** The rays still up. */
  up: string;
  /** The rays that have set. */
  set: string;
}

/**
 * The rays in a square `size` across round a face `face` across, both centred. `left` is how many are still up: the ones
 * that have set are the first clockwise from the top.
 */
export function sunRing(size: number, face: number, left: number = SUN_RAYS): SunRing {
  if (!(size > 0) || !(face > 0) || face >= size) throw new RangeError(`art: a sun ring needs room round its face, got ${size} round ${face}`);
  const c = size / 2;
  const inner = face / 2;
  const outer = size / 2;
  const up = Math.max(0, Math.min(SUN_RAYS, Math.round(left)));
  const parts: { up: string[]; set: string[] } = { up: [], set: [] };
  for (let i = 0; i < SUN_RAYS; i++) {
    const a = (i / SUN_RAYS) * 2 * Math.PI - Math.PI / 2;
    const half = (Math.PI / SUN_RAYS) * FOOT;
    const at = (r: number, t: number): string => `${n(c + r * Math.cos(t))} ${n(c + r * Math.sin(t))}`;
    // The two sides run toward the tip and stop short of it, and a curve through the tip closes them.
    const cut = outer - (outer - inner) * TIP;
    const side = half * TIP;
    parts[i < SUN_RAYS - up ? 'set' : 'up'].push(
      `M${at(inner, a - half)}L${at(cut, a - side)}Q${at(outer + (outer - inner) * TIP * 0.4, a)} ${at(cut, a + side)}L${at(inner, a + half)}Q${at(inner + (outer - inner) * 0.06, a)} ${at(inner, a - half)}Z`,
    );
  }
  return { up: parts.up.join(''), set: parts.set.join('') };
}
