/**
 * The four answers to "Kurdish and you" (kurdish-sign.ts), one small picture each: a leaf-green bubble with lines of
 * writing, Hevalo listening with his eyes shut, the same bubble with a voice in it, and a seedling. All four are the same size
 * and as strong as each other, since none of them is a step below another. Painted as the ways to share are (post-ways.ts).
 */
import { HEVALO_EARS_IN, HEVALO_FIGURE } from '../characters/hevalo.js';
import { curve } from '../characters/pen.js';
import { KURDISH_SIGNS, type KurdishSign } from '../kurdish-sign.js';
import { Painter, type Tone } from './post-ways.js';
import { CANVAS, escapeXml, n2, prefixFor } from './svg.js';
import { box, oval } from './word-pictures.js';

export interface KurdishSignArtOptions {
  sign: KurdishSign;
  dark?: boolean;
  size?: number;
  /** The accessible label; without one the picture is decorative and hidden, since the words stand beside it. */
  title?: string;
  idPrefix?: string;
}

const LEAF: Tone = ['#8fd873', '#4fa552', '#377f41'];
const HONEY: Tone = ['#ffd27a', '#ee9a35', '#c27420'];
const SOIL: Tone = ['#a9714a', '#7a4c2e', '#5c3820'];
const WORDS = '#ffffff';
/** Hevalo's inner ears, his nose and shut eyes, and his antlers light enough to stand out on a dark page. */
const INNER = '#f2d3a6';
const ANTLER = '#7a5347';
const FACE = '#5c342b';
/** His antlers, ears, head and muzzle, from the figure he is when far off. */
const FAR_HEAD = HEVALO_FIGURE.slice(-3);

/** A speech bubble, its tail toward whoever speaks. */
const bubble = 'M34 14H86C98 14 106 22 106 34V62C106 74 98 82 86 82H60L40 98C37 100.4 33 98.6 33 94.6V82C21 81.6 14 73.6 14 62V34C14 22 22 14 34 14Z';

const PICTURES: Record<KurdishSign, (p: Painter) => void> = {
  speak: (p) => {
    p.ground(36, 107);
    p.lip(bubble, LEAF, 4);
    p.lit(() => p.fill(box(32, 31, 56, 7.5, 3.7) + box(32, 45, 42, 7.5, 3.7) + box(32, 59, 50, 7.5, 3.7), WORDS));
  },

  // Hevalo with his eyes shut, all ears, as he is when somebody tells him something.
  hear: (p) => {
    p.ground(33, 107);
    p.lit(() =>
      p.group('translate(3 14) scale(0.178)', () => {
        FAR_HEAD.forEach(({ shapes, colour }, i) => p.fill(shapes.map((s) => curve(s)).join(''), i === 0 ? ANTLER : colour));
        p.fill(HEVALO_EARS_IN.join(''), INNER);
        p.line('M138 306C152 330 186 330 200 306M310 306C324 330 358 330 372 306', FACE, 17);
        p.fill('M212 392C212 372 298 372 298 392C298 416 274 432 255 432S212 416 212 392Z', FACE);
      }),
    );
    p.line('M100 44C105 51 105 61 100 68', HONEY[1], 6.5);
    p.line('M110 35C119 47 119 65 110 77', HONEY[1], 6.5);
  },

  voice: (p) => {
    p.ground(36, 107);
    p.lip(bubble, HONEY, 4);
    const bars = [[30, 16], [42, 34], [54, 46], [66, 26], [78, 38], [90, 14]].map(([x, h]) => box(x! - 3.6, 48 - h! / 2, 7.2, h!, 3.6)).join('');
    p.lit(() => p.fill(bars, WORDS));
  },

  start: (p) => {
    p.ground(38, 105);
    p.line('M60 92C60 78 59 68 60 52', LEAF[2], 6);
    p.lip('M60 58C40 60 22 48 17 25C16 21 18.6 18.4 22.4 19C44 22 58 36 60 58Z', LEAF, 2.6);
    p.lip('M60 50C60 30 74 14 97 11C101 10.6 103.6 13.4 102.8 17.2C98.6 38 82 51 60 50Z', LEAF, 2.6);
    p.fill('M57 53C48 44 38 36 28 29C40 34 51 42 59 51ZM63 46C71 37 81 28 92 21C82 30 73 39 65 48Z', LEAF[2]);
    p.lip('M22 100C26 86 42 80 60 80S94 86 98 100C99 103.4 97 105 93.6 105H26.4C23 105 21 103.4 22 100Z', SOIL, 1.5);
    p.light(oval(44, 90, 9, 2.2, -14), 0.2);
  },
};

/** One answer's picture on the 120-unit canvas; decorative and hidden from screen readers unless given a `title`. */
export function kurdishSignSvg(opts: KurdishSignArtOptions): string {
  const { sign, dark = false } = opts;
  if (!KURDISH_SIGNS.includes(sign)) throw new RangeError(`art: no picture for the sign ${String(sign)}`);
  const size = opts.size ?? CANVAS;
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError(`art: size must be a positive number, got ${String(size)}`);
  const prefix = prefixFor(opts.idPrefix, 'kurdish-sign', sign, dark);
  const painter = new Painter(dark, prefix);
  PICTURES[sign](painter);
  const label = opts.title
    ? ` role="img" aria-labelledby="${prefix}t"><title id="${prefix}t">${escapeXml(opts.title)}</title>`
    : ' aria-hidden="true" focusable="false">';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${CANVAS} ${CANVAS}"${label}${painter}</svg>`;
}
