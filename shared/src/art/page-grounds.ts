/**
 * The painted pages words stand on when a post has no picture: twelve calm places from Kurdish life, in flat planes with
 * the detail kept to the top and the foot so the middle stays quiet for words. Drawn for the shape asked for, from a
 * phone's whole screen, with plain ground left at the foot for a name and the bar, to a small tile on a profile.
 */
import { sunRing } from './sun-ring.js';
import { n, seeded } from './svg.js';

export const PAGE_GROUNDS = ['kilim', 'dawn', 'meadow', 'night', 'pomegranate', 'river', 'wheat', 'indigo', 'snow', 'poplars', 'tea', 'sky'] as const;
export type PageGround = (typeof PAGE_GROUNDS)[number];

export interface PageGroundLook {
  /** The colour behind it while it is drawn, and round it. */
  colour: string;
  /** Whether words on it are light or dark: 4.5 to 1 against every plane they can stand on. */
  ink: 'light' | 'dark';
}

export const PAGE_GROUND_LOOK: Readonly<Record<PageGround, PageGroundLook>> = {
  kilim: { colour: '#8A2B27', ink: 'light' },
  dawn: { colour: '#BF4F35', ink: 'light' },
  meadow: { colour: '#3F7D50', ink: 'light' },
  night: { colour: '#14313B', ink: 'light' },
  pomegranate: { colour: '#F2E2C6', ink: 'dark' },
  river: { colour: '#1F5F66', ink: 'light' },
  wheat: { colour: '#E7C08A', ink: 'dark' },
  indigo: { colour: '#1E3A52', ink: 'light' },
  snow: { colour: '#D5E5EC', ink: 'dark' },
  poplars: { colour: '#A9502F', ink: 'light' },
  tea: { colour: '#255A45', ink: 'light' },
  sky: { colour: '#A9D3E6', ink: 'dark' },
};

/** The width every page is painted in; its height follows the shape asked for. */
const W = 1000;
/** How far past either edge a foot is painted, so a foot drawn smaller on a tile still reaches both. */
const OUT = 820;
/** From there its ground goes on level, as far as a page that is seen wider shows of it. */
const FAR = 1900;

