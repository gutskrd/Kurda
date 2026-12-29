/**
 * The shape of the round menu (theme/Wheel.tsx), as numbers alone: where each petal lies on its plate, the outline of the
 * one that is lit, which one a point is in, how much room its words have, and where the plate stands so that all of it is on the screen. Angles are in
 * radians, clockwise from straight up; points are from the wheel's middle, right and down. What the finger asks for is
 * worked out by the phone's own engine, so those are worklets.
 */

/** The wheel's rings and corners as parts of its radius. */
export const RING = {
  /** The round middle. */
  hub: 0.15,
  /** Where the petals begin and end, the same way in from the plate's edge as from the middle. */
  inner: 0.27,
  outer: 0.96,
  /** Where a petal is wide enough for a picture or words. */
  foot: 0.38,
  /** Between two petals, the same width all along. */
  gap: 0.02,
  corner: 0.17,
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

/** How much of a petal at `angle` the light lies on when it points to `turn`: all of it well before it stands there, nothing by the next petal. */
export function litBy(turn: number, angle: number, count: number): number {
  'worklet';
  const whole = 2 * Math.PI;
  const off = Math.abs(((((turn - angle + Math.PI) % whole) + whole) % whole) - Math.PI) / (whole / Math.max(count, 3));
  return Math.min(1, Math.max(0, (0.7 - off) / 0.4));
}

/** The turn to `to` that is nearest to `now`, so that the light goes to its neighbour and never the long way round. */
export function nearestTurn(now: number, to: number): number {
  'worklet';
  return to + 2 * Math.PI * Math.round((now - to) / (2 * Math.PI));
}

/** The round past the rim, over the petal that points up: its size, and how far its middle stands out of the plate. */
export const PAST = { size: 50, out: 18 } as const;
/** A finger this far past the rim is on it, and one this near its middle taps it. */
const CROSSED = 4;
const NEAR = PAST.size / 2 + 8;

/** How far a finger on the petal under it has come towards the round past the rim, 0 to 1. */
export function towardsPast(away: number, radius: number): number {
  'worklet';
  const from = radius * 0.55;
  return Math.min(1, Math.max(0, (away - from) / (radius + CROSSED - from)));
}
export function tapsPast(x: number, y: number, radius: number): boolean {
  'worklet';
  return Math.hypot(x, y + radius + PAST.out) <= NEAR;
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

/** However wide a petal is, the light on it is no wider than this to either side, or it is no petal any more. */
const LIGHT = 0.58;

/** The light of a petal that points up in a wheel of `count`, its foot as round as it can be. */
export function litPetal(count: number, radius: number): Petal {
  const half = Math.min(halfOf(count), LIGHT);
  const from = radius * RING.inner;
  const gap = radius * RING.gap;
  const outer = radius * RING.corner;
  // As large as this, the two corners at the foot meet and are one.
  const whole = (from * Math.sin(half) - gap / 2) / (1 - Math.sin(half));
  return { angle: 0, half, from, to: radius * RING.outer, gap, inner: whole, outer };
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
 * petal's foot and its rim, or as near to that as they have the width they `need`, `clear` from every edge.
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

/** The wheel's radius on a screen this size, with `line` over it for the name of what the finger is on. */
export function wheelRadius(screen: { width: number; height: number }, line: number): number {
  return Math.round(Math.min(LARGEST, screen.width * SHARE, (screen.height - 2 * line) / 2.4));
}

export interface Room {
  width: number;
  height: number;
  top: number;
  bottom: number;
}

/**
 * Where the wheel's middle goes: under the finger, moved in only as far as it must be to be whole on the screen. `edge` is
 * kept free all round and `line` over it, where no hand lies.
 */
export function wheelMiddle(finger: Spot, radius: number, { width, height, top, bottom }: Room, edge: number, line: number): Spot {
  const within = (at: number, low: number, high: number): number => (low > high ? (low + high) / 2 : Math.min(high, Math.max(low, at)));
  return {
    x: Math.round(within(finger.x, radius + edge, width - radius - edge)),
    y: Math.round(within(finger.y, top + radius + edge + line, height - bottom - radius - edge)),
  };
}
