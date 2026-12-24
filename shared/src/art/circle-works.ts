/**
 * What a circle builds (circle-works.ts), drawn part by part in the order it is built, so a work can be shown at any
 * point: the first stone of a spring, a bridge with its arch closed but its road not laid, a loom with half a kilim on
 * it. Each stands on one square of the garden, seen at the garden's own slant, and the garden's picture of the finished
 * thing is painted from this drawing (scripts/generate-garden-art.mjs). Flat planes: a lit left, a shaded right and a
 * light top.
 */
import { isCircleWork, type CircleWorkKey } from '../circle-works.js';
import { CANVAS, checkSize, escapeXml, mix, n, n2, prefixFor, seeded, tint, type Pt } from './svg.js';
import { ellipsePath } from './valley.js';
import { night } from './word-pictures.js';

/** Canvas units to a unit of the garden's scene, and where the middle of the square lies. */
export const WORK_SCALE = 2.2;
export const WORK_FOOT: Pt = [60, 84];
/** The window the works are seen through: room for the tallest above and the meadow's edge below. */
export const WORK_VIEW = { x: -8, y: -22, side: 136 };
/** Half a square's width and height in the garden's scene. */
const HW = 21;
const HH = 11;

/** A colour seen from three sides: light on top, lit on the left, shaded on the right. */
interface Tone {
  top: string;
  left: string;
  right: string;
}
const tone = (hex: string): Tone => ({ top: tint(hex, 0.34), left: hex, right: tint(mix(hex, '#3d3550', 0.22), -0.08) });

const STONE = tone('#cfc3a8');
const STONES = ['#d6cbb1', '#c8bb9e', '#ddd2ba', '#c0b294', '#d1c2a2'];
const MORTAR: Tone = { top: '#b5a88b', left: '#a3967a', right: '#857a66' };
const WOOD = tone('#b27a45');
const DARKWOOD = tone('#8d5b32');
const MUD = tone('#d9a66d');
const WATER = '#6fc3dc';
const WATER_LIGHT = '#c6ecf4';
const RED = '#c8372f';
const DEEP = '#7c1f22';
const CREAM = '#f6ead0';
const INDIGO = '#2f4f86';
const LEAF = { deep: '#2f6b40', shade: '#417f45', face: '#69a94a', light: '#a3cd5c' };

/** Where a point of the square lies on the canvas: x down to the right, y down to the left, each -0.5 to 0.5, z up. */
const at = (x: number, y: number, z = 0): Pt => [WORK_FOOT[0] + (x - y) * HW * WORK_SCALE, WORK_FOOT[1] + ((x + y) * HH - z) * WORK_SCALE];

type Rand = () => number;

/** A pointed leaf growing from a point: which way it turns, how long and how wide it is. */
function leafPath(x: number, y: number, turn: number, long: number, wide: number): string {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [mx, my] = [x + c * long * 0.42, y + s * long * 0.42];
  return `M${n(x)} ${n(y)}Q${n(mx - s * wide)} ${n(my + c * wide)} ${n(x + c * long)} ${n(y + s * long)}Q${n(mx + s * wide)} ${n(my - c * wide)} ${n(x)} ${n(y)}Z`;
}

interface Part {
  svg: string;
  /** what is only seen while nothing stands on it */
  top: string;
  over: number;
  covers: boolean;
  /** a help in building: once that many parts stand it is taken away, and what it hid is seen instead */
  until: number;
  behind: string;
}

/** Draws parts in the order they are built; `over` lifts what stands in front of parts still to come. */
class Site {
  readonly parts: Part[] = [];
  private out = '';
  private topped = '';

  constructor(
    private readonly dark: boolean,
    readonly random: Rand,
  ) {}

  /** One part; one laid square on the part before it `covers` that part's top, which then need not be drawn. */
  part(draw: () => void, over = 0, covers = false): void {
    this.out = '';
    this.topped = '';
    draw();
    this.parts.push({ svg: this.out, top: this.topped, over, covers, until: Infinity, behind: '' });
  }

  /** A part that only helps in building: gone once `until` parts stand, with what it hid in its place. */
  help(draw: () => void, until: number, behind: () => void): void {
    this.part(behind);
    const hidden = this.out;
    this.out = '';
    draw();
    this.parts[this.parts.length - 1] = { svg: this.out, top: '', over: 0, covers: false, until, behind: hidden };
  }

  c(hex: string): string {
    return this.dark ? night(hex) : hex;
  }

  path(d: string, hex: string, opacity = 1): void {
    this.out += `<path d="${d}" fill="${this.c(hex)}"${opacity < 1 ? ` fill-opacity="${n2(opacity)}"` : ''}/>`;
  }

  /** A flat form through points, its corners a little rounded by a line of its own colour. */
  poly(points: readonly Pt[], hex: string, round = 1.2, opacity = 1): void {
    const d = `M${points.map((p) => `${n(p[0])} ${n(p[1])}`).join('L')}Z`;
    const see = opacity < 1 ? ` opacity="${n2(opacity)}"` : '';
    this.out += `<path d="${d}" fill="${this.c(hex)}" stroke="${this.c(hex)}" stroke-width="${n(round)}" stroke-linejoin="round"${see}/>`;
  }

  line(points: readonly Pt[], hex: string, width: number, opacity = 1): void {
    const d = `M${points.map((p) => `${n(p[0])} ${n(p[1])}`).join('L')}`;
    this.out += `<path d="${d}" fill="none" stroke="${this.c(hex)}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"${opacity < 1 ? ` stroke-opacity="${n2(opacity)}"` : ''}/>`;
  }

  oval(p: Pt, rx: number, ry: number, hex: string, opacity = 1): void {
    this.path(ellipsePath(p[0], p[1], rx, ry), hex, opacity);
  }