const rect = (x: number, y: number, w: number, h: number, fill: string, r = 0): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${n(r)}"` : ''} fill="${fill}"/>`;
const path = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
const line = (d: string, stroke: string, width: number): string => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"/>`;
const disc = (x: number, y: number, r: number, fill: string): string => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"/>`;
/** Many small round spots of one colour, as one path. */
const spots = (list: readonly (readonly [number, number, number])[], fill: string): string => path(list.map(([x, y, r]) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`).join(''), fill);
const oval = (x: number, y: number, rx: number, ry: number, fill: string): string => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"/>`;
const at = (x: number, y: number, s: number, turn: number, inner: string): string => `<g transform="translate(${n(x)} ${n(y)})${turn ? ` rotate(${n(turn)})` : ''} scale(${n(s)})">${inner}</g>`;

/** What stands on the foot of the page, measured up from it (y is negative), a little smaller on a squat page. */
const foot = (h: number, s: number, inner: string): string => `<g transform="translate(${n(W / 2 - (W / 2) * s)} ${n(h)}) scale(${n(s)})">${inner}</g>`;
/** What hangs from the top of the page. */
const top = (s: number, inner: string): string => `<g transform="translate(${n(W / 2 - (W / 2) * s)} 0) scale(${n(s)})">${inner}</g>`;

/** How a page is laid out, in its own units: see `PageGroundBox`. */
interface Lay {
  h: number;
  /** The scale of what stands on the foot and hangs from the top. */
  s: number;
  /** The height of the plain ground under the painting. */
  bed: number;
  /** From here to the right edge nothing stands that a button would be lost on. */
  edge: number;
  /** Nothing in the sky, for a page full of words. */
  low: boolean;
}

/** The painting's foot, standing on plain ground of `colour` when there is any. */
const grounded = ({ h, s, bed }: Lay, inner: string, colour: string): string =>
  foot(h - bed, s, inner) + (bed > 0 ? path(`M${-OUT} ${n(h - bed + 4)}H0C260 ${n(h - bed - 22)} 640 ${n(h - bed + 20)} ${W} ${n(h - bed - 6)}H${W + OUT}V${n(h)}H${-OUT}Z`, colour) : '');
/** Whether a thing at `x` on a foot drawn at scale `s` keeps clear of the buttons at the page's edge. */
const clearOf = ({ s, edge }: Lay) => (x: number, half: number): boolean => W / 2 + (x - W / 2) * s + half * s <= edge;

/** Land from a soft skyline down past the foot. */
const land = (skyline: string, fill: string): string => path(`${level(skyline)}V40H${-FAR}Z`, fill);
/** A skyline from edge to edge, gone on level past both. */
const level = (skyline: string): string => `${skyline.replace(/^M-?\d+ (-?\d+)/, `M${-FAR} $1H${-OUT}`)}H${W + FAR}`;

function sun(x: number, y: number, r: number, face: string, rays: string): string {
  const size = r * 3.1;
  return at(x - size / 2, y - size / 2, 1, 0, path(sunRing(size, r * 2.12).up, rays)) + disc(x, y, r, face);
}

const cloud = (x: number, y: number, s: number, fill: string): string =>
  at(x, y, s, 0, path('M0 0c-34 0-52-22-48-46 4-22 24-34 46-32 8-34 40-54 76-48 30 4 50 26 56 52 34-6 62 12 62 42 0 20-16 32-38 32Z', fill));

/** A stepped diamond, as woven. */
function diamond(x: number, y: number, r: number): string {
  const s = r / 3;
  let d = `M${n(x - s / 2)} ${n(y - r)}`;
  for (const [dx, dy] of [[s, 0], [0, s], [s, 0], [0, s], [s, 0], [0, 2 * s], [-s, 0], [0, s], [-s, 0], [0, s], [-s, 0], [0, -s], [-s, 0], [0, -s], [-s, 0], [0, -2 * s], [s, 0], [0, -s], [s, 0]] as const) d += dx ? `h${n(dx)}` : `v${n(dy)}`;
  return `${d}Z`;
}

interface Weave { field: string; dark: string; light: string; second: string; edge: string }

/** One end of a kilim: its fringe side at y 0, then a plain stripe, teeth, a row of diamonds, teeth and a thin line. */
function kilimEnd(c: Weave, shift: number): string {
  const out = [rect(-FAR, 0, W + 2 * FAR, 34, c.edge), rect(-FAR, 34, W + 2 * FAR, 10, c.light), rect(-FAR, 44, W + 2 * FAR, 226, c.dark)];
  const teeth = (y: number, dir: number): string => {
    let d = `M${-OUT} ${y}`;
    for (let x = -OUT; x < W + OUT; x += 50) d += `l25 ${26 * dir}l25 ${-26 * dir}`;
    return path(`${d}Z`, c.light);
  };
  out.push(teeth(56, 1), teeth(258, -1));
  // Every diamond of a colour is one path, so a wall of small pages stays light to draw.
  const row = (r: number, which: (i: number) => boolean): string => Array.from({ length: 13 }, (_, k) => k - 4).filter(which).map((i) => diamond(i * 200 + shift, 157, r)).join('');
  out.push(path(row(72, (i) => i % 2 === 0), c.light), path(row(72, (i) => i % 2 !== 0), c.second), path(row(42, () => true), c.field), path(row(15, () => true), c.light));
  out.push(rect(-FAR, 270, W + 2 * FAR, 10, c.light), rect(-FAR, 292, W + 2 * FAR, 8, c.second));
  return out.join('');
}

/** As tall as this, a page has room for a kilim's lower end under what stands on its foot; a tile does not. */
const BOTH_ENDS = 1500;
/** A kilim's lower end lies along the page's edge, under the plain weave a name stands on. */
const woven = (c: Weave) => ({ h, s, bed }: Lay): string =>
  rect(-OUT, 0, W + 2 * OUT, h, c.field) +
  top(s, kilimEnd(c, 0)) +
  (bed > 0 && h < BOTH_ENDS ? '' : foot(h, bed > 0 ? Math.min(s, (bed * 0.5) / 300) : s, `<g transform="scale(1 -1)">${kilimEnd(c, 100)}</g>`));

function dawn(lay: Lay): string {
  const { h, low } = lay;
  return rect(-OUT, 0, W + 2 * OUT, h, '#BF4F35') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.24)}H${W}C700 ${n(h * 0.3)} 320 ${n(h * 0.21)} 0 ${n(h * 0.27)}H${-OUT}Z`, '#A8412C')
    + grounded(lay, [
      // the bright strip of sky lies low, under the words
      land(`M${-OUT} -650C-200 -700 700 -610 ${W + OUT} -690`, '#E98A5C'),
      low ? '' : sun(500, -500, 110, '#FBE2A6', '#F6C777'),
      land(`M${-OUT} -430L-260 -560-90 -430 80 -590 200 -500 330 -640 480 -490 640 -600 790 -480 960 -610 1130 -470 1300 -580 ${W + OUT} -420`, '#8F3B33'),
      land(`M${-OUT} -300C-200 -400 60 -330 260 -370S700 -420 ${W + OUT} -300`, '#6E2B2A'),
      land(`M${-OUT} -170C100 -240 560 -130 ${W + OUT} -210`, '#4F2022'),
    ].join(''), '#4F2022');
}

const tulip = (x: number, y: number, s: number, lean: number, petal: string): string =>
  at(x, y, s, lean, line('M0 0C4-40 2-70 0-104', '#1F4F31', 9) + path('M2-22c22-14 40-14 54-40-28-4-50 8-54 40Z', '#1F4F31') + path('M0-98c-28 0-36-26-30-62l18 16 12-22 12 22 18-16c6 36-2 62-30 62Z', petal));

function meadow(lay: Lay): string {
  const { h } = lay;
  const free = clearOf(lay);
  const r = seeded('page-meadow');
  const flowers = Array.from({ length: 15 }, (_, i) => {
    const x = -380 + i * 126 + r() * 40;
    const drawn = tulip(x, -70 - r() * 70, 1 + r() * 0.5, -9 + r() * 18, i % 3 === 1 ? '#EB8064' : '#D4463F');
    return free(x, 50) ? drawn : '';
  });
  return rect(-OUT, 0, W + 2 * OUT, h, '#3F7D50') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.16)}H${W}C760 ${n(h * 0.24)} 420 ${n(h * 0.12)} 0 ${n(h * 0.21)}H${-OUT}Z`, '#35704A')
    + grounded(lay, [land(`M${-OUT} -520C-100 -620 420 -470 800 -560S1300 -520 ${W + OUT} -560`, '#36704A'), land(`M${-OUT} -300C0 -390 500 -250 ${W + OUT} -340`, '#2C5E3D'), flowers.join('')].join(''), '#2C5E3D');
}

