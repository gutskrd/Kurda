import { boxOf, meet, sameHand, walkLine, type InkBox } from './ink.js';
import { PAPER_W, type PaperStroke } from './letter-paper.js';

/**
 * The paint bucket: from a touch on a sheet, the shape the lines round it make, as the points of a `fill` (letter-paper.ts).
 * A drawn shape is seldom quite closed, so a small gap in a line holds the paint as the line does. The paint goes on to the
 * middle of the lines round it and lies under them (ink.ts `drawnOrder`), so no paper shows between the two.
 *
 * It is worked out on squares of `CELL` page units, coarse enough for a phone to do in a moment and finer than any line.
 */
const CELL = 2;
/** Half the widest gap that holds the paint, in squares; the wider ones only where the paint would otherwise run over the page's edge. */
const GAPS: readonly number[] = [4, 7, 10];
/** The gaps held where the paint is the page's own ground and runs over its edge whatever is held. */
const GROUND_GAP = 7;
/** How far paint creeps under a line that can be seen through, in squares; under any other it meets the paint from the far side. */
const CREEP = 3;
/** A line at least this wide is broad enough to touch, and is itself painted by the bucket. */
export const BROAD = 14;
/** A hole or speck smaller than this many squares is filled over. */
const SPECK = 10;
/** The most points a filled shape has. */
const SHAPE_POINTS = 700;

const OPEN = 0;
const SOLID = 1;
const SHEER = 2;
const SEAM = 3;
const OFF = 4;

type Line = Pick<PaperStroke, 'tool' | 'width' | 'points' | 'press' | 'hand'>;

/** What is on each square of a page or a part of it, with a rim of squares that are off it, so that nothing looks past the end of a row. */
interface Grid {
  walls: Uint8Array;
  /** Squares across, its rim included, and down without it. */
  across: number;
  down: number;
  /** The way from a square to those beside it. */
  beside: readonly [left: number, right: number, up: number, below: number];
}

function gridOf(wide: number, down: number): Grid {
  const across = wide + 2;
  const walls = new Uint8Array(across * (down + 2));
  walls.fill(OFF, 0, across).fill(OFF, across * (down + 1));
  for (let row = 1; row <= down; row++) walls[row * across] = walls[row * across + across - 1] = OFF;
  return { walls, across, down, beside: [-1, 1, -across, across] };
}

/** How much of its width a tool's line holds paint with: a felt tip is slim one way. */
const HOLDS: Partial<Record<Line['tool'], number>> = { marker: 0.7 };

/** Every square a line goes over. */
function eachAlong(line: Line, { across, down }: Grid, visit: (at: number) => void): void {
  const wide = line.width * (HOLDS[line.tool] ?? 1);
  const walk = walkLine(line.points, line.press, Math.max(CELL * 0.8, wide / 6));
  for (let i = 0; i < walk.length; i += 3) {
    const [x, y] = [walk[i]! / CELL + 1, walk[i + 1]! / CELL + 1];
    const r = Math.max(0.5, (walk[i + 2]! * wide) / 2 / CELL);
    for (let row = Math.max(1, Math.floor(y - r)); row <= Math.min(down, Math.floor(y + r)); row++) {
      for (let col = Math.max(1, Math.floor(x - r)); col <= Math.min(across - 2, Math.floor(x + r)); col++) {
        const under = r > 0.5 ? Math.hypot(col + 0.5 - x, row + 0.5 - y) <= r : col === Math.floor(x) && row === Math.floor(y);
        if (under) visit(row * across + col);
      }
    }
  }
}

/**
 * Lays the lines on a page's squares, each as one that covers or one that shows what is under it; an eraser opens again what
 * its own hand had drawn there, so where several drew each hand's lines are laid apart first.
 */
