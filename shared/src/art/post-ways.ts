/**
 * The three ways into a post, one small picture each for the chooser's tiles: a little camera, a fan of instant prints
 * and a typewriter with a page in it. Painted like the word pictures (word-pictures.ts): flat valley colours, each form
 * one face on a darker lip with at most one patch of light, standing on a soft shade over a clear ground so it sits on
 * a tile in either scheme. On a dark tile the colours move toward the dusk and the darkest are lifted.
 */
import { CANVAS, escapeXml, n2, prefixFor } from './svg.js';
import { VALLEY, dusk, ellipsePath } from './valley.js';
import { softStar } from './paint.js';
import { PAPER, RED, box, night, oval, poly, type Tone } from './word-pictures.js';

/** The ways in, in the order the chooser shows them. */
export const POST_WAYS = ['camera', 'photos', 'write'] as const;
export type PostWay = (typeof POST_WAYS)[number];

export interface PostWayArtOptions {
  way: PostWay;
  dark?: boolean;
  size?: number;
  /** The accessible label; without one the picture is decorative and hidden, since the tile names the way. */
  title?: string;
  idPrefix?: string;
}

const GOLD: Tone = [VALLEY.gold, VALLEY.goldDark, VALLEY.goldLight];
const SLATE: Tone = ['#4a4560', '#2f2b42', '#6b6585'];
const STEEL: Tone = ['#c5ccd5', '#949dab', '#eef1f5'];
const TEAL: Tone = ['#3f9f93', '#2b766d', '#78c4b8'];
const PRINT: Tone = ['#fbf8f2', '#d9d0c0', '#ffffff'];
const KEY: Tone = ['#fbf8f2', '#cfc6b4', '#ffffff'];
const FLASH: Tone = ['#fdf3cf', '#e6cf86', '#ffffff'];

const circle = (cx: number, cy: number, r: number): string => ellipsePath(cx, cy, r, r);

/** Flat fills, every colour given as the day's and shown as the tile needs. */
class Painter {
  private out = '';

  constructor(readonly dark: boolean) {}

  private c(hex: string): string {
    return this.dark ? night(hex) : hex;
  }

  fill(d: string, hex: string, more = ''): void {
    this.out += `<path d="${d}" fill="${this.c(hex)}"${more}/>`;
  }

  /** A line that is a line: a lever. */
  line(d: string, hex: string, width: number): void {
    this.out += `<path d="${d}" fill="none" stroke="${this.c(hex)}" stroke-width="${n2(width)}" stroke-linecap="round"/>`;
  }

  /** A form on its own lip, as the app's tiles stand: the shape in shade moved down (and right), its face over it. */
  lip(d: string, t: Tone, down: number, right = 0): void {
    this.fill(d, t[1], ` transform="translate(${n2(right)} ${n2(down)})"`);
    this.fill(d, t[0]);
  }

  /** The soft patch of shade a thing stands on. */
  ground(rx: number, cy = 103): void {
    const colour = this.dark ? dusk(VALLEY.earthShade, true, 0.62) : VALLEY.earthShade;
    this.out += `<path d="${ellipsePath(60, cy, rx, rx * 0.15)}" fill="${colour}" fill-opacity="${this.dark ? '0.6' : '0.45'}"/>`;
  }

  group(transform: string, draw: () => void): void {
    this.out += `<g transform="${transform}">`;
    draw();
    this.out += '</g>';
  }

  /** A small soft star of fun beside the thing, in the reward's light gold. */
  glint(cx: number, cy: number, r: number): void {
    this.fill(softStar(cx, cy, r, 0.42), VALLEY.goldLight);
  }

  toString(): string {
    return this.out;
  }
}

