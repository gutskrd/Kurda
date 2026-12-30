/**
 * The painted grounds a Roj of words stands on (shared/roj.ts): six calm places from a Kurdish day, in flat planes with
 * the detail kept to the edges so the middle stays quiet for words. Drawn in the Roj frame, a phone held upright, and
 * sliced to whatever shape they are shown in.
 */
import { ROJ_H, ROJ_W, type RojGround, type RojInk } from '../roj.js';
import { sunRing } from './sun-ring.js';
import { n, seeded } from './svg.js';

/** The ink that reads on each ground, which a new text starts in. */
export const ROJ_GROUND_INK: Readonly<Record<RojGround, RojInk>> = { meadow: 'white', dawn: 'white', tea: 'white', clay: 'black', sky: 'black', night: 'white' };

/** One colour each ground is known by, behind it while it is drawn and on its swatch. */
export const ROJ_GROUND_COLOUR: Readonly<Record<RojGround, string>> = { meadow: '#4E8F5B', dawn: '#D9694A', tea: '#8E2F2A', clay: '#E9D3AE', sky: '#A9D3E6', night: '#14313B' };

const rect = (x: number, y: number, w: number, h: number, fill: string): string => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"/>`;
const path = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
const disc = (x: number, y: number, r: number, fill: string): string => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"/>`;
const sky = (fill: string): string => rect(0, 0, ROJ_W, ROJ_H, fill);

/** Land from a soft skyline down to the foot of the frame. */
const land = (skyline: string, fill: string): string => path(`${skyline} L${ROJ_W} ${ROJ_H} L0 ${ROJ_H}Z`, fill);

/** The Kurdish sun, its twenty-one rays round a disc. */
function sun(x: number, y: number, r: number, disc_: string, rays: string): string {
  const size = r * 3.1;
  return `<g transform="translate(${n(x - size / 2)} ${n(y - size / 2)})">${path(sunRing(size, r * 2.12), rays)}</g>${disc(x, y, r, disc_)}`;
}