function night(lay: Lay): string {
  const { h, s, low } = lay;
  const r = seeded('page-night');
  const stars = spots(Array.from({ length: 34 }, () => [r() * W, (0.02 + r() * 0.2) * h, 2.6 + r() * 3.6] as const), '#CFE0DE');
  const house = (x: number, y: number, w: number, high: number): string => rect(x, y, w, high, '#0C2126');
  return rect(-OUT, 0, W + 2 * OUT, h, '#14313B') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.3)}H${W}C660 ${n(h * 0.36)} 330 ${n(h * 0.28)} 0 ${n(h * 0.33)}H${-OUT}Z`, '#0F2730') + (low ? '' : stars)
    + (low ? '' : top(s, path('M812 330a122 122 0 1 0 74 214a142 142 0 0 1-74-214Z', '#F2E4B8')))
    + grounded(lay, [
      land(`M${-OUT} -420L-300 -590-130 -460 60 -660 250 -480 420 -620 560 -500 760 -700 940 -500 1160 -620 ${W + OUT} -440`, '#1D4650'),
      land(`M${-OUT} -330C-100 -400 260 -310 520 -380S1200 -400 ${W + OUT} -330`, '#173A40'),
      house(120, -330, 120, 120), house(230, -360, 104, 150), house(330, -318, 140, 110), house(470, -345, 90, 140),
      rect(156, -292, 26, 36, '#F0B75A'), rect(270, -322, 26, 36, '#F0B75A'), rect(396, -280, 26, 36, '#F0B75A'),
      land(`M${-OUT} -220C0 -280 460 -200 ${W + OUT} -260`, '#10292E'),
    ].join(''), '#10292E');
}

const fruit = (x: number, y: number, s: number, turn: number): string =>
  at(x, y, s, turn, path('M-14-66l-12-34 18 10 8-16 8 16 18-10-12 34Z', '#9E2A2B') + disc(0, 0, 72, '#BE3A34') + path('M-72 0a72 72 0 0 0 113 59C-6 62-46 30-48-54A72 72 0 0 0-72 0Z', '#A22F2D') + line('M18-46c18 6 30 20 34 38', '#DE6A55', 10));
const leaf = (x: number, y: number, s: number, turn: number, fill: string): string => at(x, y, s, turn, path('M0 0C10-34 40-58 104-60 96-14 62 14 0 0Z', fill));

function pomegranate(lay: Lay): string {
  const { h, s, low } = lay;
  const spray = (dir: number): string => `<g transform="scale(${dir} 1)">${[
    line('M-40 -30C120 40 250 60 420 190', '#7B5236', 16), line('M190 70C230 150 230 210 210 290', '#7B5236', 11), line('M420 190C470 240 490 290 492 340', '#7B5236', 9),
    ...[[60, 24, 1.1, 40], [130, 50, 1.2, -52], [250, 86, 1.25, 34], [300, 116, 1.1, -58], [222, 190, 1.1, 60], [216, 176, 1.05, -128], [380, 160, 1.15, 20], [440, 214, 1, -40], [474, 276, 1, 66]].map(([x, y, k, a], i) => leaf(x!, y!, k!, a!, i % 2 ? '#5E8B4E' : '#48764A')),
    fruit(206, 356, 1, 180), fruit(496, 398, 0.8, 172),
  ].join('')}</g>`;
  return rect(-OUT, 0, W + 2 * OUT, h, '#F2E2C6') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.3)}H${W}C660 ${n(h * 0.38)} 320 ${n(h * 0.24)} 0 ${n(h * 0.33)}H${-OUT}Z`, '#EED7B2')
    + (low ? '' : top(s, at(W, 0, 1.02, 0, spray(-1))))
    + grounded(lay, lay.bed > 0 ? '' : at(-30, 0, 1.15, 0, `<g transform="scale(1 -1)">${spray(1)}</g>`), '#EED7B2');
}