function layLines(grid: Grid, lines: readonly Line[]): void {
  const { walls } = grid;
  const hands = lines.some((line) => line.tool === 'eraser') ? new Set(lines.map((line) => line.hand ?? 0)) : null;
  if (hands && hands.size > 1) {
    for (const hand of hands) {
      const own = { ...grid, walls: new Uint8Array(walls.length) };
      layLines(own, lines.filter((line) => (line.hand ?? 0) === hand));
      for (let at = 0; at < walls.length; at++) if (own.walls[at] !== OPEN && (walls[at] === OPEN || own.walls[at] === SOLID)) walls[at] = own.walls[at]!;
    }
    return;
  }
  for (const line of lines) {
    if (line.tool === 'fill') continue;
    const kind = line.tool === 'eraser' ? OPEN : line.tool === 'pen' || line.tool === 'brush' ? SOLID : SHEER;
    eachAlong(line, grid, (at) => {
      if (kind === OPEN || walls[at] !== SOLID) walls[at] = kind;
    });
  }
}

/** Marks the edge of every shape already poured as something that holds paint, so a new one stays within the old it was poured on. */
function laySeams(grid: Grid, lines: readonly Line[]): void {
  if (!lines.some((line) => line.tool === 'fill')) return;
  const { walls, across } = grid;
  const under = new Uint16Array(walls.length);
  lines.forEach((line, i) => {
    if (line.tool === 'fill') eachSquare(line.points, grid, (at) => (under[at] = i + 1));
    else if (line.tool === 'eraser') {
      eachAlong(line, grid, (at) => {
        if (under[at] && sameHand(lines[under[at]! - 1]!, line)) under[at] = 0;
      });
    }
  });
  for (let at = 0; at < walls.length; at++) {
    if (walls[at] !== OPEN) continue;
    if ((walls[at + 1] !== OFF && under[at + 1] !== under[at]) || (walls[at + across] !== OFF && under[at + across] !== under[at])) walls[at] = SEAM;
  }
}

/** Every square whose middle a filled shape covers. */
function eachSquare(p: readonly number[], { across, down }: Pick<Grid, 'across' | 'down'>, visit: (at: number) => void): void {
  const count = p.length / 2;
  for (let row = 1; row <= down; row++) {
    const y = (row - 0.5) * CELL;
    const cuts: { x: number; by: number }[] = [];
    for (let i = 0; i < count; i++) {
      const next = (i + 1) % count;
      const [ax, ay, bx, by] = [p[i * 2]!, p[i * 2 + 1]!, p[next * 2]!, p[next * 2 + 1]!];
      if (ay <= y === by <= y) continue;
      cuts.push({ x: ax + ((y - ay) / (by - ay)) * (bx - ax), by: by > ay ? 1 : -1 });
    }
    cuts.sort((a, b) => a.x - b.x);
    let winds = 0;
    for (let i = 0; i + 1 < cuts.length; i++) {
      winds += cuts[i]!.by;
      if (winds === 0) continue;
      const to = Math.min(across - 1, Math.ceil(cuts[i + 1]!.x / CELL + 0.5));
      for (let col = Math.max(1, Math.ceil(cuts[i]!.x / CELL + 0.5)); col < to; col++) visit(row * across + col);
    }
  }
}

/** How far each square is from the nearest line, in thirds of a square, up to a little more than is ever asked. */
function awayFrom({ walls, across }: Grid): Uint8Array {
  const away = new Uint8Array(walls.length);
  for (let at = 0; at < walls.length; at++) away[at] = walls[at] === OPEN || walls[at] === OFF ? FAR : 0;
  const [first, last] = [across + 1, walls.length - across - 2];
  for (let at = first; at <= last; at++) {
    let least = away[at]!;
    if (least === 0) continue;
    least = Math.min(least, away[at - 1]! + 3, away[at - across]! + 3, away[at - across - 1]! + 4, away[at - across + 1]! + 4);
    away[at] = least;
  }
  for (let at = last; at >= first; at--) {
    let least = away[at]!;
    if (least === 0) continue;
    least = Math.min(least, away[at + 1]! + 3, away[at + across]! + 3, away[at + across + 1]! + 4, away[at + across - 1]! + 4);
    away[at] = least;
  }
  return away;
}
const FAR = 120;

