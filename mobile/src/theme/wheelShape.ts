/**
 * The shape of the round menu (theme/Wheel.tsx), as numbers alone: where each petal lies, its outline, which one a
 * point is in, how much room its words have, and where the wheel stands so that all of it is on the screen. Angles are in
 * radians, clockwise from straight up; points are from the wheel's middle, right and down. What the finger asks for is
 * worked out by the phone's own engine, so those are worklets.
 */

/** The wheel's rings and corners as parts of its radius. */
export const RING = {
  /** The round middle. */
  hub: 0.12,
  /** Where the petals begin. */
  inner: 0.253,
  /** How far out the light at a petal's inner end reaches until a finger is on it. */
  nub: 0.52,
  /** Between two petals, the same width all along. */
  gap: 0.0333,
  corner: { inner: 0.05, nub: 0.07, outer: 0.095 },
  /** How far past the wheel's edge a petal still takes the finger. */
  reach: 1.3,
} as const;

/** What a point is on when it is on no petal. */
export const NOWHERE = -1;
export const MIDDLE = -2;

/** A petal is never wider than a third of the round, so two or three still read as petals. */
const WIDEST = Math.PI / 3;
/** How far into the next petal a finger may stray before the light follows, so it never flickers on a line. */
const CLING = 0.06;

export interface Spot {
  x: number;
  y: number;
}

/** Half the angle a petal takes in a ring of `count`. */
export function halfOf(count: number): number {
  'worklet';
  return Math.min(Math.PI / Math.max(1, count), WIDEST);
}

/**
 * Where the `i`th petal of `count` points: the first straight up and the others the way the reader reads. Four stand in the
 * corners instead, from the upper one the reader reads to: beside the middle a line of words would have no room.
 */
export function petalAngle(i: number, count: number, rtl = false): number {
  'worklet';
  const turn = (2 * Math.PI * (count === 4 ? i + 0.5 : i)) / Math.max(1, count);
  return rtl && turn > 0 ? 2 * Math.PI - turn : turn;
}

/**
 * What lies under a point: a petal by its place, the middle, or nothing. A petal the finger is on already (`now`) keeps
 * it a little past its own edge.
 */
export function petalUnder(x: number, y: number, count: number, radius: number, rtl = false, now = -1): number {
  'worklet';
  const away = Math.hypot(x, y);
  // The ring of page round the middle belongs half to it and half to the petals.
  if (away < radius * ((RING.hub + RING.inner) / 2)) return MIDDLE;
  if (away > radius * RING.reach) return NOWHERE;
  const at = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);
  const half = halfOf(count);
  const off = (i: number): number => {
    const d = Math.abs(at - petalAngle(i, count, rtl)) % (2 * Math.PI);
    return Math.min(d, 2 * Math.PI - d);
  };
  if (now >= 0 && now < count && off(now) <= half + CLING) return now;
  for (let i = 0; i < count; i += 1) if (off(i) <= half) return i;
  return NOWHERE;
}

/** A petal's measures: from `from` to `to` out of the middle, `gap` from its neighbours, with round corners. */
export interface Petal {
  angle: number;
  half: number;
  from: number;
  to: number;
  gap: number;
  inner: number;
  outer: number;
}

/**
 * A petal's outline: two arcs round the wheel's middle, joined by sides that run beside the neighbours' at an even
 * distance, and a round corner where each side meets an arc.
 */
