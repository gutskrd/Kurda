/**
 * The line under a finger, taken on at each touch. Laying the whole line down anew costs more the longer it gets, until
 * the paint trails behind the finger: here what is laid stays laid, in paths of the phone's own, and only its newest bit
 * is worked out. Its shape is the one the finished line gets (shared ink.ts). All of this runs on the phone's own thread.
 */
import { Skia, type SkCanvas, type SkPath, type SkPathBuilder } from '@shopify/react-native-skia';
import { drawBristles, drawPartings, edgesFrom, edgesOn, pressAt, roundAt, stepOf, walkOn, type Edges, type InkPass, type InkStroke } from '@kurda/shared';
import { paintLine, type Coat } from './ink';

/** What a brush leaves along the whole of its line: where its bristles parted, and a lighter and a deeper shade. */
type Kind = 'partings' | 'light' | 'deep';
interface Marks {
  path: SkPath;
  /** How many steps the walk had when they were laid. */
  steps: number;
}

export interface Growing {
  /** The line through its points up to its last step, which goes straight to the finger, and how many of them it is through. */
  line: SkPathBuilder;
  through: number;
  /** The walk along it as far, for a tool with a shape of its own. */
  walk: number[];
  walked: number;
  /** The edges of that shape, but for the last step of the walk, and the way it set out. */
  edges: Edges | null;
  from: number;
  /** One edge as it is laid, and the other in pieces, each laid backwards; what makes no piece yet waits in `edges`. */
  left: SkPathBuilder;
  right: SkPath[];
  marks: Partial<Record<Kind, Marks>>;
}

export function startGrowing(): Growing {
  'worklet';
  return { line: Skia.PathBuilder.Make(), through: 0, walk: [], walked: 0, edges: null, from: 0, left: Skia.PathBuilder.Make(), right: [], marks: {} };
}

/** So many numbers of the far edge make a piece. */
const PIECE = 128;
/** A walk up to so many steps has its marks laid anew at each touch; a longer one once it has grown by this share, one kind at a touch. */
const SHORT = 120;
const GROWN = 1.05;

const along = (to: SkPathBuilder, p: readonly number[]): void => {
  'worklet';
  for (let i = 0; i < p.length; i += 2) to.lineTo(p[i]!, p[i + 1]!);
};
const back = (to: SkPathBuilder, p: readonly number[]): void => {
  'worklet';
  for (let i = p.length - 2; i >= 0; i -= 2) to.lineTo(p[i]!, p[i + 1]!);
};

/** The line through the points, as `drawPass` lays it. */
function lineThrough(grown: Growing, p: readonly number[], count: number): SkPath {
  'worklet';
  const { line } = grown;
  if (grown.through === 0) {
    line.moveTo(p[0]!, p[1]!);
    grown.through = 1;
  }
  for (; grown.through < count - 1; grown.through++) {
    const i = grown.through * 2;
    line.quadTo(p[i]!, p[i + 1]!, (p[i]! + p[i + 2]!) / 2, (p[i + 1]! + p[i + 3]!) / 2);
  }
  return Skia.PathBuilder.Make()
    .addPath(line.build())
    .lineTo(p[count * 2 - 2]!, p[count * 2 - 1]!)
    .build();
}

/** Takes the walk on through every point but the last, and the edges as far as the way they go is known. */
function walkFurther(grown: Growing, pass: InkPass, p: readonly number[], press: string | undefined, count: number): void {
  'worklet';
  const { walk, left, right } = grown;
  if (grown.walked === 0) {
    walk.push(p[0]!, p[1]!, press === undefined ? 1 : pressAt(press, 0));
    grown.walked = 1;
  }
  for (; grown.walked < count - 1; grown.walked++) walkOn(walk, p, press, grown.walked, stepOf(pass));
  const known = walk.length / 3 - 1;
  if (known < 1) return;
  if (!grown.edges) {
    grown.edges = edgesFrom(walk);
    grown.from = grown.edges.way;
  }
  const { edges } = grown;
  const begins = edges.steps === 0;
  edgesOn(edges, pass, walk, known);
  if (begins) left.moveTo(edges.left[0]!, edges.left[1]!);
  along(left, begins ? edges.left.slice(2) : edges.left);
  edges.left = [];
  if (edges.right.length < PIECE) return;
  const piece = Skia.PathBuilder.Make();
  piece.moveTo(edges.right[edges.right.length - 2]!, edges.right[edges.right.length - 1]!);
  back(piece, edges.right.slice(0, -2));
  right.push(piece.build());
  edges.right = [];
}