/** The squares found so far, in the order they were, and the marks on them. */
interface Paint {
  marks: Uint16Array;
  found: Int32Array;
  count: number;
}

/** Marks every square joined to `from` whose value in `of` is at least `least`; whether they reach the page's edge. */
function spread(paint: Paint, from: number, mark: number, of: Uint8Array, least: number, { walls, beside }: Grid): boolean {
  const { marks, found } = paint;
  let [next, edge] = [paint.count, false];
  marks[from] = mark;
  found[paint.count++] = from;
  while (next < paint.count) {
    const at = found[next++]!;
    for (let k = 0; k < 4; k++) {
      const to = at + beside[k]!;
      if (walls[to] === OFF) edge = true;
      else if (marks[to] === 0 && of[to]! >= least) {
        marks[to] = mark;
        found[paint.count++] = to;
      }
    }
  }
  return edge;
}

/**
 * Lets all that is marked grow a square a step over squares of the kinds asked for (`over`, by kind), for at most `steps`.
 * Where it comes up against another mark, the two squares are put in `meets`.
 */
function grow(paint: Paint, { walls, beside }: Grid, over: readonly boolean[], steps = Infinity, meets?: number[]): void {
  const { marks, found } = paint;
  let [next, end] = [0, paint.count];
  for (let step = 0; step < steps && next < end; step++) {
    while (next < end) {
      const at = found[next++]!;
      const mark = marks[at]!;
      for (let k = 0; k < 4; k++) {
        const to = at + beside[k]!;
        const there = marks[to]!;
        if (there !== 0) {
          if (there !== mark && meets) meets.push(at, to);
          continue;
        }
        if (!over[walls[to]!]) continue;
        marks[to] = mark;
        found[paint.count++] = to;
      }
    }
    end = paint.count;
  }
}

/** What the paint did not reach and shows through holds the far side of a line, or paint going under the line would come out there. */
function holdOff(paint: Paint, { walls, beside }: Grid): void {
  const { marks, found } = paint;
  for (let at = 0; at < walls.length; at++) {
    if (walls[at] !== SHEER || marks[at] !== 0 || !beside.some((way) => walls[at + way] === SOLID)) continue;
    marks[at] = HELD;
    found[paint.count++] = at;
  }
}
const HELD = 65_001;

interface Poured {
  paint: Paint;
  /** Whether each room reaches the page's edge, by its mark. */
  edges: boolean[];
  /** Where two rooms meet, two squares after each other. */
  meets: number[];
}

/** The squares the paint covers, marked 1, with every narrow passage held; the other rooms carry marks of their own. */
function pour(grid: Grid, away: Uint8Array, from: number, gap: number): Poured {
  const { walls } = grid;
  const paint: Paint = { marks: new Uint16Array(walls.length), found: new Int32Array(walls.length), count: 0 };
  const wide = gap * 3 + 1;
  // A room is wider than the gap somewhere, and goes on through any neck but a square narrower, which the squares' own corners make.
  const neck = wide - 3;
  const room = roomNear(grid, away, from, wide);
  // A shape too narrow to have one is painted as it is.
  if (room < 0) return { paint, edges: [false, spread(paint, from, 1, away, 1, grid)], meets: [] };
  const edges = [false, spread(paint, room, 1, away, neck, grid)];
  let mark = 1;
  for (let at = 0; at < walls.length; at++) {
    if (away[at]! < wide || paint.marks[at] !== 0 || walls[at] === OFF) continue;
    mark = Math.min(65_000, mark + 1);
    const edge = spread(paint, at, mark, away, neck, grid);
    edges[mark] = edges[mark] || edge;
  }
  // Every room grows into the narrow places at the same pace, so in a gap the paint of one side meets the other's.
  const meets: number[] = [];
  grow(paint, grid, [true], Infinity, meets);
  return { paint, edges, meets };
}