function river(lay: Lay): string {
  const { h } = lay;
  const arch = (x: number, r: number): string => `M${x - r} 0V-150A${r} ${r} 0 0 1 ${x + r} -150V0Z`;
  return rect(-OUT, 0, W + 2 * OUT, h, '#1F5F66') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.2)}H${W}C720 ${n(h * 0.27)} 300 ${n(h * 0.15)} 0 ${n(h * 0.24)}H${-OUT}Z`, '#2B757A')
    + grounded(lay, [
      land(`M${-OUT} -520L-250 -690-60 -560 160 -760 360 -580 560 -700 760 -560 980 -720 1200 -560 ${W + OUT} -640`, '#184F57'),
      land(`M${-OUT} -430C-100 -500 300 -420 640 -480S1200 -470 ${W + OUT} -430`, '#123F45'),
      `<path d="${level(`M${-OUT} -300C-100 -330 200 -470 500 -470S1100 -330 ${W + OUT} -300`)}V-60H${-FAR}Z${arch(500, 150)}${arch(140, 92)}${arch(860, 92)}" fill="#C9B48C" fill-rule="evenodd"/>`,
      line(level(`M${-OUT} -300C-100 -330 200 -470 500 -470S1100 -330 ${W + OUT} -300`), '#E4D3AE', 26),
      land(`M${-OUT} -110C-200 -150 100 -90 400 -120S1000 -150 ${W + OUT} -110`, '#3E9AA0'),
      line('M150 -66h190M560 -40h230M-60 -24h140M820 -84h120', '#7CC3C4', 11),
    ].join(''), '#1B565C');
}

/** One ear of wheat on its stalk, bowed by its own weight. */
const ear = (x: number, y: number, s: number, lean: number, gold: string, stalk: string): string =>
  at(x, y, s, lean, line('M0 0C6-90 4-170-6-250', stalk, 8) + path(`${Array.from({ length: 5 }, (_, i) => `M${-6 - i} ${-228 - i * 30}c-30-8-36-30-30-54 24 6 34 24 30 54Zm0 0c30-8 36-30 30-54-24 6-34 24-30 54Z`).join('')}M-11 -376c-14-16-14-34 0-54 14 20 14 38 0 54Z`, gold));

function wheat(lay: Lay): string {
  const { h, s, low } = lay;
  const free = clearOf(lay);
  const r = seeded('page-wheat');
  const row = (count: number, y: number, k: number, gold: string, stalk: string): string => Array.from({ length: count }, (_, i) => {
      const x = -420 + ((W + 840) / count) * (i + r() * 0.7);
      const drawn = ear(x, y + r() * 50, k * (0.86 + r() * 0.3), -10 + r() * 22, gold, stalk);
      return free(x, 80) ? drawn : '';
    }).join('');
  const swallow = (x: number, y: number, k: number, turn: number): string => at(x, y, k, turn, path('M0 0C-40-34-90-44-140-26-96-22-66-6-40 22-54 34-70 52-84 80-54 58-28 46 0 44 28 46 54 58 84 80 70 52 54 34 40 22 66-6 96-22 140-26 90-44 40-34 0 0Z', '#5B3A2B'));
  return rect(-OUT, 0, W + 2 * OUT, h, '#E7C08A') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.22)}H${W}C680 ${n(h * 0.3)} 320 ${n(h * 0.18)} 0 ${n(h * 0.26)}H${-OUT}Z`, '#EFD0A0')
    + (low ? '' : top(s, swallow(770, 330, 0.8, -14) + swallow(610, 420, 0.5, 10)))
    + grounded(lay, [land(`M${-OUT} -420C-100 -500 420 -390 ${W + OUT} -470`, '#DDAE6E'), row(13, -110, 0.92, '#C98F45', '#A8733A'), land(`M${-OUT} -130C0 -170 500 -100 ${W + OUT} -160`, '#B97F40'), row(11, 20, 1.02, '#A96C31', '#8A5429')].join(''), '#D7AA68');
}