const PICTURES: Record<PostWay, (p: Painter) => void> = {
  // A chunky red camera with a cream band, a big lens and a gold shutter button, tipped as if just picked up.
  camera: (p) => {
    p.ground(40);
    p.group('rotate(-7 60 72)', () => {
      p.fill(box(26, 30, 30, 16, 6), SLATE[0]);
      p.fill(box(31, 34, 12, 6, 2.5), '#c4e4f1');
      p.lip(box(76, 33, 17, 10, 4), GOLD, 2.5);
      p.lip(box(14, 41, 92, 56, 15), RED, 4);
      p.fill(box(24, 45, 30, 4, 2), RED[2]);
      p.fill(box(14, 58, 92, 22), PAPER[0]);
      p.fill(box(14, 77, 92, 3), PAPER[1]);
      p.lip(box(86, 46, 12, 7, 2.5), FLASH, 1.6);
      p.lip(circle(60, 69, 23), STEEL, 3);
      p.fill(circle(60, 69, 17.5), '#3d3a46');
      p.fill(circle(60, 69, 12.5), VALLEY.indigo);
      p.fill(oval(54.5, 63.5, 5, 3.2, -35), '#8fb6e0');
    });
    p.glint(101, 26, 7);
    p.glint(19, 30, 4.4);
  },

  // Three instant prints fanned from one hand: a snowy mountain at dusk, a tree in blossom, and a sunny hillside in front.
  photos: (p) => {
    p.ground(38);
    const print = (turn: number, picture: () => void): void =>
      p.group(`rotate(${turn} 60 112)`, () => {
        p.lip(box(36, 30, 48, 60, 3), PRINT, 2.2, 1);
        picture();
      });
    print(-21, () => {
      p.fill(box(40.5, 34.5, 39, 41, 1.5), VALLEY.goldLight);
      p.fill(poly(40.5, 75.5, 53, 51, 61, 62, 67, 55, 79.5, 75.5), '#8e88a8');
      p.fill(poly(50, 57, 53, 51, 56, 57), VALLEY.snow);
    });
    print(19, () => {
      p.fill(box(40.5, 34.5, 39, 41, 1.5), VALLEY.blossom);
      p.fill(box(58.5, 58, 3, 17.5, 1.2), VALLEY.trunk);
      p.fill(circle(60, 54, 11), VALLEY.leaf);
    });
    print(-4, () => {
      p.fill(box(40.5, 34.5, 39, 41, 1.5), '#9fd3ea');
      p.fill(circle(70, 45, 6), '#f7c63c');
      p.fill('M40.5 65C49 57 58 58 66 63C71 60 75 59 79.5 60V75.5H40.5Z', VALLEY.leafLight);
      p.fill('M40.5 70C51 64 62 65 79.5 71V75.5H40.5Z', VALLEY.leaf);
      // A caption still to be written on the print's foot.
      p.fill(box(43, 81, 22, 3, 1.5), PRINT[1]);
    });
    p.glint(99, 28, 6);
    p.glint(17, 33, 4);
  },

  // A teal typewriter with a page rolled in: three lines typed and the red caret waiting for the next word.
  write: (p) => {
    p.ground(44);
    p.fill(box(36, 12, 48, 42, 2), PAPER[2]);
    p.fill(box(42, 20, 26, 3, 1.5) + box(42, 27, 34, 3, 1.5) + box(42, 34, 18, 3, 1.5), PAPER[1]);
    p.fill(box(62.5, 32.5, 2.4, 6, 1.2), RED[0]);
    p.line('M13 45L6 38', STEEL[1], 3.2);
    p.fill(circle(6, 38, 2.8), STEEL[0]);
    p.lip(box(20, 46, 80, 11, 5.5), SLATE, 2.5);
    p.lip(circle(17, 51.5, 6.5) + circle(103, 51.5, 6.5), SLATE, 2.5);
    p.fill(circle(15.5, 49.5, 2) + circle(101.5, 49.5, 2), SLATE[2]);
    p.lip('M30 57H90C95 57 98 60 99 65L104 89C105 95 102 98 96 98H24C18 98 15 95 16 89L21 65C22 60 25 57 30 57Z', TEAL, 4);
    p.fill(box(28, 60, 30, 3.4, 1.7), TEAL[2]);
    let keys = '';
    for (let i = 0; i < 7; i++) keys += circle(31 + i * 8.3, 71, 3.3);
    for (let i = 0; i < 7; i++) keys += circle(35.2 + i * 8.3, 80, 3.3);
    keys += box(40, 86.5, 40, 5, 2.5);
    p.lip(keys, KEY, 1.5);
    p.lip(circle(89.1, 71, 3.3), RED, 1.5);
    p.glint(100, 20, 6);
    p.glint(24, 26, 4);
  },
};

/**
 * One way's picture on the 120-unit canvas. Decorative and hidden from screen readers unless given a `title`, since
 * its tile says the way in words.
 */
export function postWaySvg(opts: PostWayArtOptions): string {
  const { way, dark = false } = opts;
  const draw = Object.prototype.hasOwnProperty.call(PICTURES, way) ? PICTURES[way] : undefined;
  if (!draw) throw new RangeError(`art: no picture for the way in ${String(way)}`);
  const size = opts.size ?? CANVAS;
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError(`art: size must be a positive number, got ${String(size)}`);
  const prefix = prefixFor(opts.idPrefix, 'post-way', way, dark);
  const painter = new Painter(dark);
  draw(painter);
  const label = opts.title
    ? ` role="img" aria-labelledby="${prefix}t"><title id="${prefix}t">${escapeXml(opts.title)}</title>`
    : ' aria-hidden="true" focusable="false">';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}"${label}${painter}</svg>`;
}