/**
 * Lets the paint on through the narrow passages that are no gap in a line: a gap has a line's loose end at it, while the way
 * between two whole shapes, or between one and the page's edge, is part of the ground round them, and a thin waist part of its
 * shape. The smallest passage still holds a room that only lies in the middle of shapes, as between the petals of a flower,
 * unless the lines close it in altogether (`closed`). Whether the paint gets to the page's edge.
 */
function flowOn({ paint: { marks, found, count }, edges, meets }: Poured, away: Uint8Array, endNear: (at: number) => boolean, closed: boolean): boolean {
  const ways = new Map<number, Set<number>>();
  for (let i = 0; i < meets.length; i += 2) {
    const at = meets[i]!;
    const [one, other] = [marks[at]!, marks[meets[i + 1]!]!];
    if (ways.get(one)?.has(other)) continue;
    if (!closed && away[at]! < PASSAGE && !(edges[one] && edges[other])) continue;
    if (endNear(at)) continue;
    for (const [a, b] of [[one, other], [other, one]] as const) ways.set(a, (ways.get(a) ?? new Set()).add(b));
  }
  const joined = new Set([1]);
  for (const room of joined) for (const next of ways.get(room) ?? []) joined.add(next);
  if (joined.size > 1) for (let i = 0; i < count; i++) if (joined.has(marks[found[i]!]!)) marks[found[i]!] = 1;
  return [...joined].some((room) => edges[room]);
}
/** Half the narrowest passage the paint goes through into a room among shapes, in thirds of a square. */
const PASSAGE = GAPS[0]! * 3 - 2;

/** Whether a line ends near a place without meeting another line there, or an eraser may have opened one. */
function endNear(x: number, y: number, lines: readonly Line[]): boolean {
  return lines.some((line) => {
    const { tool, points: p, width } = line;
    if (tool === 'fill') return false;
    if (tool === 'eraser') return offLine(x, y, p) < NEAR + width / 2;
    const last = p.length - 2;
    return [0, last].some((i) => {
      const [ex, ey] = [p[i]!, p[i + 1]!];
      if (Math.hypot(ex - x, ey - y) > NEAR + width / 2) return false;
      // A shape drawn in one go ends where it began, or runs a little past it.
      if (Math.hypot(p[0]! - p[last]!, p[1]! - p[last + 1]!) <= width + CELL || crosses(ex, ey, i === 0, line)) return false;
      return !lines.some((other) => other !== line && other.tool !== 'fill' && other.tool !== 'eraser' && offLine(ex, ey, other.points) <= (width + other.width) / 2 + CELL);
    });
  });
}
/** How near a line's end is to a gap it belongs to, in page units. */
const NEAR = 40;

/** How far a place is from the line through these points. */
function offLine(x: number, y: number, p: readonly number[], from = 0, to = p.length - 2): number {
  let least = Infinity;
  for (let i = from; i < to; i += 2) {
    const [ax, ay, dx, dy] = [p[i]!, p[i + 1]!, p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!];
    const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, Math.hypot(ax + dx * along - x, ay + dy * along - y));
  }
  return least;
}

/** Whether a line comes back to its own end, seen from where it has first left it. */
function crosses(x: number, y: number, first: boolean, { points: p, width }: Line): boolean {
  const left = 2 * width + 4 * CELL;
  const step = first ? 2 : -2;
  let i = first ? 0 : p.length - 2;
  while (i >= 0 && i < p.length && Math.hypot(p[i]! - x, p[i + 1]! - y) <= left) i += step;
  if (i < 0 || i >= p.length) return false;
  return (first ? offLine(x, y, p, i) : offLine(x, y, p, 0, i)) <= width + CELL;
}

/** The nearest square to a touch, over open ones, that has this much room round it; -1 in a shape without. */
function roomNear({ walls, beside }: Grid, away: Uint8Array, from: number, wide: number): number {
  if (away[from]! >= wide) return from;
  const seen = new Set([from]);
  for (const at of seen) {
    for (const by of beside) {
      const to = at + by;
      if (walls[to] !== OPEN) continue;
      if (away[to]! >= wide) return to;
      seen.add(to);
    }
  }
  return -1;
}