const fir = (x: number, y: number, s: number, fill: string): string => at(x, y, s, 0, rect(-9, -40, 18, 44, '#5A4638') + path('M0-300L46-206H24L70-122H40L92-30H-92L-40-122H-70L-24-206H-46Z', fill) + path('M0-300L46-206C24-216 6-212-10-224ZM24-206L70-122C44-138 20-128 0-146Z', '#F7FBFC'));

function snow(lay: Lay): string {
  const { h } = lay;
  const free = clearOf(lay);
  const r = seeded('page-snow');
  const flakes = spots(Array.from({ length: 34 }, () => [r() * W, r() * h * 0.8, 5 + r() * 7] as const), '#F7FBFC');
  return rect(-OUT, 0, W + 2 * OUT, h, '#D5E5EC') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.24)}H${W}C680 ${n(h * 0.31)} 300 ${n(h * 0.2)} 0 ${n(h * 0.28)}H${-OUT}Z`, '#C5DAE4') + flakes
    + grounded(lay, [
      land(`M${-OUT} -430L-240 -640-60 -500 180 -760 420 -500 590 -640 760 -500 960 -700 1220 -480 ${W + OUT} -560`, '#A9C6D4'),
      path('M180 -760L286 -646 226 -662 196 -616 150 -668 88 -646ZM960 -700L1062 -606 1000 -624 966 -580 930 -632 872 -604Z', '#F7FBFC'),
      land(`M${-OUT} -330C0 -430 420 -300 ${W + OUT} -390`, '#E8F1F5'),
      fir(90, -300, 0.72, '#4C7A72'), fir(210, -318, 0.56, '#5B8A80'), free(900, 74) ? fir(900, -306, 0.8, '#4C7A72') : '',
      land(`M${-OUT} -190C100 -260 600 -150 ${W + OUT} -230`, '#F7FBFC'),
    ].join(''), '#F7FBFC');
}

function poplars(lay: Lay): string {
  const { h, s, low } = lay;
  const free = clearOf(lay);
  const r = seeded('page-poplars');
  const poplar = (x: number, y: number, k: number, fill: string, lit: string): string =>
    at(x, y, k, 0, rect(-9, -90, 18, 100, '#4A2A20') + path('M0-620C52-520 78-380 66-240 60-140 34-70 0-70S-60-140-66-240C-78-380-52-520 0-620Z', fill) + path('M0-620C52-520 78-380 66-240 60-140 34-70 0-70 26-200 34-420 0-620Z', lit));
  const leaves = Array.from({ length: 9 }, () => at(r() * W, 190 + r() * 300, 0.3 + r() * 0.22, r() * 360, path('M0 0C10-34 40-58 104-60 96-14 62 14 0 0Z', '#E0A04E')));
  return rect(-OUT, 0, W + 2 * OUT, h, '#A9502F') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.24)}H${W}C700 ${n(h * 0.3)} 320 ${n(h * 0.2)} 0 ${n(h * 0.27)}H${-OUT}Z`, '#9A4529') + (low ? '' : top(s, leaves.join('')))
    + grounded(lay, [
      land(`M${-OUT} -430C-120 -540 260 -430 600 -500S1200 -520 ${W + OUT} -440`, '#8A3B25'),
      ...[[-300, 0.8], [-170, 0.95], [40, 1], [170, 0.86], [300, 0.74], [730, 0.78], [860, 0.96], [990, 1.06], [1130, 0.9], [1290, 1]].map(([x, k], i) => free(x!, 44) ? poplar(x!, -190 - (i % 3) * 14, k! * 0.64, i % 2 ? '#D9913F' : '#CC7B35', i % 2 ? '#E5AA58' : '#DB9246') : ''),
      land(`M${-OUT} -230C0 -290 520 -190 ${W + OUT} -260`, '#6B2E20'),
    ].join(''), '#6B2E20');
}