  /** A box square to the garden, its three sides in sight. */
  box([x0, x1]: Pt, [y0, y1]: Pt, [z0, z1]: Pt, t: Tone, round = 1.2): void {
    this.poly([at(x1, y0, z1), at(x1, y1, z1), at(x1, y1, z0), at(x1, y0, z0)], t.right, round);
    this.poly([at(x0, y1, z1), at(x1, y1, z1), at(x1, y1, z0), at(x0, y1, z0)], t.left, round);
    this.poly([at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1)], t.top, round);
  }

  /** One course of a wall of field stones: each stone its own shade, set a little apart so the joints show. */
  course([x0, x1]: Pt, [y0, y1]: Pt, [z0, z1]: Pt, shades: readonly string[] = STONES, joints: Tone = MORTAR, long = 0.17): void {
    this.box([x0, x1], [y0, y1], [z0, z1], joints, 0.4);
    const pick = (): string => shades[Math.floor(this.random() * shades.length)]!;
    const run = (from: number, to: number, face: (a: number, b: number, hex: string) => void): void => {
      let a = from;
      while (a < to - 0.02) {
        let b = a + long * (0.75 + this.random() * 0.6);
        if (to - b < long * 0.5) b = to;
        face(a + 0.008, b - 0.008, pick());
        a = b;
      }
    };
    const [lo, hi] = [z0 + 0.25, z1 - 0.2];
    run(y0, y1, (a, b, hex) => this.poly([at(x1, a, hi), at(x1, b, hi), at(x1, b, lo), at(x1, a, lo)], tone(hex).right, 1.1));
    run(x0, x1, (a, b, hex) => this.poly([at(a, y1, hi), at(b, y1, hi), at(b, y1, lo), at(a, y1, lo)], hex, 1.1));
    const sides = this.out;
    this.out = '';
    if (x1 - x0 >= y1 - y0) run(x0, x1, (a, b, hex) => this.poly([at(a, y0 + 0.01, z1), at(b, y0 + 0.01, z1), at(b, y1 - 0.01, z1), at(a, y1 - 0.01, z1)], tone(hex).top, 0.9));
    else run(y0, y1, (a, b, hex) => this.poly([at(x0 + 0.01, a, z1), at(x1 - 0.01, a, z1), at(x1 - 0.01, b, z1), at(x0 + 0.01, b, z1)], tone(hex).top, 0.9));
    this.topped += this.out;
    this.out = sides;
  }

  /** A bough of leaves: a dark mass edged with pointed leaves, and lit ones lying every way over it, the brightest toward the light. */
  leaves(p: Pt, r: number, flat = 0.72): void {
    const long = Math.max(3, r * 0.5);
    let edge = ellipsePath(p[0], p[1], r * 0.84, r * 0.84 * flat);
    for (let i = 0; i < 9; i++) {
      const a = ((i + this.random() * 0.6) / 9) * Math.PI * 2;
      edge += leafPath(p[0] + Math.cos(a) * r * 0.66, p[1] + Math.sin(a) * r * 0.66 * flat, a + (this.random() - 0.5) * 1.3, long, long * 0.52);
    }
    this.path(edge, LEAF.shade);
    const lying = (count: number, cx: number, cy: number, spread: number, size: number): string => {
      let d = '';
      for (let i = 0; i < count; i++) {
        const a = ((i + this.random() * 0.7) / count) * Math.PI * 2;
        const k = spread * (0.35 + this.random() * 0.65);
        d += leafPath(p[0] + cx + Math.cos(a) * k, p[1] + cy + Math.sin(a) * k * flat, this.random() * Math.PI * 2, size, size * 0.52);
      }
      return d;
    };
    this.path(ellipsePath(p[0] - r * 0.14, p[1] - r * 0.14, r * 0.46, r * 0.46 * flat) + lying(8, -r * 0.1, -r * 0.1, r * 0.56, long), LEAF.face);
    this.path(lying(4, -r * 0.24, -r * 0.22, r * 0.4, long * 0.9), LEAF.light);
  }

  /** A bush rooted at `foot`, `half` wide each way and `high`; its flowers sit among its leaves, at shares of its width and height. */
  bush(foot: Pt, half: number, high: number, flowers: ReadonlyArray<readonly [number, number]>, hex: string): void {
    const [x, y] = foot;
    const spot = (u: number, v: number): Pt => [x + u * half * Math.sqrt(Math.max(0, 1 - v * v * 0.7)), y - v * high];
    const row = (v: number, count: number, from: number, to: number, long: number): string => {
      let d = '';
      for (let i = 0; i < count; i++) {
        const u = from + ((to - from) * (i + 0.2 + this.random() * 0.6)) / count;
        const q = spot(u, v);
        d += leafPath(q[0], q[1], -Math.PI / 2 + u * 1.3 + (this.random() - 0.5) * 0.9, long, long * 0.5);
      }
      return d;
    };
    this.oval([x, y + 0.6], half * 1.06, half * 0.3, LEAF.deep, 0.35);
    const mound = `M${n(x - half)} ${n(y)}C${n(x - half)} ${n(y - high * 0.66)} ${n(x - half * 0.56)} ${n(y - high)} ${n(x)} ${n(y - high)}C${n(x + half * 0.56)} ${n(y - high)} ${n(x + half)} ${n(y - high * 0.66)} ${n(x + half)} ${n(y)}Q${n(x)} ${n(y + half * 0.34)} ${n(x - half)} ${n(y)}Z`;
    const long = half * 0.5;
    // leaves hang over its foot, so it meets the grass without an edge
    let skirt = '';
    for (const u of [-1, -0.72, -0.4, -0.06, 0.3, 0.64, 0.98])
      skirt += leafPath(x + u * half * 0.92, y - high * 0.1, Math.PI / 2 - u * 1.25 + (this.random() - 0.5) * 0.3, long * 0.86, long * 0.4);
    this.path(mound + skirt + row(0.14, 4, -1, 1, long) + row(0.5, 5, -1, 1, long) + row(0.8, 5, -0.96, 0.96, long), LEAF.shade);
    this.path(row(0.04, 4, -0.76, 0.6, long) + row(0.32, 4, -0.82, 0.62, long) + row(0.6, 4, -0.84, 0.56, long), LEAF.face);
    this.path(row(0.3, 2, -0.76, 0, long * 0.86) + row(0.58, 3, -0.74, 0.2, long * 0.86), LEAF.light);
    for (const [u, v] of flowers) this.bloom(spot(u, v), 2, hex);
  }

  /** A climber rooted where its stem begins, its leaves in pairs all the way up; `flowers` are the pairs one opens over. */
  climber(stem: readonly Pt[], pairs: number, long: number, flowers: readonly number[] = [], hex = ''): void {
    const on = (share: number): { p: Pt; way: number } => {
      const k = Math.min(share * (stem.length - 1), stem.length - 1.001);
      const [a, b] = [stem[Math.floor(k)]!, stem[Math.floor(k) + 1]!];
      const f = k - Math.floor(k);
      return { p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], way: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    };
    this.line(stem, '#7a5a36', long * 0.3);
    const [dark, lit, bright] = ['', '', ''].map(() => [] as string[]) as [string[], string[], string[]];
    for (let i = 0; i < pairs; i++) {
      const { p, way } = on((i + 0.35) / pairs);
      const size = long * (1.12 - (0.4 * i) / pairs);
      for (const side of [-1, 1]) {
        const turn = way + side * (0.95 + this.random() * 0.35);
        dark.push(leafPath(p[0], p[1] + 0.7, turn + side * 0.5, size, size * 0.42));
        lit.push(leafPath(p[0], p[1], turn, size, size * 0.4));
      }
      if (i % 2 === 0) bright.push(leafPath(p[0], p[1] - 0.3, way - 0.35, size * 0.8, size * 0.32));
    }
    this.path(dark.join(''), LEAF.shade);
    this.path(lit.join(''), LEAF.face);
    this.path(bright.join(''), LEAF.light);
    for (const i of flowers) this.bloom(on((i + 0.35) / pairs).p, long * 0.4, hex, '#f9d86a');
  }

  /** A small flower: petals round a warm heart. */
  bloom(p: Pt, r: number, hex: string, heart = '#f3b431'): void {
    let d = '';
    for (let i = 0; i < 5; i++) d += ellipsePath(p[0] + Math.cos(i * 1.2566 - 1.57) * r * 0.62, p[1] + Math.sin(i * 1.2566 - 1.57) * r * 0.58, r * 0.5, r * 0.48);
    this.path(d, hex);
    this.oval(p, r * 0.34, r * 0.32, heart);
  }

  /** A flower growing from the ground on its own stem, with a leaf. */
  flower(foot: Pt, high: number, hex: string): void {
    const top: Pt = [foot[0] + 0.8, foot[1] - high];
    this.line([foot, [foot[0] + 0.1, foot[1] - high * 0.5], top], LEAF.shade, 1.1);
    this.path(leafPath(foot[0], foot[1] - 0.6, -2.5, 3.8, 1.7) + leafPath(foot[0], foot[1] - 0.8, -0.6, 3.6, 1.6), LEAF.face);
    this.bloom(top, 2.2, hex);
  }

  /** A tuft of grass at the foot of something. */
  tuft(p: Pt, s = 1): void {
    for (const [dx, h] of [[-2.4, 4], [0, 6], [2.4, 4.4]] as const) {
      this.line([[p[0] + dx * 0.4 * s, p[1]], [p[0] + dx * s, p[1] - h * s]], h > 5 ? LEAF.light : LEAF.face, 1.5 * s);
    }
  }
}

/** Points of an arch from one foot over the crown to the other, on the lit face at `y`: `half` wide each way, `rise` high. */
function arch(cx: number, y: number, z: number, half: number, rise: number, steps = 14): Pt[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = Math.PI - (i / steps) * Math.PI;
    return at(cx + Math.cos(a) * half, y, z + Math.sin(a) * rise);
  });
}