export function petalPath({ angle, half, from, to, gap, inner, outer }: Petal): string {
  'worklet';
  const g = gap / 2;
  // Along the petal and across it, turned to where it points.
  const put = (along: number, across: number): string => {
    const x = along * Math.sin(angle) + across * Math.cos(angle);
    const y = -along * Math.cos(angle) + across * Math.sin(angle);
    return `${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`;
  };
  // A point `out` along the right side's own line and `off` it, inwards.
  const beside = (out: number, off: number): [number, number] => [out * Math.cos(half) + off * Math.sin(half), out * Math.sin(half) - off * Math.cos(half)];
  const far = Math.sqrt(Math.max(0, (to - outer) ** 2 - (g + outer) ** 2));
  const near = Math.sqrt(Math.max(0, (from + inner) ** 2 - (g + inner) ** 2));
  const [ox, oy] = beside(far, g + outer);
  const [ix, iy] = beside(near, g + inner);
  const topArc: [number, number] = [(ox * to) / (to - outer), (oy * to) / (to - outer)];
  const topSide = beside(far, g);
  const lowSide = beside(near, g);
  const lowArc: [number, number] = [(ix * from) / (from + inner), (iy * from) / (from + inner)];
  return [
    `M ${put(topArc[0], -topArc[1])}`,
    `A ${to} ${to} 0 0 1 ${put(topArc[0], topArc[1])}`,
    `A ${outer} ${outer} 0 0 1 ${put(topSide[0], topSide[1])}`,
    `L ${put(lowSide[0], lowSide[1])}`,
    `A ${inner} ${inner} 0 0 1 ${put(lowArc[0], lowArc[1])}`,
    `A ${from} ${from} 0 0 0 ${put(lowArc[0], -lowArc[1])}`,
    `A ${inner} ${inner} 0 0 1 ${put(lowSide[0], -lowSide[1])}`,
    `L ${put(topSide[0], -topSide[1])}`,
    `A ${outer} ${outer} 0 0 1 ${put(topArc[0], -topArc[1])}`,
    'Z',
  ].join(' ');
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The upright box a petal is drawn in, a point larger all round than the petal. */
export function petalBox(angle: number, half: number, from: number, to: number): Box {
  const turns = [angle - half, angle + half];
  // Where an arc reaches furthest up, right, down or left.
  for (let k = -4; k <= 8; k += 1) if (Math.abs((k * Math.PI) / 2 - angle) < half) turns.push((k * Math.PI) / 2);
  const xs = turns.flatMap((a) => [from * Math.sin(a), to * Math.sin(a)]);
  const ys = turns.flatMap((a) => [-from * Math.cos(a), -to * Math.cos(a)]);
  const x = Math.floor(Math.min(...xs)) - 1;
  const y = Math.floor(Math.min(...ys)) - 1;
  return { x, y, width: Math.ceil(Math.max(...xs)) + 1 - x, height: Math.ceil(Math.max(...ys)) + 1 - y };
}

/** A picture with words under it, as tall as they are, to be put in a petal. */
export interface Words {
  picture: number;
  /** Between the picture and the words. */
  space: number;
  /** All the lines of words together. */
  text: number;
}

/** How far a petal's words may stand off its middle line where that gives them more room. */
const ASIDE = 6;

/**
 * Where the middle of a picture with its words goes in a petal, and how wide the words may be there: midway between the
 * light at the petal's foot and its rim, or as near to that as they have the width they `need`, `clear` from every edge.
 * Where they have it nowhere, the place with the most room.
 */
export function wordSpot({ angle, half, from, to, gap }: Pick<Petal, 'angle' | 'half' | 'from' | 'to' | 'gap'>, { picture, space, text }: Words, clear: number, need: number): Spot & { width: number } {
  const [sin, cos, sh, ch] = [Math.sin(angle), Math.cos(angle), Math.sin(half), Math.cos(half)];
  const [low, high, g] = [from + clear, to - clear, gap / 2 + clear];
  /** How far a row at height `y` may run to either side of `cx` before it leaves the petal; negative outside it. */
  const row = (cx: number, y: number): number => {
    if (Math.abs(y) >= high) return -1;
    const rim = Math.sqrt(high * high - y * y);
    let left = -rim;
    let right = rim;
    for (const side of [1, -1]) {
      // Inside this side: slope * x >= edge.
      const slope = sin * sh - side * cos * ch;
      const edge = g + y * (cos * sh + side * sin * ch);
      if (slope > 1e-6) left = Math.max(left, edge / slope);
      else if (slope < -1e-6) right = Math.min(right, edge / slope);
      else if (edge > 0) return -1;
    }
    if (Math.abs(y) < low) {
      const foot = Math.sqrt(low * low - y * y);
      if (cx >= foot) left = Math.max(left, foot);
      else if (cx <= -foot) right = Math.min(right, -foot);
      else return -1;
    }
    return Math.min(cx - left, right - cx);
  };
  const tall = picture + space + text;
  const midway = (from + to) / 2;
  let best = { x: midway * sin, y: -midway * cos, width: 0 };
  let most = -Infinity;
  for (let out = from; out <= to; out += 1) {
    for (let aside = -ASIDE; aside <= ASIDE; aside += 3) {
      const x = out * sin + aside * cos;
      const y = -out * cos + aside * sin;
      const top = y - tall / 2;
      // A picture is round enough to have its corners cut.
      if (Math.min(row(x, top + picture * 0.1), row(x, top + picture * 0.9)) < picture * 0.4) continue;
      const first = top + picture + space;
      const rows = text > 0 ? [row(x, first), row(x, first + text), ...(first < 0 && first + text > 0 ? [row(x, 0)] : [])] : [row(x, y)];
      const width = 2 * Math.min(...rows);
      const worth = Math.min(width, need) * 10 - Math.abs(out - midway) - Math.abs(aside);
      if (width > 0 && worth > most) {
        most = worth;
        best = { x, y, width: Math.floor(width) };
      }
    }
  }
  return best;
}

/** The largest the wheel gets, and how much of the screen's width it takes until then: both petals and thumb stay in reach. */
const LARGEST = 172;
const SHARE = 0.43;

/** The wheel's radius on a screen this size, with `line` under it for the name of what the finger is on. */
export function wheelRadius(screen: { width: number; height: number }, line: number): number {
  return Math.round(Math.min(LARGEST, screen.width * SHARE, (screen.height - 2 * line) / 2.4));
}

export interface Room {
  width: number;
  height: number;
  top: number;
  bottom: number;
}

/** Where the wheel's middle goes: under the finger, moved in only as far as it must be to be whole on the screen. `edge` is kept free all round and `line` under it. */
export function wheelMiddle(finger: Spot, radius: number, { width, height, top, bottom }: Room, edge: number, line: number): Spot {
  const within = (at: number, low: number, high: number): number => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, at)));
  return {
    x: Math.round(within(finger.x, radius + edge, width - radius - edge)),
    y: Math.round(within(finger.y, top + radius + edge, height - bottom - radius - edge - line)),
  };
}
