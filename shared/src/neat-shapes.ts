/**
 * A line held still at its end is made neat: a nearly straight one straight, a closed one the oval, triangle or box it
 * nearly is. Anything else stays as it was drawn. Points are flat, x, y, x, y…, in page units.
 */
export type NeatShape = 'straight' | 'oval' | 'corners';

/** How far off its chord a line may stray, as a share of it, and still be meant straight. */
const STRAY = 0.1;
/** How near its beginning a line ends, as a share of its length, to be meant closed. */
const CLOSED = 0.16;
/** A closed line's corners are what is left of it at this share of its size. */
const CORNER = 0.075;
/** How far an oval's points may be off it, as a share of its radius, on average. */
const ROUND = 0.13;
/** How many degrees off level, upright or a right angle is still meant to be it. */
const LEVEL = 5;
const SQUARE = 17;
/** An oval this near a circle is one. */
const CIRCLE = 0.84;
const OVAL_POINTS = 36;

type Spot = readonly [x: number, y: number];

const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const flat = (spots: readonly Spot[]): number[] => spots.flatMap(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);

/** The neat shape a line nearly is, with its points; null where it is none. */
export function neatShape(points: readonly number[]): { shape: NeatShape; points: number[] } | null {
  const spots: Spot[] = [];
  for (let i = 0; i + 1 < points.length; i += 2) spots.push([points[i]!, points[i + 1]!]);
  if (spots.length < 2) return null;
  const [first, last] = [spots[0]!, spots[spots.length - 1]!];
  const chord = apart(first, last);
  if (chord > 0 && spots.every((spot) => offLine(spot, first, last) <= chord * STRAY)) return { shape: 'straight', points: flat(levelled(first, last)) };

  const long = spots.reduce((sum, spot, i) => (i === 0 ? 0 : sum + apart(spot, spots[i - 1]!)), 0);
  if (chord > long * CLOSED || spots.length < 5) return null;
  const xs = spots.map(([x]) => x);
  const ys = spots.map(([, y]) => y);
  const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const corners = cornersOf(spots, size * CORNER);
  if (corners.length === 3 || corners.length === 4) return { shape: 'corners', points: flat(sharp(corners.length === 4 ? squared(corners) : corners)) };
  const oval = ovalOf(spots);
  return oval && { shape: 'oval', points: flat(oval) };
}

function offLine(p: Spot, a: Spot, b: Spot): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** A straight line, quite level or upright where it nearly is. */
function levelled(a: Spot, b: Spot): [Spot, Spot] {
  const lean = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  if (Math.min(Math.abs(lean), 180 - Math.abs(lean)) <= LEVEL) return [a, [b[0], a[1]]];
  if (Math.abs(Math.abs(lean) - 90) <= LEVEL) return [a, [a[0], b[1]]];
  return [a, b];
}

/** The corners of a closed line: its points that stand out by more than `off` from the lines between the others. */
function cornersOf(spots: readonly Spot[], off: number): Spot[] {
  const middle: Spot = [spots.reduce((sum, [x]) => sum + x, 0) / spots.length, spots.reduce((sum, [, y]) => sum + y, 0) / spots.length];
  // Begun at the point farthest out, which is a corner wherever there are any.
  const start = spots.reduce((far, spot, i) => (apart(spot, middle) > apart(spots[far]!, middle) ? i : far), 0);
  const round = [...spots.slice(start), ...spots.slice(0, start + 1)];
  const kept: number[] = [];
  const split = (from: number, to: number): void => {
    let [most, at] = [off, -1];
    for (let i = from + 1; i < to; i++) {
      const far = offLine(round[i]!, round[from]!, round[to]!);
      if (far > most) [most, at] = [far, i];
    }
    if (at < 0) return;
    split(from, at);
    kept.push(at);
    split(at, to);
  };
  split(0, round.length - 1);
  return [0, ...kept].map((i) => round[i]!);
}

