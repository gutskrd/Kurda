/**
 * The three ways into a post, one small picture each for the chooser's tiles: a silver-topped camera, a fan of prints
 * and an olive typewriter with a page in it. Drawn like the stickers (stickers.ts): chunky forms each shaded gently
 * from light to deep on a darker lip, one glint of light, standing on a soft shade over a clear ground so it sits on a
 * tile in either scheme. On a dark tile the colours move toward the dusk and the darkest are lifted.
 */
import { CANVAS, escapeXml, n2, prefixFor } from './svg.js';
import { VALLEY, dusk, ellipsePath } from './valley.js';
import { softStar } from './paint.js';
import { box, night, oval, poly } from './word-pictures.js';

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

/** A form's colours: its face from top to bottom, and the lip it stands on. */
type Tone = readonly [top: string, bottom: string, lip: string];

const SILVER: Tone = ['#f6f8fb', '#b9c1cc', '#8a93a1'];
const CORAL: Tone = ['#ff7666', '#d93d40', '#ad2c35'];
const GOLD: Tone = ['#ffe07a', '#f0a51e', '#c27c0e'];
const GLASS: Tone = ['#6e8ff0', '#2c3286', '#1d2160'];
const OLIVE: Tone = ['#9aa65c', '#5d6a2e', '#424b1e'];
const PLATEN: Tone = ['#4b4e5a', '#24262e', '#16171c'];
const PRINT: Tone = ['#ffffff', '#ebe4d6', '#cfc4ae'];
const PAGE: Tone = ['#ffffff', '#f1ebdd', '#d8ceb8'];
const KEYCAP: Tone = ['#fffdf6', '#e4dac4', '#a69d8b'];

const circle = (cx: number, cy: number, r: number): string => ellipsePath(cx, cy, r, r);

/** Fills, every colour given as the day's and shown as the tile needs, runs of colour kept as gradients of its own. */
class Painter {
  private out = '';
  private defs = '';
  private runs = 0;

  constructor(
    readonly dark: boolean,
    private readonly prefix: string,
  ) {}

  private c(hex: string): string {
    return this.dark ? night(hex) : hex;
  }

  fill(d: string, hex: string, more = ''): void {
    this.out += `<path d="${d}" fill="${this.c(hex)}"${more}/>`;
  }

  /** A form shaded gently from `top` to `bottom`. */
  run(d: string, top: string, bottom: string, more = ''): void {
    const id = `${this.prefix}r${this.runs++}`;
    this.defs += `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${this.c(top)}"/><stop offset="1" stop-color="${this.c(bottom)}"/></linearGradient>`;
    this.out += `<path d="${d}" fill="url(#${id})"${more}/>`;
  }

  /** A form on its own lip, as the stickers stand: the shape in its lip colour moved down, its shaded face over it. */
  lip(d: string, t: Tone, down: number): void {
    this.fill(d, t[2], ` transform="translate(0 ${n2(down)})"`);
    this.run(d, t[0], t[1]);
  }

  /** A patch of light on glass or gloss. */
  light(d: string, opacity: number): void {
    this.out += `<path d="${d}" fill="#ffffff" fill-opacity="${n2(opacity)}"/>`;
  }

  /** A line that is a line: a lever. */
  line(d: string, hex: string, width: number): void {
    this.out += `<path d="${d}" fill="none" stroke="${this.c(hex)}" stroke-width="${n2(width)}" stroke-linecap="round"/>`;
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
    return (this.defs ? `<defs>${this.defs}</defs>` : '') + this.out;
  }
}

