/**
 * What the rankings' podium wears: a small crown for whoever leads, and a laurel rising round the first place's
 * number. Flat gold, one shade under one light, so both read on the deep green above and on either page.
 */
import { GOLD } from './palette.js';
import { leaf } from './paint.js';
import { circ } from './icons.js';
import { roundPath } from './geometry.js';
import { checkSize, n, pt, type Pt } from './svg.js';

const svg = (width: number, height: number, box: string, body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${body}</svg>`;

/** The crown's canvas, wider than high. */
export const PODIUM_CROWN_BOX = { width: 48, height: 34 } as const;

/** The leader's crown, `size` wide: three soft peaks with a bead on each, over a darker band. */
export function podiumCrownSvg(size = 32): string {
  checkSize(size, 32);
  const { width: w, height: h } = PODIUM_CROWN_BOX;
  const body = roundPath(
    [
      [8, 31],
      [4.5, 11],
      [15.5, 18],
      [24, 6],
      [32.5, 18],
      [43.5, 11],
      [40, 31],
    ],
    [3, 2.2, 2.4, 2.6, 2.4, 2.2, 3],
  );
  // The band follows the crown's own sides, so nothing of it stands past them.
  const band = roundPath(
    [
      [7, 25.2],
      [41, 25.2],
      [40, 31],
      [8, 31],
    ],
    [0.4, 0.4, 3, 3],
  );
  return svg(
    size,
    Math.round((size * h) / w),
    `0 0 ${w} ${h}`,
    `<path d="${body}" fill="${GOLD.mid}"/><path d="${band}" fill="${GOLD.dark}"/>` +
      `<path d="${circ(4.8, 9.4, 2.9)}${circ(24, 4.4, 3.4)}${circ(43.2, 9.4, 2.9)}" fill="${GOLD.light}"/>`,
  );
}

/** The laurel's canvas: room for a number in the middle. */
export const PODIUM_LAUREL_BOX = { width: 96, height: 56 } as const;

/** Two laurel branches, `size` wide, leaning in round an empty middle. `colour` is the gold the page's own ink allows. */
export function podiumLaurelSvg(size: number, colour: string): string {
  checkSize(size, 96);
  const { width: w, height: h } = PODIUM_LAUREL_BOX;
  const leaves: string[] = [];
  const stems: string[] = [];
  for (const side of [-1, 1] as const) {
    // A branch bowed outward: up from the foot near the middle, out, and in again at the tip.
    const at = (t: number): Pt => [w / 2 + side * (13 + 20 * Math.sin(Math.PI * (0.16 + 0.62 * t))), h - 5 - 44 * t];
    const along = (t: number): Pt => {
      const [a, b] = [at(Math.max(0, t - 0.02)), at(Math.min(1, t + 0.02))];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    };
    const lean = (u: Pt, deg: number): Pt => {
      const a = (deg * Math.PI) / 180;
      return [u[0] * Math.cos(a) - u[1] * Math.sin(a), u[0] * Math.sin(a) + u[1] * Math.cos(a)];
    };
    stems.push(`M${Array.from({ length: 9 }, (_, i) => pt(at((i / 8) * 0.97))).join('L')}`);
    for (let i = 0; i < 5; i++) {
      const t = 0.2 + i * 0.165;
      const taper = 1 - 0.3 * (i / 4);
      for (const turn of [-34, 34]) leaves.push(leaf(at(t), lean(along(t), turn), 11 * taper, 2.9 * taper));
    }
    leaves.push(leaf(at(0.96), along(0.96), 8.4, 2.3));
  }
  return svg(
    size,
    Math.round((size * h) / w),
    `0 0 ${w} ${h}`,
    `<path d="${stems.join('')}" fill="none" stroke="${colour}" stroke-width="${n(1.8)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${leaves.join('')}" fill="${colour}"/>`,
  );
}