/** The square nearest to a touch that no line is on; -1 where lines cover everything near. */
function openNear({ walls, across, down }: Grid, x: number, y: number): number {
  const [col, row] = [Math.max(1, Math.min(across - 2, Math.floor(x / CELL) + 1)), Math.max(1, Math.min(down, Math.floor(y / CELL) + 1))];
  let [best, far] = [-1, Infinity];
  for (let r = Math.max(1, row - REACH); r <= Math.min(down, row + REACH); r++) {
    for (let c = Math.max(1, col - REACH); c <= Math.min(across - 2, col + REACH); c++) {
      const off = Math.hypot(c - col, r - row);
      if (off < far && walls[r * across + c] === OPEN) [best, far] = [r * across + c, off];
    }
  }
  return best;
}
/** How far from the touch the paint may begin, in squares. */
const REACH = 12;

/**
 * The part of a page the paint can reach at all from a square, were every gap open: a small shape is worked out on its own
 * few squares rather than on the whole page's. Null where the paint gets to the page's edge.
 */
function partRound({ walls, across, beside }: Grid, from: number): { left: number; top: number; right: number; foot: number } | null {
  const seen = new Uint8Array(walls.length);
  const found = [from];
  seen[from] = 1;
  let [left, top, right, foot] = [across, walls.length, 0, 0];
  for (let i = 0; i < found.length; i++) {
    const at = found[i]!;
    const [col, row] = [at % across, Math.floor(at / across)];
    if (col < left) left = col;
    if (col > right) right = col;
    if (row < top) top = row;
    if (row > foot) foot = row;
    for (let k = 0; k < 4; k++) {
      const to = at + beside[k]!;
      if (walls[to] === OFF) return null;
      if (walls[to] !== OPEN || seen[to]) continue;
      seen[to] = 1;
      found.push(to);
    }
  }
  return { left, top, right, foot };
}

/**
 * The shape the paint fills from a touch at (x, y) on a sheet `length` long with these `lines` on it, as a closed run of
 * points in page units, or null where the touch is on lines alone. A shape with others standing in it leaves them out.
 */
export function fillFrom(x: number, y: number, lines: readonly Line[], length: number): number[] | null {
  const page = gridOf(PAPER_W / CELL, Math.ceil(length / CELL));
  layLines(page, lines);
  laySeams(page, lines);
  let from = openNear(page, x, y);
  if (from < 0) return null;
  let grid = page;
  let [left, top] = [0, 0];
  const part = partRound(page, from);
  if (part) {
    // With as much of the lines round it as the paint may go under.
    [left, top] = [Math.max(0, part.left - 1 - RIM), Math.max(0, part.top - 1 - RIM)];
    const [right, foot] = [Math.min(page.across - 2, part.right + RIM), Math.min(page.down, part.foot + RIM)];
    grid = gridOf(right - left, foot - top);
    for (let row = 1; row <= grid.down; row++) {
      const start = (row + top) * page.across + left + 1;
      grid.walls.set(page.walls.subarray(start, start + grid.across - 2), row * grid.across + 1);
    }
    from = (Math.floor(from / page.across) - top) * grid.across + (from % page.across) - left;
  }
  const away = awayFrom(grid);
  const gapAt = (at: number): boolean => endNear(((at % grid.across) - 0.5 + left) * CELL, (Math.floor(at / grid.across) - 0.5 + top) * CELL, lines);
  let ground: Paint | null = null;
  let held: Paint | null = null;
  for (const gap of GAPS) {
    const poured = pour(grid, away, from, gap);
    const { paint } = poured;
    if (!flowOn(poured, away, gapAt, part !== null)) held = paint;
    else if (gap === GROUND_GAP || !ground) ground = paint;
    if (held) break;
  }
  const paint = (held ?? ground)!;
  // Under the lines round it, to their middle.
  grow(paint, grid, [false, true, true, true], CREEP);
  holdOff(paint, grid);
  grow(paint, grid, [false, true, false, true]);
  return edgesOf(paint.marks, grid, (loop) => loop.map((v, i) => (i % 2 ? Math.min(length, (v + top) * CELL) : (v + left) * CELL)));
}
/** How far past a small shape's own squares its lines are looked at: more than the broadest is wide. */
const RIM = 34;