/** A cloud lying flat along its foot. */
const cloud = (x: number, y: number, s: number, fill: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${path('M0 0c-34 0-52-22-48-46 4-22 24-34 46-32 8-34 40-54 76-48 30 4 50 26 56 52 34-6 62 12 62 42 0 20-16 32-38 32Z', fill)}</g>`;

/** A tulip bowing its head, as they do on the hills in spring. */
const tulip = (x: number, y: number, s: number, lean: number, petal: string, stem: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) rotate(${lean}) scale(${n(s)})"><path d="M0 0C4-40 2-70 0-104" fill="none" stroke="${stem}" stroke-width="9" stroke-linecap="round"/>${path('M2-22c22-14 40-14 54-40-28-4-50 8-54 40Z', stem)}${path('M0-98c-28 0-36-26-30-62l16 18 14-28 14 28 16-18c6 36-2 62-30 62Z', petal)}</g>`;

function meadow(): string {
  const out = [sky('#8CC0A0'), sun(760, 360, 92, '#F7E3A8', '#F1D07E')];
  out.push(land('M0 640C190 520 330 600 480 560S820 420 1000 560', '#6BAA79'));
  out.push(land('M0 800C240 690 420 790 620 740S880 680 1000 730', '#4E8F5B'));
  out.push(land('M0 1330C260 1240 520 1390 1000 1260', '#3D7A4C'));
  out.push(land('M0 1560C300 1480 640 1610 1000 1520', '#30663F'));
  const r = seeded('roj-meadow');
  for (let i = 0; i < 9; i += 1) out.push(tulip(60 + i * 112 + r() * 40, 1700 + r() * 70, 0.86 + r() * 0.42, -9 + r() * 18, i % 3 === 1 ? '#E8745A' : '#CF3F3A', '#1F4F31'));
  return out.join('');
}

function dawn(): string {
  return [
    sky('#D9694A'),
    path('M0 0H1000V520C700 600 320 470 0 560Z', '#C4533D'),
    path(`M0 980C300 900 720 1010 1000 930V${ROJ_H}H0Z`, '#E98A5C'),
    sun(500, 1330, 150, '#FBE2A6', '#F6C777'),
    land('M0 1370L150 1250 262 1330 420 1190 560 1330 690 1240 842 1350 1000 1230', '#8F3B33'),
    land('M0 1500C180 1430 300 1500 470 1450S800 1410 1000 1490', '#6E2B2A'),
    land('M0 1640C260 1580 620 1690 1000 1600', '#4F2022'),
  ].join('');
}

/** The kilim's cream, for what faces the words, and its copper, which a name in white is read on. */
const CREAM = '#E9C58B';
const COPPER = '#B5563A';

/**
 * A band of a kilim: stepped diamonds with an eye, between two lines of teeth. The writer's name and the time stand on the
 * upper one, so nothing in it is light but the teeth under them.
 */
function band(y: number, up: boolean): string {
  const out = [rect(0, y, ROJ_W, 210, '#6F211F')];
  const teeth = (at: number, dir: number, fill: string): string => {
    let d = `M0 ${at}`;
    for (let x = 0; x < ROJ_W; x += 40) d += `L${x + 20} ${at + 22 * dir}L${x + 40} ${at}`;
    return path(`${d}Z`, fill);
  };
  out.push(teeth(y + 12, 1, up ? COPPER : CREAM), teeth(y + 198, -1, up ? CREAM : COPPER));
  const diamond = (x: number, rx: number, fill: string): string => {
    const cy = y + 105;
    const s = rx / 3;
    return path(
      `M${n(x)} ${n(cy - rx)}h${n(s / 2)}v${n(s)}h${n(s)}v${n(s)}h${n(s)}v${n(s)}h${n(s / 2)}v${n(0)}h${n(-s / 2)}v${n(s)}h${n(-s)}v${n(s)}h${n(-s)}v${n(s)}h${n(-s)}v${n(-s)}h${n(-s)}v${n(-s)}h${n(-s)}v${n(-s)}h${n(-s / 2)}h${n(s / 2)}v${n(-s)}h${n(s)}v${n(-s)}h${n(s)}v${n(-s)}Z`,
      fill,
    );
  };
  for (let i = 0; i <= 5; i += 1) {
    const x = i * 200 + (up ? 0 : 100);
    out.push(diamond(x, 66, i % 2 === 0 ? COPPER : '#3F7A6B'), diamond(x, 38, '#6F211F'), diamond(x, 15, i % 2 === 0 ? '#3F7A6B' : COPPER));
  }
  return out.join('');
}

function tea(): string {
  return [sky('#8E2F2A'), rect(0, 0, ROJ_W, 40, '#3F7A6B'), band(40, true), rect(0, 250, ROJ_W, 16, CREAM), rect(0, 1512, ROJ_W, 16, CREAM), band(1528, false), rect(0, 1738, ROJ_W, 40, '#3F7A6B')].join('');
}

function clay(): string {
  const arch = (inset: number, top: number, fill: string): string => {
    const w = ROJ_W - inset * 2;
    return path(`M${inset} 1500V${top + w * 0.56}C${inset} ${top + w * 0.2} ${inset + w * 0.3} ${top + w * 0.1} 500 ${top}C${ROJ_W - inset - w * 0.3} ${top + w * 0.1} ${ROJ_W - inset} ${top + w * 0.2} ${ROJ_W - inset} ${top + w * 0.56}V1500Z`, fill);
  };
  return [
    sky('#D8B98A'),
    path('M0 0H1000V210C660 260 340 170 0 240Z', '#CFAC7A'),
    arch(84, 150, '#C39C69'),
    arch(112, 190, '#EFDDBD'),
    rect(60, 1488, 880, 54, '#B98F5C'),
    rect(60, 1488, 880, 18, '#E6C896'),
    land('M0 1700H1000', '#B98F5C'),
    // A pot of basil on the sill.
    path('M716 1488l-22-128h152l-22 128Z', '#B4533A'),
    rect(684, 1338, 172, 36, '#C9674A'),
    path('M770 1342c-70 6-112-34-104-84 30-6 48 4 58 22-14-48 12-86 48-92 38 6 62 46 48 92 10-18 30-28 60-20 6 48-38 86-110 82Z', '#4F7F49'),
    path('M770 1330c-20-40-20-84 2-124 24 38 24 84-2 124Z', '#6B9A5B'),
  ].join('');
}

function daySky(): string {
  return [
    sky('#A9D3E6'),
    path('M0 0H1000V420C700 520 280 380 0 470Z', '#93C5DC'),
    sun(210, 300, 84, '#FBEBB9', '#F5D98C'),
    cloud(560, 420, 1.7, '#F4FAFC'),
    cloud(-70, 1290, 2.3, '#C9E4EF'),
    cloud(640, 1450, 2.4, '#DDEFF6'),
    path(`M0 1600c110-70 190-24 250-44 60-60 180-56 236 12 90-60 190-40 232 24 90-48 200-40 282 10V${ROJ_H}H0Z`, '#F4FAFC'),
  ].join('');
}

/** Down the night sky: under the writer's name, and over the words (`quiet` in mobile/src/roj/page.ts). */
const NAMES_END = 184;
const WORDS_FROM = 456;

function night(): string {
  const out = [sky('#14313B'), path('M0 0H1000V560C660 650 330 510 0 610Z', '#0F2730')];
  const r = seeded('roj-night');
  // Under a letter a star reads as a dot that belongs to it, so none stands where the name or the words do, nor by the moon.
  const stars: Array<readonly [x: number, y: number]> = [];
  for (let i = 0; i < 90; i += 1) {
    const [x, y, size] = [r() * ROJ_W, NAMES_END + r() * (WORDS_FROM - NAMES_END), 2.6 + r() * 3.6];
    if (Math.hypot(x - 800, y - 324) < 178 || stars.some(([ax, ay]) => Math.hypot(x - ax, y - ay) < 74)) continue;
    stars.push([x, y]);
    out.push(disc(x, y, size, '#CFE0DE'));
  }
  out.push(path('M812 210a122 122 0 1 0 74 214a142 142 0 0 1-74-214Z', '#F2E4B8'));
  out.push(land('M0 1330L170 1160 290 1260 470 1070 640 1270 780 1180 1000 1350', '#1D4650'));
  out.push(land('M0 1470C200 1400 360 1480 560 1420S860 1400 1000 1450', '#173A40'));
  // A village asleep on its hill, two windows still lit.
  for (const [x, y, w, h] of [[590, 1500, 120, 96], [700, 1476, 104, 120], [800, 1512, 130, 84]] as const) out.push(rect(x, y, w, h, '#0E2529'));
  for (const [x, y] of [[626, 1532], [742, 1510]] as const) out.push(rect(x, y, 26, 34, '#F0B75A'));
  out.push(land('M0 1600C280 1540 560 1610 1000 1560', '#10292E'));
  return out.join('');
}

const PAINTED: Readonly<Record<RojGround, () => string>> = { meadow, dawn, tea, clay, sky: daySky, night };

/** A ground as an SVG document, sliced to `width` by `height`. */
export function rojGroundSvg({ ground, width = ROJ_W, height = ROJ_H }: { ground: RojGround; width?: number; height?: number }): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${ROJ_W} ${ROJ_H}" preserveAspectRatio="xMidYMid slice">${PAINTED[ground]()}</svg>`;
}