function tea(lay: Lay): string {
  const { h } = lay;
  const glass = [
    oval(0, -36, 210, 44, '#E9DCC0'), oval(0, -46, 210, 44, '#F6EEDD'), oval(0, -50, 118, 24, '#E0D0AF'),
    path('M-72-300C-60-230-40-206-40-176S-82-104-82-76C-82-52-46-44 0-44S82-52 82-76 40-146 40-176 60-230 72-300Z', '#F9F4EA'),
    path('M-62-262C-52-214-32-198-32-172S-72-104-72-78C-72-60-42-54 0-54S72-60 72-78 32-146 32-172 52-214 62-262Z', '#A83A22'),
    oval(0, -262, 62, 13, '#C5583A'), line('M-46-226C-40-206-26-192-25-174', '#D9775A', 9),
    rect(118, -104, 46, 40, '#FFFDF7', 7), rect(150, -92, 44, 38, '#EFE6D2', 7),
  ].join('');
  const steam = line('M-26-330c-26-38 26-62 0-104s22-56 6-92M30-340c-20-30 22-50 2-88', '#7FAE95', 13);
  const row = (r: number, which: (i: number) => boolean): string => Array.from({ length: 11 }, (_, i) => i).filter(which).map((i) => diamond(-680 + i * 240, -40, r)).join('');
  const checks = path(row(46, (i) => i % 2 === 1), '#C9A668') + path(row(46, (i) => i % 2 === 0), '#8E2F2A') + path(row(20, () => true), '#255A45');
  return rect(-OUT, 0, W + 2 * OUT, h, '#255A45') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.2)}H${W}C700 ${n(h * 0.27)} 320 ${n(h * 0.16)} 0 ${n(h * 0.23)}H${-OUT}Z`, '#2F6B53')
    + grounded(lay, [land(`M${-OUT} -270H${W + OUT}`, '#7A4A2C'), rect(-FAR, -270, W + 2 * FAR, 18, '#96603A'), rect(-FAR, -150, W + 2 * FAR, 190, '#6E2320'), rect(-FAR, -150, W + 2 * FAR, 12, '#E9C58B'), checks, at(290, -170, 1.12, 0, steam + glass)].join(''), '#5C1D1B');
}

function sky(lay: Lay): string {
  const { h, s, low } = lay;
  return rect(-OUT, 0, W + 2 * OUT, h, '#A9D3E6') + path(`M${-OUT} 0H${W + OUT}V${n(h * 0.24)}H${W}C700 ${n(h * 0.3)} 280 ${n(h * 0.21)} 0 ${n(h * 0.27)}H${-OUT}Z`, '#93C5DC')
    + (low ? '' : top(s, sun(210, 400, 84, '#FBEBB9', '#F5D98C') + cloud(600, 520, 1.6, '#F4FAFC')))
    + grounded(lay, [land(`M${-OUT} -230c110-70 190-24 250-44 60-60 180-56 236 12 90-60 190-40 232 24 90-48 200-40 282 10 90-60 200-40 250 10 60-40 160-30 250 10 80-40 160-30 200 0 90-48 200-40 282 10 90-60 200-40 250 10 60-40 160-30 250 10 90-50 190-40 260 6`, '#F4FAFC')].join(''), '#F4FAFC');
}

const PAINT: Readonly<Record<PageGround, (lay: Lay) => string>> = {
  kilim: woven({ field: '#8A2B27', dark: '#6A1F1E', light: '#E9C58B', second: '#3F7A6B', edge: '#3F7A6B' }),
  indigo: woven({ field: '#1E3A52', dark: '#142A3D', light: '#E6CFA2', second: '#B5492F', edge: '#8A2B27' }),
  dawn, meadow, night, pomegranate, river, wheat, snow, poplars, tea, sky,
};

export interface PageGroundBox {
  width: number;
  height: number;
  /** Plain ground left at the foot, for a name and the bar; the painting stands on it. */
  bed?: number;
  /** The strip on the right that buttons stand in, so no tree or ear of wheat is drawn behind them. */
  rail?: number;
  /** A page full of words: the foot small and nothing in the sky. */
  low?: boolean;
  /** How much further it is painted past each side, for a page that is seen wider while it grows. */
  beside?: number;
}

/** The smallest a foot is drawn and still reaches both edges. */
const LEAST = W / (W + 2 * OUT) + 0.01;

function layOf({ width, height, bed = 0, rail = 0, low = false }: PageGroundBox): Lay {
  const h = (W * height) / width;
  const s = Math.max(LEAST, Math.min(1, Math.max(0.6, h / 2000)) * (low ? (bed > 0 ? 0.42 : 0.7) : bed > 0 ? 0.74 : 1));
  return { h, s, bed: (W * bed) / width, edge: rail > 0 ? W - (W * rail) / width : Infinity, low };
}

/** How far the painting reaches up from its ground and down from the top, where words would be hard to read on it. */
const REACH: Readonly<Record<PageGround, readonly [foot: number, sky: number]>> = {
  kilim: [0, 300], indigo: [0, 300], dawn: [710, 0], meadow: [380, 0], night: [380, 560], pomegranate: [0, 520], river: [500, 0], wheat: [550, 500], snow: [560, 0], poplars: [600, 540], tea: [700, 0], sky: [280, 560],
};

/** What a page's painting takes from its top and, above the plain ground, from its foot. */
export function pageGroundReach(ground: PageGround, box: PageGroundBox): { top: number; foot: number } {
  const { s, low } = layOf(box);
  const [foot, sky] = REACH[ground];
  const woven = ground === 'kilim' || ground === 'indigo';
  const unit = (box.width / W) * s;
  return { top: low && !woven ? 0 : sky * unit, foot: foot * unit };
}

/** A page's painting for a box of this shape, as an SVG document. */
export function pageGroundSvg({ ground, ...box }: { ground: PageGround } & PageGroundBox): string {
  const { width, height, beside = 0 } = box;
  if (!(width > 0) || !(height > 0)) throw new RangeError(`a page needs a size, got ${width} by ${height}`);
  const lay = layOf(box);
  const more = Math.min(OUT, (W * beside) / width);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width + 2 * beside)}" height="${n(height)}" viewBox="${n(-more)} 0 ${n(W + 2 * more)} ${n(lay.h)}">${PAINT[ground](lay)}</svg>`;
}