/** The edge of everything marked 1 as one closed run of points, its holes joined on. */
function edgesOf(marks: Uint16Array, { across, down }: Grid, units: (loop: readonly number[]) => number[]): number[] | null {
  const loops: number[][] = [];
  const ahead = [1, across, -1, -across];
  const onLeft = [-across, 0, -1, -across - 1];
  const onRight = [0, -1, -across - 1, -across];
  // Each square's upper left corner goes by the square's own number; each edge is walked once, going right, down, left or up with the paint on its right.
  const walked = new Set<number>();
  for (let start = across; start < across * (down + 1); start++) {
    if (marks[start] !== 1 || marks[start - across] === 1 || walked.has(start * 4)) continue;
    let [at, way] = [start, 0];
    const loop: number[] = [];
    for (;;) {
      const key = at * 4 + way;
      if (walked.has(key)) break;
      walked.add(key);
      loop.push((at % across) - 1, Math.floor(at / across) - 1);
      at += ahead[way]!;
      // What lies ahead to the left and to the right of the way decides the turn.
      if (marks[at + onLeft[way]!] === 1) way = (way + 3) % 4;
      else if (marks[at + onRight[way]!] !== 1) way = (way + 1) % 4;
    }
    if (loop.length >= 8) loops.push(loop);
  }
  const sized = loops.map((loop) => ({ loop, area: areaOf(loop) })).filter((one) => Math.abs(one.area) >= SPECK);
  const outer = sized.reduce<(typeof sized)[number] | null>((most, one) => (one.area > (most?.area ?? 0) ? one : most), null);
  if (!outer) return null;
  const holes = sized.filter((one) => one.area < 0);
  for (let tolerance = 2.1; ; tolerance *= 1.5) {
    const shape = joined(ring(units(outer.loop), tolerance), holes.map((hole) => ring(units(hole.loop), tolerance)));
    if (shape.length / 2 <= SHAPE_POINTS || tolerance > 40) return shape;
  }
}

/** What a closed run of points goes round: below nothing where it runs the other way, as a hole's edge does. */
function areaOf(loop: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < loop.length; i += 2) {
    const next = (i + 2) % loop.length;
    sum += loop[i]! * loop[next + 1]! - loop[next]! * loop[i + 1]!;
  }
  return sum / 2;
}
/** A closed run of points with those left out that lie within `tolerance` of the line between the ones kept. */
function ring(p: readonly number[], tolerance: number): number[] {
  const count = p.length / 2;
  // Begun at the point farthest from the first, so that the two ends are real corners.
  let [far, at] = [0, 0];
  for (let i = 1; i < count; i++) {
    const off = Math.hypot(p[i * 2]! - p[0]!, p[i * 2 + 1]! - p[1]!);
    if (off > far) [far, at] = [off, i];
  }
  const keep = new Uint8Array(count + 1);
  keep[0] = keep[at] = 1;
  const spans: [number, number][] = [
    [0, at],
    [at, count],
  ];
  const get = (i: number): [number, number] => [p[(i % count) * 2]!, p[(i % count) * 2 + 1]!];
  while (spans.length) {
    const [a, b] = spans.pop()!;
    const [[ax, ay], [bx, by]] = [get(a), get(b)];
    const long = Math.hypot(bx - ax, by - ay);
    let [most, mid] = [tolerance, -1];
    for (let i = a + 1; i < b; i++) {
      const [x, y] = get(i);
      const off = long === 0 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long;
      if (off > most) [most, mid] = [off, i];
    }
    if (mid < 0) continue;
    keep[mid] = 1;
    spans.push([a, mid], [mid, b]);
  }
  const out: number[] = [];
  for (let i = 0; i < count; i++) if (keep[i]) out.push(p[i * 2]!, p[i * 2 + 1]!);
  return out;
}