/** Four corners as a box where each is nearly square, standing level where it nearly does; as they are otherwise. */
function squared(corners: readonly Spot[]): readonly Spot[] {
  const turn = (i: number): number => {
    const [a, b, c] = [corners[(i + 3) % 4]!, corners[i]!, corners[(i + 1) % 4]!];
    const angle = Math.abs(Math.atan2(a[1] - b[1], a[0] - b[0]) - Math.atan2(c[1] - b[1], c[0] - b[0]));
    return (Math.min(angle, 2 * Math.PI - angle) * 180) / Math.PI;
  };
  if (![0, 1, 2, 3].every((i) => Math.abs(turn(i) - 90) <= SQUARE)) return corners;
  const middle: Spot = [corners.reduce((sum, [x]) => sum + x, 0) / 4, corners.reduce((sum, [, y]) => sum + y, 0) / 4];
  // Its lean is that of its longer side; its sides are the averages of the two across from each other.
  const side = (i: number): number => apart(corners[i]!, corners[(i + 1) % 4]!);
  const [wide, deep] = [(side(0) + side(2)) / 2, (side(1) + side(3)) / 2];
  const lead = side(0) >= side(1) ? 0 : 1;
  let lean = Math.atan2(corners[lead + 1]![1] - corners[lead]![1], corners[lead + 1]![0] - corners[lead]![0]) - (lead === 1 ? Math.PI / 2 : 0);
  const step = Math.PI / 2;
  if (Math.abs(lean / step - Math.round(lean / step)) * 90 <= LEVEL * 1.6) lean = Math.round(lean / step) * step;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  const turnsRight = (corners[1]![0] - corners[0]![0]) * (corners[2]![1] - corners[1]![1]) - (corners[1]![1] - corners[0]![1]) * (corners[2]![0] - corners[1]![0]) > 0 ? 1 : -1;
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]): Spot => {
    const [x, y] = [(u! * wide) / 2, (v! * deep * turnsRight) / 2];
    return [middle[0] + x * cos - y * sin, middle[1] + x * sin + y * cos];
  });
}

/** Corners as a closed line that is not rounded at them: a point given twice is drawn right into and out of again. */
const sharp = (corners: readonly Spot[]): Spot[] => [...corners.flatMap((spot) => [spot, spot]), corners[0]!];

/** The oval a closed line nearly is, or null. */
function ovalOf(spots: readonly Spot[]): Spot[] | null {
  // Weighed by how much of the line each point stands for, so a slow hand's many points count no more than a quick one's.
  const weigh = spots.map((spot, i) => (apart(spot, spots[(i + 1) % spots.length]!) + apart(spot, spots[(i + spots.length - 1) % spots.length]!)) / 2);
  const all = weigh.reduce((sum, w) => sum + w, 0);
  if (all === 0) return null;
  const mean = (of: (spot: Spot) => number): number => spots.reduce((sum, spot, i) => sum + of(spot) * weigh[i]!, 0) / all;
  const [cx, cy] = [mean(([x]) => x), mean(([, y]) => y)];
  const [xx, yy, xy] = [mean(([x]) => (x - cx) ** 2), mean(([, y]) => (y - cy) ** 2), mean(([x, y]) => (x - cx) * (y - cy))];
  let lean = Math.atan2(2 * xy, xx - yy) / 2;
  const [cos0, sin0] = [Math.cos(lean), Math.sin(lean)];
  const spreadAlong = (c: number, s: number): number => Math.sqrt(2 * Math.max(0, xx * c * c + yy * s * s + 2 * xy * c * s));
  let [a, b] = [spreadAlong(cos0, sin0), spreadAlong(-sin0, cos0)];
  if (Math.min(a, b) < 1) return null;
  if (Math.min(a, b) / Math.max(a, b) >= CIRCLE) [a, b, lean] = [(a + b) / 2, (a + b) / 2, 0];
  const quarter = Math.PI / 2;
  if (Math.abs(lean / quarter - Math.round(lean / quarter)) * 90 <= LEVEL * 2) lean = Math.round(lean / quarter) * quarter;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  const off = mean(([x, y]) => Math.abs(Math.hypot(((x - cx) * cos + (y - cy) * sin) / a, (-(x - cx) * sin + (y - cy) * cos) / b) - 1));
  if (off > ROUND) return null;
  // Begun where the hand did, and past its beginning by a step so that it closes round.
  const from = Math.atan2((-(spots[0]![0] - cx) * sin + (spots[0]![1] - cy) * cos) / b, ((spots[0]![0] - cx) * cos + (spots[0]![1] - cy) * sin) / a);
  return Array.from({ length: OVAL_POINTS + 2 }, (_, i): Spot => {
    const t = from + (i * 2 * Math.PI) / OVAL_POINTS;
    const [x, y] = [Math.cos(t) * a, Math.sin(t) * b];
    return [cx + x * cos - y * sin, cy + x * sin + y * cos];
  });
}