const WORKS: Record<CircleWorkKey, (s: Site) => void> = {
  // A village spring: a wall of field stones with an arched niche, water running from its mouth into a trough.
  kani: (s) => {
    const [y0, y1] = [-0.4, -0.2];
    s.part(() => s.box([-0.44, 0.44], [-0.44, 0.44], [0, 1.4], STONE));
    s.part(() => {
      for (const [x, y] of [[-0.2, 0.24], [0.2, 0.3], [0.02, 0.36], [0.36, 0.1], [-0.34, 0.06]] as const)
        s.poly([at(x - 0.1, y - 0.06, 1.4), at(x + 0.09, y - 0.07, 1.4), at(x + 0.1, y + 0.05, 1.4), at(x - 0.08, y + 0.07, 1.4)], '#c9bd9f', 2);
    });
    for (let i = 0; i < 5; i++) {
      const z = 1.4 + i * 4.6;
      s.part(() => s.course([-0.4, 0.4], [y0, y1], [z, z + 4.6]), 0, i > 0);
    }
    s.part(() => {
      s.poly([...arch(0, y1, 9, 0.23, 10), at(0.23, y1, 1.6), at(-0.23, y1, 1.6)], '#e6dcc4', 2.4);
      s.poly([...arch(0, y1, 9, 0.17, 7.4), at(0.17, y1, 1.6), at(-0.17, y1, 1.6)], '#6f6656', 0.8);
      s.poly([...arch(0.02, y1, 8.6, 0.14, 6.4), at(0.16, y1, 1.6), at(-0.12, y1, 1.6)], '#575044', 0.6);
    });
    s.part(() => s.box([-0.43, 0.43], [y0 - 0.03, y1 + 0.03], [24.4, 27], tone('#e3d8bf')));
    s.part(() => {
      s.poly([at(0.26, y0, 27), at(0.26, y1, 27), at(0, y1, 35), at(0, y0, 35)], '#f0e7d3', 1.4);
      s.poly([at(-0.26, y1, 27), at(0.26, y1, 27), at(0, y1, 35)], '#dccfb2', 1.4);
      const c = at(0, y1, 29.8);
      s.oval(c, 3.6, 4.1, '#c8372f');
      s.oval(c, 1.8, 2.1, '#f4c44c');
    });
    s.part(() => {
      s.box([-0.3, 0.3], [-0.16, 0.2], [1.4, 8.4], tone('#cdbf9f'));
      s.poly([at(-0.24, -0.11, 8.4), at(0.24, -0.11, 8.4), at(0.24, 0.14, 8.4), at(-0.24, 0.14, 8.4)], '#8b7f69', 1);
    });
    s.part(() => {
      s.box([-0.035, 0.035], [y1 - 0.02, -0.08], [11.6, 13.4], tone('#a8743c'));
    });
    s.part(() => {
      s.poly([at(-0.23, -0.1, 7.6), at(0.23, -0.1, 7.6), at(0.23, 0.13, 7.6), at(-0.23, 0.13, 7.6)], WATER, 1);
      s.poly([at(-0.18, -0.05, 7.6), at(-0.02, -0.05, 7.6), at(-0.05, 0, 7.6), at(-0.17, 0, 7.6)], WATER_LIGHT, 1, 0.8);
      s.line([at(0, -0.08, 12.3), at(0, -0.045, 11), at(0, -0.03, 7.8)], WATER_LIGHT, 3.4);
      s.line([at(0, -0.075, 12.1), at(0, -0.04, 10.6), at(0, -0.03, 8)], '#ffffff', 1.2, 0.9);
      s.oval(at(0, -0.02, 7.6), 5.4, 2.4, WATER_LIGHT, 0.9);
    });
    s.part(() => {
      const foot = at(0.34, 0.34, 1.4);
      s.oval([foot[0], foot[1]], 5.2, 2.6, '#8d4a22');
      s.path(`M${n(foot[0] - 5.2)} ${n(foot[1])}C${n(foot[0] - 8.4)} ${n(foot[1] - 7)} ${n(foot[0] - 4)} ${n(foot[1] - 11)} ${n(foot[0] - 2.6)} ${n(foot[1] - 14)}H${n(foot[0] + 2.6)}C${n(foot[0] + 4)} ${n(foot[1] - 11)} ${n(foot[0] + 8.4)} ${n(foot[1] - 7)} ${n(foot[0] + 5.2)} ${n(foot[1])}Z`, '#c9743a');
      s.path(`M${n(foot[0] - 5.2)} ${n(foot[1])}C${n(foot[0] - 8.4)} ${n(foot[1] - 7)} ${n(foot[0] - 4)} ${n(foot[1] - 11)} ${n(foot[0] - 2.6)} ${n(foot[1] - 14)}H${n(foot[0] - 0.4)}C${n(foot[0] - 1.4)} ${n(foot[1] - 10)} ${n(foot[0] - 3.4)} ${n(foot[1] - 6)} ${n(foot[0] - 1.4)} ${n(foot[1] + 1.4)}Z`, '#e59a5a');
      s.oval([foot[0], foot[1] - 14], 3.8, 1.6, '#f0b67c');
      s.oval([foot[0], foot[1] - 14], 2.4, 0.9, '#7a3c1a');
      s.line([[foot[0] + 3.4, foot[1] - 13], [foot[0] + 8.2, foot[1] - 10.4], [foot[0] + 6.6, foot[1] - 5.6]], '#a4562a', 1.8);
    });
    s.part(() => {
      const wall = (y: number, z: number): Pt => at(0.4, y, z);
      s.climber([wall(-0.36, 1.4), wall(-0.35, 6), wall(-0.38, 11), wall(-0.35, 14.5)], 6, 5);
      s.climber([wall(-0.25, 1.4), wall(-0.28, 6), wall(-0.24, 11), wall(-0.29, 16), wall(-0.25, 21)], 9, 5.6, [2, 5, 7], '#fbf6ec');
      s.tuft(at(-0.3, 0.49), 0.9);
      s.tuft(at(0.49, -0.02), 0.9);
    });
  },

  // A bridge with one arch over a stream, as the old stone bridges stand: the arch closed first, then the road that climbs
  // over it from the grass on one side to the grass on the other.
  pir: (s) => {
    const [y0, y1] = [-0.17, 0.17];
    const [half, rise] = [0.26, 7.6];
    const top = (x: number): number => 0.5 + 11 * Math.cos((Math.min(1, Math.abs(x) / 0.52) * Math.PI) / 2) ** 1.1;
    const crown = (x: number, y: number, more = 0): Pt => at(x, y, top(x) + more);
    s.part(() => {
      s.poly([at(-0.2, -0.5), at(0.2, -0.5), at(0.24, 0.5), at(-0.24, 0.5)], '#58aecb', 2);
      s.poly([at(-0.16, -0.5), at(0.16, -0.5), at(0.18, 0.5), at(-0.18, 0.5)], WATER, 1);
      for (const [x, y, l] of [[-0.08, 0.38, 0.12], [0.06, 0.28, 0.1], [-0.02, 0.46, 0.08], [0.05, -0.4, 0.1]] as const) s.line([at(x, y), at(x + l, y)], WATER_LIGHT, 1.6);
    });
    s.part(() => {
      for (const [x, y, r] of [[-0.28, 0.42, 3.4], [0.28, 0.4, 3], [-0.25, -0.44, 2.8], [0.26, -0.42, 3]] as const) {
        const p = at(x, y);
        s.oval([p[0], p[1]], r * 1.25, r * 0.86, '#b3a78c');
        s.oval([p[0] - r * 0.24, p[1] - r * 0.24], r * 0.86, r * 0.52, '#dbd0b7');
      }
    });
    s.part(() => s.course([-0.41, -0.26], [y0, y1], [0, 3]));
    s.part(() => s.course([0.26, 0.41], [y0, y1], [0, 3]));
    // An arch stands only once it is closed, so it is laid over a frame of wood, which is taken out when it holds itself.
    const bow = (a: number, y: number, k = 1): Pt => at(-Math.cos(a) * half * k, y, 1 + Math.sin(a) * rise * k);
    const span = (a: number, b: number, y: number, k: number): Pt[] => Array.from({ length: 9 }, (_, i) => bow(a + ((b - a) * i) / 8, y, k));
    /** From this angle on the vault shows the viewer its back, and before it its underside. */
    const TURN = Math.PI * 0.36;
    const across = (a: number, b: number, k: number): Pt[] => [...span(a, b, y1, k), ...span(a, b, y0, k).reverse()];
    s.help(() => {
      for (const y of [y0 + 0.04, y1 - 0.04]) {
        for (const x of [-0.13, 0, 0.13]) s.line([at(x, y, 0.4), at(x, y, 1 + rise * 0.9 * Math.sqrt(1 - (x / half) ** 2))], DARKWOOD.left, 2.6);
        s.line([at(-half + 0.02, y, 2.4), at(half - 0.02, y, 2.4)], WOOD.left, 2.6);
      }
      s.poly(across(TURN * 0.9, Math.PI, 0.98), '#c98d52', 0.8);
      for (let i = 4; i < 12; i++) s.line([bow((i / 12) * Math.PI, y1, 0.98), bow((i / 12) * Math.PI, y0, 0.98)], '#9a6636', 0.9);
      s.poly([...span(0, Math.PI, y1, 1), ...span(0, Math.PI, y1, 0.86).reverse()], WOOD.left, 0.8);
    }, 11, () => {
      for (const [i, hex] of ['#8d816b', '#7f735e', '#716652'].entries()) s.poly(across((TURN * i) / 3, (TURN * (i + 1)) / 3, 1), hex, 0.6);
    });
    const DEEPNESS = 1.26;
    const stones = (i: number, of: number): void => {
      const [a, b] = [(i / of) * Math.PI, ((i + 1) / of) * Math.PI];
      const shade = i % 2 ? '#e4d9c0' : '#d3c6a8';
      // the side the next stone will be laid against, seen only while it is missing
      if (i < (of - 1) / 2) s.poly([bow(b, y1, 1), bow(b, y0, 1), bow(b, y0, DEEPNESS), bow(b, y1, DEEPNESS)], tint(shade, 0.1), 0.4);
      if (b > TURN) s.poly(across(Math.max(a, TURN), b, DEEPNESS), tint(shade, 0.26), 0.5);
      const gap = 0.018;
      s.poly([...span(a + gap, b - gap, y1, 1), ...span(a + gap, b - gap, y1, DEEPNESS).reverse()], shade, 0.9);
    };
    // from both feet to the middle, the last stone closing it
    for (const i of [0, 1, 2, 3]) {
      s.part(() => {
        stones(i, 9);
        stones(8 - i, 9);
      });
    }
    s.part(() => stones(4, 9));
    // the walls beside the arch, filled from the grass to the line of the road
    const back = (x: number): number => (Math.abs(x) < half * DEEPNESS ? 1 + rise * DEEPNESS * Math.sqrt(1 - (x / (half * DEEPNESS)) ** 2) : 0);
    const wall = (from: number, to: number): void => {
      const xs = Array.from({ length: 17 }, (_, i) => from + ((to - from) * i) / 16);
      s.poly([...xs.map((x) => crown(x, y1)), ...xs.reverse().map((x) => at(x, y1, Math.min(back(x), top(x))))], '#b9ac90', 0.6);
      for (let k = 0; k < 14; k++) {
        const x = from + 0.05 + s.random() * (to - from - 0.1);
        const w = 0.035 + s.random() * 0.02;
        const lo = Math.max(back(x - w), back(x + w));
        const hi = Math.min(top(x - w), top(x + w)) - 0.8;
        if (hi - lo < 2.4) continue;
        const z = lo + 0.4 + s.random() * (hi - lo - 2.4);
        s.poly([at(x - w, y1, z + 2), at(x + w, y1, z + 2), at(x + w, y1, z), at(x - w, y1, z)], STONES[k % STONES.length]!, 1.4);
      }
    };
    s.part(() => wall(-0.5, 0));
    s.part(() => wall(0, 0.5));
    // the road, laid from the far foot over the crown to the near one
    const road = (from: number, to: number): void => {
      const steps = 5;
      for (let i = 0; i < steps; i++) {
        const [a, b] = [from + ((to - from) * i) / steps, from + ((to - from) * (i + 1)) / steps];
        const slope = (top(b) - top(a)) / (b - a);
        s.poly([crown(a, y0), crown(b, y0), crown(b, y1), crown(a, y1)], slope > 6 ? '#d8ccb0' : slope < -6 ? '#efe6d1' : '#e6dbc3', 0.8);
        s.line([crown(b, y0 + 0.02), crown(b, y1 - 0.02)], '#c4b799', 0.7);
      }
      // the bed of the road, seen where the next stretch is still missing
      if (to < 0.5) s.poly([crown(to, y0), crown(to, y1), at(to, y1, back(to)), at(to, y0, back(to))], '#c2b596', 0.4);
    };
    s.part(() => road(-0.5, -0.17));
    s.part(() => road(-0.17, 0.17));
    s.part(() => road(0.17, 0.5));
    const rail = (y: number): void => {
      const pts: Pt[] = [];
      for (let i = 0; i <= 14; i++) pts.push(crown(-0.5 + i / 14, y, 2.2));
      for (let i = 14; i >= 0; i--) pts.push(crown(-0.5 + i / 14, y));
      s.poly(pts, y > 0 ? '#ddd1b7' : '#c9bc9f', 1);
      const cap: Pt[] = [];
      for (let i = 0; i <= 14; i++) cap.push(crown(-0.5 + i / 14, y, 2.2));
      s.line(cap, '#f3ebd8', 1.9);
    };
    s.part(() => rail(y0 + 0.02));
    s.part(() => rail(y1));
    s.part(() => {
      s.tuft(at(-0.36, 0.42), 1.1);
      s.tuft(at(0.4, 0.34), 1);
      s.tuft(at(-0.42, 0.3), 0.8);
      for (const [x, y] of [[0.34, 0.44], [-0.46, 0.36], [-0.3, 0.48]] as const) s.flower(at(x, y), 7, x > 0 ? '#e8604f' : '#fbf6ec');
    });
  },

  // A swing on a frame of rough poles, a kilim folded on its seat and a rose climbing up one side.
  colan: (s) => {
    const pole = (a: Pt, b: Pt, w = 4.2, hex = WOOD.left): void => {
      s.line([a, b], tint(hex, -0.24), w);
      s.line([[a[0] - w * 0.17, a[1]], [b[0] - w * 0.17, b[1]]], hex, w * 0.62);
      s.line([[a[0] - w * 0.3, a[1]], [b[0] - w * 0.3, b[1]]], tint(hex, 0.3), w * 0.18);
    };
    const H = 33;
    s.part(() => {
      s.oval(at(0, 0), 25, 11, '#d9bf8d');
      s.oval(at(0.02, 0.02), 19, 8, '#e6cf9f');
    });
    s.part(() => pole(at(-0.42, -0.2), at(-0.36, 0, H)));
    s.part(() => pole(at(0.42, -0.2), at(0.36, 0, H)));
    s.part(() => {
      pole(at(-0.44, -0.02, H), at(0.44, 0.02, H), 5);
      s.oval(at(0.44, 0.02, H), 2.3, 2.7, '#e2b17a');
      s.oval(at(0.44, 0.02, H), 1.1, 1.3, '#b27a45');
    });
    s.part(() => pole(at(-0.42, 0.22), at(-0.36, 0, H)), 3);
    s.part(() => pole(at(0.42, 0.22), at(0.36, 0, H)), 3);
    s.part(() => {
      for (const x of [-0.36, 0.36]) {
        const p = at(x, 0, H - 0.6);
        for (const dy of [-2, 0, 2]) s.line([[p[0] - 3, p[1] + dy + 1], [p[0] + 3, p[1] + dy - 1]], '#ead7ae', 1.4);
      }
    }, 4);
    s.part(() => pole(at(-0.42, -0.14, 8), at(-0.42, 0.16, 8), 2.6, DARKWOOD.left));
    s.part(() => pole(at(0.42, -0.14, 8), at(0.42, 0.16, 8), 2.6, DARKWOOD.left));
    const rope = (x: number): void => {
      s.line([at(x, 0.01, H - 1), at(x, 0.06, 9.4)], '#b48a55', 1.9);
      s.line([at(x, 0.01, H - 1), at(x, 0.06, 9.4)], '#ecd9b0', 0.8);
    };
    s.part(() => rope(-0.19), 1);
    s.part(() => rope(0.19), 1);
    s.part(() => s.box([-0.24, 0.24], [-0.05, 0.16], [7.6, 9.4], WOOD), 2);
    s.part(() => {
      s.poly([at(-0.15, -0.05, 9.7), at(0.15, -0.05, 9.7), at(0.15, 0.17, 9.7), at(-0.15, 0.17, 9.7)], RED, 0.8);
      s.poly([at(-0.15, 0.17, 9.7), at(0.15, 0.17, 9.7), at(0.15, 0.17, 4.4), at(-0.15, 0.17, 4.4)], '#a92b28', 0.8);
      for (const x of [-0.09, 0.01, 0.11]) s.poly([at(x, 0.17, 9), at(x + 0.035, 0.17, 7.1), at(x, 0.17, 5.2), at(x - 0.035, 0.17, 7.1)], CREAM, 0.3);
      for (const x of [-0.09, 0.01, 0.11]) s.poly([at(x, 0, 9.7), at(x + 0.04, 0.06, 9.7), at(x, 0.12, 9.7), at(x - 0.04, 0.06, 9.7)], CREAM, 0.3);
      for (let i = 0; i <= 6; i++) s.line([at(-0.15 + i * 0.05, 0.17, 4.2), at(-0.15 + i * 0.05, 0.17, 2.7)], CREAM, 0.9);
    }, 2);
    const up = (share: number, off: number): Pt => {
      const [a, b] = [at(-0.42, 0.22), at(-0.36, 0, H)];
      return [a[0] + (b[0] - a[0]) * share + off, a[1] + (b[1] - a[1]) * share];
    };
    const along = (x: number, dz: number): Pt => at(x, x * 0.045, H + dz);
    s.part(() => {
      s.bush([up(0, 0)[0], up(0, 0)[1] + 1], 7, 9.4, [], '');
      s.climber([up(0, 0), up(0.12, 2), up(0.26, -1.8), up(0.4, 2), up(0.52, -1.2)], 6, 6.2);
    }, 5);
    s.part(() => s.climber([up(0.5, -1), up(0.64, 2), up(0.78, -1.6), up(0.92, 1), along(-0.36, 1.4), along(-0.2, 0), along(-0.04, 1.6)], 9, 5.8), 5);
    s.part(() => {
      const roses: ReadonlyArray<readonly [Pt, number, string]> = [
        [[up(0, 0)[0] - 2.4, up(0, 0)[1] - 5], 2.9, '#e8564f'],
        [up(0.2, 0.4), 2.7, '#f08a86'],
        [up(0.38, 1), 2.9, '#e8564f'],
        [up(0.6, 0.4), 2.7, '#f08a86'],
        [up(0.8, -0.6), 2.9, '#e8564f'],
        [along(-0.35, 1.6), 3.1, '#f08a86'],
        [along(-0.16, 0.8), 2.7, '#e8564f'],
      ];
      for (const [p, r, hex] of roses) s.bloom(p, r, hex, '#f9d86a');
    }, 6);
    s.part(() => {
      s.tuft(at(0.46, 0.3), 1);
      s.tuft(at(0.46, -0.18), 0.8);
      s.tuft(at(-0.2, 0.46), 0.9);
    }, 6);
  },

  // A shelter of leafy boughs on four poles over a wide wooden seat, where people sit through the summer heat.
  kepir: (s) => {
    const H = 27;
    const pole = (x: number, y: number): void => {
      s.box([x - 0.028, x + 0.028], [y - 0.028, y + 0.028], [0, H], DARKWOOD, 0.8);
    };
    s.part(() => {
      s.box([-0.38, 0.38], [-0.38, 0.38], [3.4, 5.4], WOOD);
      s.box([-0.36, -0.28], [0.28, 0.36], [0, 3.4], DARKWOOD);
      s.box([0.28, 0.36], [0.28, 0.36], [0, 3.4], DARKWOOD);
      s.box([0.28, 0.36], [-0.36, -0.28], [0, 3.4], DARKWOOD);
    });
    s.part(() => {
      for (const x of [-0.19, 0, 0.19]) s.line([at(x, -0.37, 5.4), at(x, 0.37, 5.4)], '#a06c3b', 0.9);
    });
    s.part(() => pole(-0.42, -0.42));
    s.part(() => {
      s.poly([at(-0.32, -0.3, 5.6), at(0.32, -0.3, 5.6), at(0.32, 0.36, 5.6), at(-0.32, 0.36, 5.6)], RED, 1);
      s.poly([at(-0.27, -0.25, 5.6), at(0.27, -0.25, 5.6), at(0.27, 0.31, 5.6), at(-0.27, 0.31, 5.6)], INDIGO, 0.6);
      s.poly([at(-0.24, -0.22, 5.6), at(0.24, -0.22, 5.6), at(0.24, 0.28, 5.6), at(-0.24, 0.28, 5.6)], '#d24a38', 0.6);
      for (const y of [-0.12, 0.03, 0.18]) for (const x of [-0.14, 0.02, 0.17]) s.poly([at(x - 0.05, y, 5.6), at(x, y - 0.05, 5.6), at(x + 0.05, y, 5.6), at(x, y + 0.05, 5.6)], CREAM, 0.4);
    });
    s.part(() => {
      s.box([-0.36, -0.26], [-0.3, 0.02], [5.6, 11.6], tone('#e0b13f'), 2.6);
      s.box([-0.36, -0.26], [0.04, 0.34], [5.6, 11.6], tone('#2f8f6b'), 2.6);
    });
    s.part(() => s.box([-0.22, 0.3], [-0.37, -0.28], [5.6, 11.4], tone('#c8372f'), 2.6));
    s.part(() => {
      const c = at(0.2, -0.1, 6);
      s.oval([c[0], c[1] + 1], 9, 4.4, '#9a6a22');
      s.oval(c, 9, 4.4, '#e7b64c');
      s.oval(c, 6.8, 3.1, '#f3cf77');
      for (const [dx, dy] of [[-3.6, -0.4], [3.4, 0.2], [0, 1.8]] as const) {
        const [x, y] = [c[0] + dx, c[1] + dy];
        s.path(`M${n(x - 1.6)} ${n(y - 4.2)}H${n(x + 1.6)}L${n(x + 1)} ${n(y - 2)}L${n(x + 1.3)} ${n(y)}H${n(x - 1.3)}L${n(x - 1)} ${n(y - 2)}Z`, '#b1401c');
        s.oval([x, y - 4.2], 1.6, 0.6, '#e98a4c');
      }
    });
    s.part(() => pole(0.42, -0.42));
    s.part(() => pole(-0.42, 0.42), 1);
    s.part(() => pole(0.42, 0.42), 2);
    s.part(() => {
      s.box([-0.46, 0.46], [-0.45, -0.39], [H, H + 1.8], WOOD, 0.8);
      s.box([-0.45, -0.39], [-0.46, 0.46], [H, H + 1.8], WOOD, 0.8);
    }, 3);
    s.part(() => {
      s.box([0.39, 0.45], [-0.46, 0.46], [H, H + 1.8], WOOD, 0.8);
      s.box([-0.46, 0.46], [0.39, 0.45], [H, H + 1.8], WOOD, 0.8);
    }, 3);
    s.part(() => {
      for (const x of [-0.24, 0, 0.24]) s.box([x - 0.02, x + 0.02], [-0.48, 0.48], [H + 1.8, H + 3], DARKWOOD, 0.6);
    }, 3);
    const boughs = (list: ReadonlyArray<readonly [number, number, number]>): void => list.forEach(([x, y, r]) => s.leaves(at(x, y, H + 4.4), r, 0.6));
    s.part(() => boughs([[-0.36, -0.36, 10], [-0.05, -0.4, 9.6], [-0.4, -0.04, 9.6]]), 4);
    s.part(() => boughs([[0.3, -0.38, 9.6], [-0.08, -0.08, 11], [-0.38, 0.3, 9.6]]), 5);
    s.part(() => boughs([[0.38, -0.04, 9.6], [0.24, 0.06, 9], [-0.04, 0.34, 9.6]]), 6);
    s.part(() => boughs([[0.38, 0.32, 9.8], [0.14, 0.4, 8.6], [0.42, 0.14, 8]]), 7);
    s.part(() => {
      for (const [x, y] of [[-0.34, 0.44], [0, 0.48], [0.47, 0.12], [0.49, -0.2]] as const) {
        const p = at(x, y, H + 1.2);
        s.path(leafPath(p[0], p[1] - 4.2, 2.5, 5.4, 2.7) + leafPath(p[0], p[1] - 4.2, 0.65, 5.4, 2.7), LEAF.shade);
        s.path(leafPath(p[0], p[1] - 4.8, 2.2, 4.6, 2.2), LEAF.face);
        let d = '';
        for (const [dx, dy] of [[-2, 0], [0, 0.2], [2, 0], [-1, 2], [1, 2], [0, 4]] as const) d += ellipsePath(p[0] + dx, p[1] + dy, 1.35, 1.35);
        s.path(d, '#7a2f4d');
        s.path(ellipsePath(p[0] - 2.3, p[1] - 0.4, 0.5, 0.5) + ellipsePath(p[0] - 0.3, p[1] - 0.2, 0.5, 0.5), '#d99ab0');
      }
    }, 8);
    s.part(() => {
      s.tuft(at(-0.3, 0.48), 1);
      s.tuft(at(0.48, 0.2), 0.9);
    }, 8);
  },

  // An upright loom in the yard: warp stretched between two beams, a kilim rising on it row by row, wool beside it.
  tevn: (s) => {
    const y = -0.06;
    const [x0, x1] = [-0.36, 0.36];
    const H = 35;
    s.part(() => s.box([-0.46, 0.46], [-0.26, 0.24], [0, 1.2], tone('#d3c29c')));
    s.part(() => {
      s.box([x0 - 0.08, x0], [-0.24, 0.16], [1.2, 3.6], DARKWOOD);
      s.box([x1, x1 + 0.08], [-0.24, 0.16], [1.2, 3.6], DARKWOOD);
    });
    s.part(() => s.box([x0 - 0.075, x0 - 0.005], [y - 0.05, y + 0.03], [3, H], WOOD));
    s.part(() => s.box([x1 + 0.005, x1 + 0.075], [y - 0.05, y + 0.03], [3, H], WOOD), 2);
    s.part(() => {
      s.box([x0 - 0.1, x1 + 0.1], [y - 0.045, y + 0.035], [H - 4.6, H - 1.8], DARKWOOD);
    }, 2);
    s.part(() => s.box([x0 - 0.1, x1 + 0.1], [y - 0.045, y + 0.045], [4, 6.8], DARKWOOD), 2);
    s.part(() => {
      for (let i = 0; i <= 14; i++) {
        const x = x0 + 0.03 + (i / 14) * (x1 - x0 - 0.06);
        s.line([at(x, y + 0.03, H - 4.4), at(x, y + 0.03, 6.6)], '#efe3c8', 0.9);
      }
    }, 1);
    const [a, b] = [x0 + 0.03, x1 - 0.03];
    const f = y + 0.035;
    const band = (z: number, h: number, hex: string): void => s.poly([at(a, f, z + h), at(b, f, z + h), at(b, f, z), at(a, f, z)], hex, 0.3);
    const rows: Array<(z: number) => void> = [
      (z) => {
        band(z, 1.6, DEEP);
        band(z + 1.6, 2.4, RED);
        for (let i = 0; i < 9; i++) s.poly([at(a + 0.035 + i * 0.075, f, z + 3.6), at(a + 0.07 + i * 0.075, f, z + 2.1), at(a + 0.005 + i * 0.075, f, z + 2.1)], CREAM, 0.2);
      },
      (z) => {
        band(z, 4, INDIGO);
        for (let i = 0; i < 6; i++) {
          const x = a + 0.055 + i * 0.11;
          s.poly([at(x, f, z + 3.6), at(x + 0.042, f, z + 2), at(x, f, z + 0.4), at(x - 0.042, f, z + 2)], i % 2 ? '#e7b64c' : CREAM, 0.3);
        }
      },
      (z) => {
        band(z, 4, RED);
        for (let i = 0; i < 4; i++) {
          const x = a + 0.085 + i * 0.165;
          s.poly([at(x - 0.06, f, z + 2), at(x, f, z + 4), at(x + 0.06, f, z + 2), at(x, f, z)], DEEP, 0.2);
          s.poly([at(x - 0.032, f, z + 2), at(x, f, z + 3.1), at(x + 0.032, f, z + 2), at(x, f, z + 0.9)], CREAM, 0.2);
        }
      },
      (z) => {
        band(z, 4, '#e7b64c');
        band(z + 0.5, 3, '#2f8f6b');
        for (let i = 0; i < 8; i++) {
          const x = a + 0.045 + i * 0.083;
          s.line([at(x - 0.026, f, z + 1), at(x, f, z + 3), at(x + 0.026, f, z + 1)], CREAM, 1);
        }
      },
      (z) => {
        band(z, 4, RED);
        for (let i = 0; i < 4; i++) {
          const x = a + 0.085 + i * 0.165;
          s.poly([at(x - 0.06, f, z + 2), at(x, f, z + 4), at(x + 0.06, f, z + 2), at(x, f, z)], INDIGO, 0.2);
          s.poly([at(x - 0.032, f, z + 2), at(x, f, z + 3.1), at(x + 0.032, f, z + 2), at(x, f, z + 0.9)], '#e7b64c', 0.2);
        }
      },
    ];
    rows.forEach((row, i) => s.part(() => row(6.8 + i * 3.9), 1));
    s.part(() => s.box([a - 0.01, b + 0.01], [f, f + 0.03], [26.6, 27.6], tone('#c98d52'), 0.8), 2);
    const ball = (x: number, yy: number, r: number, hex: string): void => {
      const p = at(x, yy, 1.2);
      const c: Pt = [p[0], p[1] - r * 0.86];
      s.oval(c, r, r * 0.94, tint(hex, -0.16));
      s.oval([c[0] - r * 0.12, c[1] - r * 0.12], r * 0.84, r * 0.78, hex);
      for (const k of [-0.42, 0, 0.42]) s.line([[c[0] - r * 0.6, c[1] + k * r * 0.5], [c[0], c[1] + k * r - r * 0.22], [c[0] + r * 0.56, c[1] + k * r * 0.7 - r * 0.1]], tint(hex, 0.32), 0.9);
    };
    s.part(() => ball(-0.2, 0.3, 5, RED), 4);
    s.part(() => {
      ball(0.08, 0.34, 4.6, '#e7b64c');
      ball(-0.06, 0.44, 4.2, INDIGO);
    }, 5);
    s.part(() => {
      const p = at(0.32, 0.26, 1.2);
      s.line([[p[0] - 5, p[1] - 1], [p[0] + 3, p[1] + 3]], '#a8703f', 3);
      for (let i = 0; i < 5; i++) s.line([[p[0] - 4 + i * 1.7, p[1] - 0.4 + i * 0.85], [p[0] - 5.6 + i * 1.7, p[1] + 3.2 + i * 0.85]], '#c98d52', 1.1);
    }, 5);
    s.part(() => {
      s.tuft(at(0.56, 0.2), 0.9);
      s.tuft(at(-0.4, 0.42), 0.9);
    }, 5);
  },

  // A tower of mud brick for doves, with rows of holes to nest in, poles to land on and two doves come home.
  kevokxane: (s) => {
    const r = 0.27;
    s.part(() => s.course([-r - 0.05, r + 0.05], [-r - 0.05, r + 0.05], [0, 4]));
    const BRICK = ['#dcab72', '#d29c61', '#e2b680', '#cc955b'];
    const JOINT: Tone = { top: '#c08c55', left: '#bd8850', right: '#92653c' };
    const hole = (side: 'l' | 'r', k: number, z: number): void => {
      const w = 0.052;
      const p = (o: number, zz: number): Pt => (side === 'l' ? at(k + o, r, zz) : at(r, k + o, zz));
      s.poly([p(-w, z), p(-w, z + 2.6), p(-w * 0.6, z + 3.7), p(0, z + 4.1), p(w * 0.6, z + 3.7), p(w, z + 2.6), p(w, z)], side === 'l' ? '#6d4526' : '#533320', 0.8);
      s.line([p(-w * 1.2, z - 0.1), p(w * 1.2, z - 0.1)], side === 'l' ? '#f0cc9a' : '#b98a58', 1);
    };
    for (let i = 0; i < 6; i++) {
      const z = 4 + i * 4;
      s.part(() => {
        s.course([-r, r], [-r, r], [z, z + 4], BRICK, JOINT, 0.15);
      }, 0, i > 0);
    }
    s.part(() => [-0.16, 0, 0.16].forEach((k) => hole('l', k, 8.6)));
    s.part(() => [-0.16, 0, 0.16].forEach((k) => hole('r', k, 8.6)));
    s.part(() => [-0.16, 0, 0.16].forEach((k) => hole('l', k, 16.4)));
    s.part(() => [-0.16, 0, 0.16].forEach((k) => hole('r', k, 16.4)));
    s.part(() => s.box([-r - 0.045, r + 0.045], [-r - 0.045, r + 0.045], [28, 30.4], tone('#e6bd87')));
    s.part(() => {
      const c = at(0, 0, 30.4);
      const [w, h] = [19, 13];
      s.path(`M${n(c[0] - w)} ${n(c[1])}C${n(c[0] - w)} ${n(c[1] - h * 1.1)} ${n(c[0] - w * 0.4)} ${n(c[1] - h * 1.5)} ${n(c[0])} ${n(c[1] - h * 1.6)}C${n(c[0] + w * 0.4)} ${n(c[1] - h * 1.5)} ${n(c[0] + w)} ${n(c[1] - h * 1.1)} ${n(c[0] + w)} ${n(c[1])}C${n(c[0] + w)} ${n(c[1] + 11)} ${n(c[0] - w)} ${n(c[1] + 11)} ${n(c[0] - w)} ${n(c[1])}Z`, '#b9824d');
      s.path(`M${n(c[0] - w)} ${n(c[1])}C${n(c[0] - w)} ${n(c[1] - h * 1.1)} ${n(c[0] - w * 0.4)} ${n(c[1] - h * 1.5)} ${n(c[0])} ${n(c[1] - h * 1.6)}C${n(c[0] + 5)} ${n(c[1] - 12)} ${n(c[0] + 6)} ${n(c[1])} ${n(c[0] + 2)} ${n(c[1] + 8.2)}C${n(c[0] - 9)} ${n(c[1] + 8)} ${n(c[0] - w)} ${n(c[1] + 6)} ${n(c[0] - w)} ${n(c[1])}Z`, '#dca970');
      s.path(ellipsePath(c[0] - 8, c[1] - 9, 4.4, 5), '#efc894', 0.8);
      s.oval([c[0], c[1] - h * 1.6], 2.6, 2.4, '#e6bd87');
    });
    s.part(() => {
      for (const [k, z] of [[-0.08, 14.4], [0.1, 22.4]] as const) {
        s.line([at(k, r, z), at(k, r + 0.16, z + 0.6)], '#8d5b32', 2);
        s.line([at(r, k, z), at(r + 0.16, k, z + 0.6)], '#734725', 2);
      }
    }, 1);
    const dove = (p: Pt, k: number, turn: 1 | -1): void => {
      const m = (x: number, yy: number): string => `${n(p[0] + x * k * turn)} ${n(p[1] + yy * k)}`;
      s.path(`M${m(-8, 1)}C${m(-4, -1)} ${m(-3, -5)} ${m(1, -5)}C${m(2, -8.4)} ${m(6, -8.4)} ${m(6.4, -5.4)}C${m(6.6, -1)} ${m(3, 2)} ${m(-1, 2)}C${m(-4, 2)} ${m(-6, 2.4)} ${m(-8, 1)}Z`, '#fbf9f4');
      s.path(`M${m(-6, 1)}C${m(-3, -3.6)} ${m(0, -4)} ${m(2.4, -2.4)}C${m(1, 0.6)} ${m(-3, 1.6)} ${m(-6, 1)}Z`, '#d5dbe4');
      s.path(`M${m(6.2, -5.8)}L${m(8.4, -5)}L${m(6.2, -4.4)}Z`, '#e98a4c');
      s.oval([p[0] + 4.7 * k * turn, p[1] - 5.8 * k], 0.62 * k, 0.62 * k, '#2c2a33');
      s.line([[p[0] + 0.4 * k * turn, p[1] + 1.8 * k], [p[0] + 0.4 * k * turn, p[1] + 3.4 * k]], '#d9774d', 0.9 * k);
    };
    s.part(() => dove([at(0.1, r + 0.15, 23)[0], at(0.1, r + 0.15, 23)[1] - 3.2], 1, -1), 2);
    s.part(() => dove([at(r + 0.02, 0, 30.4)[0] - 2, at(r + 0.02, 0, 30.4)[1] - 3], 1.05, 1), 2);
    s.part(() => {
      s.bush(at(-0.24, 0.45), 8.6, 12, [[-0.5, 0.36], [0.04, 0.7], [0.48, 0.3]], '#e8604f');
      s.tuft(at(0.36, 0.44), 1);
      s.tuft(at(0.47, -0.12), 0.9);
    }, 3);
  },

  // A round pen of piled stones with a wattle gate, straw on its floor and two lambs asleep and awake in it.
  koz: (s) => {
    const R = 0.43;
    const stoneAt = (a: number, z: number, k = 1): void => {
      const p = at(Math.cos(a) * R, Math.sin(a) * R, z);
      const hex = STONES[Math.floor(s.random() * STONES.length)]!;
      const [rx, ry] = [(6 + s.random() * 1.4) * k, (4.1 + s.random() * 0.6) * k];
      s.oval([p[0] + 0.5, p[1] + 1], rx, ry, tone(hex).right);
      s.oval([p[0] - 0.3, p[1] - 0.1], rx * 0.94, ry * 0.9, hex);
      s.oval([p[0] - 1.2, p[1] - 1.2], rx * 0.6, ry * 0.44, tone(hex).top);
    };
    // angles run from the right foot of the gate round the back to its left foot; the gate faces the viewer's left
    const wall = (z: number, from: number, to: number, count: number): void => {
      const list = Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count);
      list.sort((a, b) => Math.sin(a) + Math.cos(a) - Math.sin(b) - Math.cos(b)).forEach((a) => stoneAt(a, z));
    };
    s.part(() => {
      s.oval(at(0, 0), 40, 20.4, '#cfae7e');
      s.oval(at(0, 0), 36, 18, '#e2c98f');
      for (let i = 0; i < 18; i++) {
        const a = s.random() * Math.PI * 2;
        const d = Math.sqrt(s.random()) * 0.32;
        const p = at(Math.cos(a) * d, Math.sin(a) * d);
        s.line([p, [p[0] + (s.random() - 0.5) * 8, p[1] + (s.random() - 0.5) * 3]], i % 2 ? '#f3dfa8' : '#c9a763', 1);
      }
    });
    s.part(() => wall(2.4, Math.PI * 0.8, Math.PI * 1.25, 6));
    s.part(() => wall(2.4, Math.PI * 1.25, Math.PI * 1.7, 6));
    s.part(() => wall(6.2, Math.PI * 0.8, Math.PI * 1.25, 6), 1);
    s.part(() => wall(6.2, Math.PI * 1.25, Math.PI * 1.7, 6), 1);
    s.part(() => wall(9.8, Math.PI * 0.83, Math.PI * 1.67, 11), 2);
    const lamb = (x: number, y: number, turn: 1 | -1, down: boolean): void => {
      const p = at(x, y);
      const lift = down ? 5 : 9.4;
      const c: Pt = [p[0], p[1] - lift];
      if (!down) for (const dx of [-5, -2, 3, 6]) s.line([[c[0] + dx * turn, c[1] + 2], [c[0] + dx * turn, p[1] - 0.6]], '#4a3b36', 1.9);
      let d = '';
      for (const [dx, dy, k] of [[-6, 0, 4.4], [-3, -3.4, 4.6], [1.6, -4, 4.6], [5.4, -1.6, 4.4], [3.4, 2, 4.2], [-2, 2.4, 4.4], [0, -0.6, 5]] as const) d += ellipsePath(c[0] + dx * turn, c[1] + dy, k, k * 0.92);
      s.path(d, '#e4dccb');
      let e = '';
      for (const [dx, dy, k] of [[-5, -1.4, 3.6], [-1.6, -4, 3.8], [2.4, -4, 3.4], [-0.6, -1, 4]] as const) e += ellipsePath(c[0] + dx * turn - 0.6, c[1] + dy, k, k * 0.88);
      s.path(e, '#fbf6ea');
      const h: Pt = [c[0] + 9.4 * turn, c[1] - (down ? 1.4 : 5)];
      s.path(ellipsePath(h[0] - 3 * turn, h[1] - 0.6, 3.2, 1.4), '#5b4a44');
      s.path(ellipsePath(h[0], h[1], 3.5, 4), '#6b5750');
      s.path(ellipsePath(h[0] + 0.8 * turn, h[1] + 1.8, 2.3, 2), '#8a736a');
      s.path(ellipsePath(h[0] - 1.4 * turn, h[1] - 3.6, 3, 2.1), '#fbf6ea');
      if (down) s.line([[h[0] + 0.2 * turn, h[1] - 0.2], [h[0] + 1.2 * turn, h[1] + 0.4], [h[0] + 2.2 * turn, h[1] - 0.2]], '#2c2226', 0.8);
      else s.oval([h[0] + 1.2 * turn, h[1] - 0.4], 0.75, 0.85, '#1f181b');
    };
    s.part(() => {
      const p = at(-0.2, -0.14);
      s.path(ellipsePath(p[0], p[1] - 2, 10, 5.6), '#d9b45c');
      s.path(ellipsePath(p[0] - 1, p[1] - 3.4, 8, 4), '#eccf7c');
      for (let i = 0; i < 7; i++) s.line([[p[0] - 8 + i * 2.6, p[1] - 1], [p[0] - 9.4 + i * 3, p[1] - 6.4]], i % 2 ? '#f6e3a0' : '#c99d43', 1);
    }, 3);
    s.part(() => lamb(0.06, -0.16, 1, false), 4);
    s.part(() => lamb(0.14, 0.1, -1, true), 5);
    s.part(() => wall(2.4, -Math.PI * 0.3, Math.PI * 0.02, 5), 6);
    s.part(() => wall(2.4, Math.PI * 0.02, Math.PI * 0.24, 3), 7);
    s.part(() => wall(2.4, Math.PI * 0.24, Math.PI * 0.42, 3), 8);
    s.part(() => wall(6.2, -Math.PI * 0.3, -Math.PI * 0.02, 4), 9);
    s.part(() => {
      const [a, b] = [Math.PI * 0.43, Math.PI * 0.79];
      const [p, q] = [at(Math.cos(a) * R, Math.sin(a) * R), at(Math.cos(b) * R, Math.sin(b) * R)];
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const x = p[0] + (q[0] - p[0]) * t;
        const y = p[1] + (q[1] - p[1]) * t;
        s.line([[x, y + 1], [x, y - 14]], t === 0 || t === 1 ? '#8d5b32' : '#a8703f', t === 0 || t === 1 ? 3.4 : 2);
      }
      for (const [i, h] of [3.2, 7, 10.8].entries()) {
        const pts: Pt[] = Array.from({ length: 9 }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / 8, p[1] + ((q[1] - p[1]) * k) / 8 - h + ((k + i) % 2 ? 0.9 : -0.9)]);
        s.line(pts, i % 2 ? '#c98d52' : '#b87e47', 2.3);
      }
    }, 10);
    s.part(() => {
      s.tuft(at(0.46, 0.26), 1.1);
      s.tuft(at(-0.4, 0.46), 1);
      s.flower(at(0.6, 0.2), 6.4, '#fbf6ec');
      s.flower(at(0.22, 0.56), 6.4, '#e8604f');
    }, 11);
  },

  // A little castle on its rock: a wall with a gate, a tower behind it, and a pennant when it is done.
  kela: (s) => {
    const merlons = ([x0, x1]: Pt, [y0, y1]: Pt, z: number, count: number): void => {
      const w = (x1 - x0) / (count * 2 - 1);
      for (let i = 0; i < count; i++) s.box([x0 + i * 2 * w, x0 + (i * 2 + 1) * w], [y0, y0 + w], [z, z + 2.8], tone('#ddd0b2'), 0.8);
      for (let i = 1; i < count - 1; i++) s.box([x0, x0 + w], [y0 + i * 2 * w, y0 + (i * 2 + 1) * w], [z, z + 2.8], tone('#ddd0b2'), 0.8);
      for (let i = 1; i < count; i++) s.box([x1 - w, x1], [y0 + i * 2 * w, y0 + (i * 2 + 1) * w], [z, z + 2.8], tone('#ddd0b2'), 0.8);
      for (let i = 0; i < count - 1; i++) s.box([x0 + i * 2 * w, x0 + (i * 2 + 1) * w], [y1 - w, y1], [z, z + 2.8], tone('#ddd0b2'), 0.8);
    };
    s.part(() => {
      s.poly([at(-0.5, -0.3), at(-0.2, -0.5), at(0.36, -0.48), at(0.5, -0.1), at(0.48, 0.4), at(0.16, 0.5), at(-0.34, 0.48), at(-0.5, 0.2)], '#9c9079', 3);
      s.poly([at(-0.46, -0.28, 3), at(-0.2, -0.46, 3), at(0.34, -0.44, 3), at(0.45, -0.1, 3), at(0.43, 0.36, 3), at(0.14, 0.45, 3), at(-0.32, 0.43, 3), at(-0.45, 0.18, 3)], '#c9bda1', 3);
    });
    for (let i = 0; i < 6; i++) s.part(() => s.course([-0.38, 0.02], [-0.38, 0.02], [3 + i * 4, 7 + i * 4]), 0, i > 0);
    s.part(() => {
      s.box([-0.41, 0.05], [-0.41, 0.05], [27, 28.8], tone('#e6dac0'));
      merlons([-0.41, 0.05], [-0.41, 0.05], 28.8, 4);
    });
    s.part(() => {
      for (const [x, z] of [[-0.18, 20]] as const) {
        s.poly([at(x - 0.045, 0.02, z), at(x - 0.045, 0.02, z + 3.6), at(x, 0.02, z + 5), at(x + 0.045, 0.02, z + 3.6), at(x + 0.045, 0.02, z)], '#4b4238', 0.8);
        s.poly([at(0.02, x - 0.045, z), at(0.02, x - 0.045, z + 3.6), at(0.02, x, z + 5), at(0.02, x + 0.045, z + 3.6), at(0.02, x + 0.045, z)], '#3b332c', 0.8);
      }
    });
    for (let i = 0; i < 3; i++)
      s.part(() => {
        s.course([0.02, 0.42], [-0.36, -0.28], [3 + i * 4, 7 + i * 4]);
        s.course([0.34, 0.42], [-0.28, 0.4], [3 + i * 4, 7 + i * 4]);
      }, 1, i > 0);
    for (let i = 0; i < 3; i++) s.part(() => s.course([-0.36, 0.42], [0.32, 0.4], [3 + i * 4, 7 + i * 4]), 2, i > 0);
    s.part(() => {
      const y = 0.4;
      s.poly([...arch(0.02, y, 8, 0.13, 5.4), at(0.15, y, 3), at(-0.11, y, 3)], '#e6dcc4', 1.6);
      s.poly([...arch(0.02, y, 7.6, 0.09, 3.8), at(0.11, y, 3), at(-0.07, y, 3)], '#7a4c28', 0.8);
      s.line([at(0.02, y, 11.2), at(0.02, y, 3.2)], '#54331a', 0.9);
      for (const x of [-0.03, 0.07]) s.oval(at(x, y, 6.6), 0.9, 0.9, '#e7b64c');
    }, 3);
    s.part(() => {
      const w = 0.07;
      for (let i = 0; i < 6; i++) s.box([-0.36 + i * 0.142, -0.36 + i * 0.142 + w], [0.32, 0.4], [15, 17.6], tone('#ddd0b2'), 0.8);
      for (let i = 0; i < 4; i++) s.box([0.34, 0.42], [-0.32 + i * 0.16, -0.32 + i * 0.16 + w], [15, 17.6], tone('#ddd0b2'), 0.8);
    }, 3);
    s.part(() => {
      const p = at(-0.18, -0.18, 28.8);
      s.line([p, [p[0], p[1] - 22]], '#8d5b32', 1.9);
      s.path(`M${n(p[0] + 0.8)} ${n(p[1] - 21.6)}C${n(p[0] + 7)} ${n(p[1] - 24)} ${n(p[0] + 11)} ${n(p[1] - 18.6)} ${n(p[0] + 18)} ${n(p[1] - 20)}C${n(p[0] + 14)} ${n(p[1] - 17.4)} ${n(p[0] + 14.6)} ${n(p[1] - 14.6)} ${n(p[0] + 17)} ${n(p[1] - 12.6)}C${n(p[0] + 11)} ${n(p[1] - 11.4)} ${n(p[0] + 7)} ${n(p[1] - 16)} ${n(p[0] + 0.8)} ${n(p[1] - 13)}Z`, RED);
      s.oval([p[0], p[1] - 22.4], 1.6, 1.6, '#e7b64c');
    }, 4);
    s.part(() => {
      s.bush(at(-0.32, 0.48), 8.6, 12.4, [[-0.52, 0.32], [-0.04, 0.72], [0.46, 0.34]], '#fbf6ec');
      s.tuft(at(0.32, 0.5), 1);
      s.tuft(at(0.52, 0.12), 0.9);
    }, 5);
  },
};