/**
 * A shape and the holes in it as one run of points: out to each hole from the nearest point, round it and back the same
 * way. The way there and back cancel out as it is painted, and a hole, which runs the other way round, stays bare.
 */
function joined(outer: readonly number[], holes: readonly (readonly number[])[]): number[] {
  let shape = [...outer];
  for (const hole of holes) {
    if (hole.length < 6) continue;
    let [from, to, least] = [0, 0, Infinity];
    for (let i = 0; i < shape.length; i += 2) {
      for (let k = 0; k < hole.length; k += 2) {
        const off = (shape[i]! - hole[k]!) ** 2 + (shape[i + 1]! - hole[k + 1]!) ** 2;
        if (off < least) [from, to, least] = [i, k, off];
      }
    }
    shape = [...shape.slice(0, from + 2), ...hole.slice(to), ...hole.slice(0, to + 2), ...shape.slice(from)];
  }
  return shape;
}

/**
 * A drawing without what cannot be seen any more: paint with other paint poured all over it, what an eraser took away to the
 * last, and erasers with nothing left under them. So a drawing worked on for long stays as light as it looks, and what somebody
 * rubbed out is gone from it.
 */
export function tidied<S extends Line>(strokes: readonly S[], length: number): readonly S[] {
  const page = gridOf(PAPER_W / CELL, Math.ceil(length / CELL));
  const squares = (line: Line, visit: (at: number) => void): void => (line.tool === 'fill' ? eachSquare(line.points, page, visit) : eachAlong(line, page, visit));
  const gone = new Set<S>();
  strokes.forEach((stroke, i) => {
    if (stroke.tool === 'eraser') return;
    const box = boxOf(stroke);
    const over = strokes.slice(i + 1).filter((one) => (one.tool === 'eraser' ? sameHand(one, stroke) : stroke.tool === 'fill' && one.tool === 'fill') && meet(box, boxOf(one)));
    if (over.length === 0) return;
    const shown = new Set<number>();
    squares(stroke, (at) => shown.add(at));
    for (const one of over) if (shown.size > SPECK) squares(one, (at) => shown.delete(at));
    if (shown.size <= SPECK) gone.add(stroke);
  });
  const left: (Pick<Line, 'hand'> & { box: InkBox })[] = [];
  for (const stroke of strokes) {
    if (gone.has(stroke)) continue;
    const box = boxOf(stroke);
    if (stroke.tool !== 'eraser') left.push({ hand: stroke.hand, box });
    else if (!left.some((one) => sameHand(one, stroke) && meet(box, one.box))) gone.add(stroke);
  }
  return gone.size > 0 ? strokes.filter((stroke) => !gone.has(stroke)) : strokes;
}

/** The topmost broad line a touch at (x, y) is on, by its place among the lines; -1 for none. */
export function broadLineAt(x: number, y: number, lines: readonly Line[]): number {
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (line.tool === 'fill' || line.tool === 'eraser' || line.width < BROAD) continue;
    const walk = walkLine(line.points, line.press, line.width / 3);
    for (let k = 0; k < walk.length; k += 3) if (Math.hypot(walk[k]! - x, walk[k + 1]! - y) <= (walk[k + 2]! * line.width) / 2) return i;
  }
  return -1;
}

/** Whether a filled shape has the spot (x, y) in it. */
export function inShape(x: number, y: number, p: readonly number[]): boolean {
  let winds = 0;
  for (let i = 0; i < p.length; i += 2) {
    const next = (i + 2) % p.length;
    const [ax, ay, bx, by] = [p[i]!, p[i + 1]!, p[next]!, p[next + 1]!];
    if (ay <= y === by <= y) continue;
    const side = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
    if (ay <= y && side > 0) winds += 1;
    else if (ay > y && side < 0) winds -= 1;
  }
  return winds !== 0;
}
