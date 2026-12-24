/**
 * The Kurdish sun's twenty-one rays as one path, one ray straight up, for the suns in the painted grounds and cards. A
 * path only, for react-native-svg and the browser alike; whoever draws it colours it.
 */
import { n } from './svg.js';

/** The rays of the sun on Kurdistan's flag. */
export const SUN_RAYS = 21;
/** How much of its share of the circle a ray's foot covers. */
const FOOT = 0.82;
/** How round a ray's tip is, as a share of its height. */
const TIP = 0.24;

/** The rays in a square `size` across, standing round a disc `disc` across; both centred. */
export function sunRing(size: number, disc: number): string {
  if (!(size > 0) || !(disc > 0) || disc >= size) throw new RangeError(`art: a sun ring needs room round its disc, got ${size} round ${disc}`);
  const c = size / 2;
  const inner = disc / 2;
  const outer = size / 2;
  const half = (Math.PI / SUN_RAYS) * FOOT;
  // The two sides run toward the tip and stop short of it, and a curve through the tip closes them.
  const cut = outer - (outer - inner) * TIP;
  const side = half * TIP;
  let rays = '';
  for (let i = 0; i < SUN_RAYS; i++) {
    const a = (i / SUN_RAYS) * 2 * Math.PI - Math.PI / 2;
    const at = (r: number, t: number): string => `${n(c + r * Math.cos(t))} ${n(c + r * Math.sin(t))}`;
    rays += `M${at(inner, a - half)}L${at(cut, a - side)}Q${at(outer + (outer - inner) * TIP * 0.4, a)} ${at(cut, a + side)}L${at(inner, a + half)}Q${at(inner + (outer - inner) * 0.06, a)} ${at(inner, a - half)}Z`;
  }
  return rays;
}