/** The patch of meadow a work stands on. */
function meadow(s: Site): string {
  s.part(() => {
    const [x, y] = WORK_FOOT;
    s.oval([x, y + 2.4], 53, 26, '#7fb45c');
    s.oval([x, y], 53, 26, '#a5d077');
    s.oval([x - 5, y - 2.6], 43, 19.6, '#b7dc86');
  });
  return s.parts[0]!.svg;
}

function siteOf(kind: CircleWorkKey, dark: boolean): Site {
  const s = new Site(dark, seeded(`circle-work ${kind}`));
  WORKS[kind](s);
  return s;
}

/** How many parts a work is drawn in. */
export const workPartsOf = (kind: CircleWorkKey): number => siteOf(kind, false).parts.length;

/** How many parts stand once `pieces` of `of` are laid: spread evenly, one from the first piece on, the last with the last. */
export function workPartsAt(kind: CircleWorkKey, pieces: number, of: number): number {
  const all = workPartsOf(kind);
  if (of <= 0 || pieces >= of) return all;
  return pieces <= 0 ? 0 : Math.min(all - 1, Math.max(1, Math.floor((all * pieces) / of)));
}

export interface CircleWorkArtOptions {
  kind: CircleWorkKey;
  /** the parts drawn, from the one laid first; all of them when left out */
  from?: number;
  to?: number;
  /** the meadow under it, which is there before the first piece */
  ground?: boolean;
  dark?: boolean;
  size?: number;
  /** The accessible label; without one the picture is decorative and hidden. */
  title?: string;
  idPrefix?: string;
}