const PICTURES: Record<PostWay, (p: Painter) => void> = {
  // A coral camera with a silver top: a dial and a gold shutter button on it, a deep glass lens catching the light.
  camera: (p) => {
    p.ground(42);
    p.group('rotate(-6 60 72)', () => {
      p.lip(box(22, 26, 20, 11, 3.5), SILVER, 2);
      p.lip(box(77, 25, 16, 10, 3.5), GOLD, 2);
      p.lip(box(13, 33, 94, 26, 13), SILVER, 2.5);
      p.run(box(20, 38, 15, 8, 3), '#5b6f99', '#25304f');
      p.light(box(22, 39.5, 6, 2.2, 1.1), 0.7);
      p.run(box(87, 38, 13, 8, 3), '#fff7d8', '#f0cf73');
      p.lip(box(13, 47, 94, 51, 14), CORAL, 4);
      p.light(box(21, 52, 24, 3.6, 1.8), 0.32);
      p.lip(circle(60, 72, 26), SILVER, 3);
      p.run(circle(60, 72, 20.5), '#3a3d4a', '#14151b');
      p.lip(circle(60, 72, 15), GLASS, 0);
      p.run(circle(60, 72, 8), '#2f3590', '#171a4e');
      p.light(oval(53, 65, 6, 3.4, -38), 0.78);
      p.light(circle(67, 79, 2.2), 0.45);
    });
    p.glint(102, 22, 7);
    p.glint(18, 26, 4.4);
  },

  // Three prints fanned from one hand: a dusk over the hills, a tree in blossom, and a bright mountain day in front.
  photos: (p) => {
    p.ground(38);
    const print = (turn: number, picture: () => void): void =>
      p.group(`rotate(${turn} 60 112)`, () => {
        p.lip(box(35, 26, 50, 62, 4), PRINT, 2.4);
        picture();
      });
    print(-20, () => {
      p.run(box(40, 31, 40, 42, 2), '#ffc07a', '#ff7f8e');
      p.run(poly(40, 73, 52, 56, 62, 66, 69, 59, 80, 73), '#9c7fcf', '#6c58a8');
    });
    print(18, () => {
      p.run(box(40, 31, 40, 42, 2), '#ffd6e4', '#f5a6c3');
      p.fill(box(58.4, 55, 3.2, 18, 1.4), VALLEY.trunk);
      p.run(circle(60, 50, 11.5), '#ff9fc0', '#ec6f9c');
    });
    print(-3, () => {
      p.run(box(40, 31, 40, 42, 2), '#6cc4ff', '#c6eaff');
      p.run(circle(71, 41.5, 5.6), '#ffe37a', '#ffb52e');
      p.run(poly(40, 73, 54, 48, 63, 60, 68, 54, 80, 73), '#8e93e8', '#5a5fc0');
      p.fill(poly(51, 53.3, 54, 48, 57, 53.3, 55, 52, 54, 54, 52.4, 52), '#ffffff');
      p.run('M40 64C49 57 58 58 66 63C71 60 76 59 80 60V73H40Z', '#9be37f', '#4fae5c');
      // A caption still to be written on the print's foot.
      p.fill(box(42, 78, 22, 3.2, 1.6), PRINT[2]);
    });
    p.glint(100, 24, 6.4);
    p.glint(17, 30, 4.2);
  },

  // An olive typewriter with a page rolled in: three lines typed, the red caret waiting, two small lights awake.
  write: (p) => {
    p.ground(45);
    p.lip(box(35, 7, 50, 46, 2.5), PAGE, 1.5);
    p.fill(box(41, 15, 26, 3.2, 1.6) + box(41, 22.5, 34, 3.2, 1.6) + box(41, 30, 18, 3.2, 1.6), '#cfc3a6');
    p.fill(box(61.5, 28.6, 2.6, 6.2, 1.3), '#e0473f');
    p.line('M12 42L5 33', SILVER[1], 3.4);
    p.run(circle(5, 33, 3.2), SILVER[0], SILVER[1]);
    p.lip(box(17, 44, 86, 12, 6), PLATEN, 2.2);
    p.light(box(24, 46, 40, 2.4, 1.2), 0.22);
    p.lip(circle(14.5, 50, 7.2) + circle(105.5, 50, 7.2), SILVER, 2.2);
    p.lip('M30 56H90C95 56 98 59 99 64L104 89C105 95 102 98 96 98H24C18 98 15 95 16 89L21 64C22 59 25 56 30 56Z', OLIVE, 4);
    p.run(box(44, 58.5, 32, 6.4, 3.2), '#3a3f22', '#262a16');
    p.light(box(25, 60, 14, 3, 1.5), 0.3);
    p.fill(circle(86, 61.7, 1.9), '#ffb43a');
    p.fill(circle(92, 61.7, 1.9), '#ff5a4a');
    let rims = '';
    let caps = '';
    for (let i = 0; i < 8; i++) rims += circle(28.5 + i * 9, 72, 4.2);
    for (let i = 0; i < 7; i++) rims += circle(33 + i * 9, 81.5, 4.2);
    for (let i = 0; i < 8; i++) caps += circle(28.5 + i * 9, 71.6, 3.2);
    for (let i = 0; i < 7; i++) caps += circle(33 + i * 9, 81.1, 3.2);
    p.lip(rims + box(39, 87.6, 42, 6.4, 3.2), SILVER, 1.2);
    p.run(caps + box(40.2, 88.6, 39.6, 4.4, 2.2), KEYCAP[0], KEYCAP[1]);
    p.run(circle(91.5, 71.6, 3.2), '#ff7a6a', '#d63b3b');
    p.glint(101, 18, 6.4);
    p.glint(23, 22, 4.2);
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
  const painter = new Painter(dark, prefix);
  draw(painter);
  const label = opts.title
    ? ` role="img" aria-labelledby="${prefix}t"><title id="${prefix}t">${escapeXml(opts.title)}</title>`
    : ' aria-hidden="true" focusable="false">';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}"${label}${painter}</svg>`;
}