/** Lays a brush's marks anew where they are due. They lie by the length of the line, so they move on as it grows. */
function markAgain({ walk, marks }: Growing, width: number): void {
  'worklet';
  const steps = walk.length / 3;
  const short = steps <= SHORT;
  const kinds: Kind[] = ['partings', 'deep', 'light'];
  const due = kinds.filter((kind) => steps > (marks[kind]?.steps ?? 0) * (short ? 1 : GROWN));
  const oldest = due.reduce((least, kind) => Math.min(least, marks[kind]?.steps ?? 0), steps);
  const first = due.find((kind) => (marks[kind]?.steps ?? 0) === oldest);
  for (const kind of short ? due : due.filter((one) => one === first)) {
    const path = Skia.PathBuilder.Make();
    if (kind === 'partings') drawPartings(path, walk, width);
    else drawBristles(path, walk, width, kind);
    marks[kind] = { path: path.build(), steps };
  }
}

/** The shape of a brush's or a felt tip's line, all the way round, as `drawPass` lays it. */
function shapeOf(grown: Growing, pass: InkPass, p: readonly number[], press: string | undefined, count: number): SkPath {
  'worklet';
  const { walk, edges, left, right, marks } = grown;
  const certain = walk.length;
  walkOn(walk, p, press, count - 1, stepOf(pass));
  const steps = walk.length / 3;
  const rest = edgesFrom(walk);
  const from = edges ? grown.from : rest.way;
  if (edges) {
    rest.steps = edges.steps;
    rest.way = edges.way;
    rest.run = edges.run;
  }
  edgesOn(rest, pass, walk, steps);
  const shape = Skia.PathBuilder.Make();
  if (edges) shape.addPath(left.build());
  else shape.moveTo(rest.left[0]!, rest.left[1]!);
  along(shape, edges ? rest.left : rest.left.slice(2));
  along(shape, roundAt(pass, walk, steps - 1, rest.way + Math.PI / 2));
  back(shape, rest.right);
  if (edges) back(shape, edges.right);
  for (let i = right.length - 1; i >= 0; i--) shape.addPath(right[i]!, undefined, true);
  along(shape, roundAt(pass, walk, 0, from - Math.PI / 2));
  shape.close();
  if (marks.partings) shape.addPath(marks.partings.path);
  walk.length = certain;
  return shape.build();
}

/** Lays a line down as far as it has come, every coat of it. */
export function paintGrowing(canvas: SkCanvas, coats: readonly Coat[], grown: Growing, stroke: InkStroke): void {
  'worklet';
  const { points, press } = stroke;
  const count = Math.floor(points.length / 2);
  if (count < 2) {
    paintLine(canvas, coats, stroke);
    return;
  }
  let line: SkPath | null = null;
  for (const { pass, paint } of coats) {
    if (pass.shape === 'line') {
      line = line ?? lineThrough(grown, points, count);
      canvas.drawPath(line, paint);
    } else if (pass.shape === 'bristles') {
      const marks = grown.marks[pass.shade ?? 'deep'];
      if (marks) canvas.drawPath(marks.path, paint);
    } else {
      const pressed = pass.shape === 'felt' ? undefined : press;
      walkFurther(grown, pass, points, pressed, count);
      if (pass.shape === 'ribbon') markAgain(grown, pass.width);
      canvas.drawPath(shapeOf(grown, pass, points, pressed, count), paint);
    }
  }
}