/** A work, or the parts of it from `from` up to `to`, on the shared canvas. */
export function circleWorkSvg({ kind, from = 0, to, ground = false, dark = false, size, title, idPrefix }: CircleWorkArtOptions): string {
  if (!isCircleWork(kind)) throw new RangeError(`circleWorkSvg: unknown work ${String(kind)}`);
  const px = checkSize(size, CANVAS);
  const s = siteOf(kind, dark);
  const end = to ?? s.parts.length;
  const parts = s.parts
    .slice(Math.max(0, from), end)
    .map((p, i, all) => ({ over: p.over, svg: end >= p.until ? p.behind : all[i + 1]?.covers ? p.svg : p.svg + p.top, i }))
    .sort((a, b) => a.over - b.over || a.i - b.i);
  const body = (ground ? meadow(new Site(dark, seeded('meadow'))) : '') + parts.map((p) => p.svg).join('');
  const id = prefixFor(idPrefix, 'circle-work', kind, dark);
  const label = title ? ` role="img" aria-labelledby="${id}t"` : ' aria-hidden="true"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${WORK_VIEW.x} ${WORK_VIEW.y} ${WORK_VIEW.side} ${WORK_VIEW.side}" width="${px}" height="${px}"${label}>${title ? `<title id="${id}t">${escapeXml(title)}</title>` : ''}${body}</svg>`;
}
