/**
 * The paintings a lesson, a chapter, the whole road or a garden is shared on (shared/roj.ts `RojCard`), in the Roj frame.
 * A lesson and a chapter stand in the chapter's own land (path-world.ts), so a friend sees how far along the road it is;
 * the road ends at the village gate with everyone there; a garden gets the sky of its own look, carried up over its hill.
 * The sky at the top is left clear for the words the app sets over it, and the foot for the answers under it.
 */
import { characterSvg } from '../characters/index.js';
import { GARDEN_THEME_KINDS, type GardenThemeKey } from '../garden-themes.js';
import { luminance } from '../letter-paper.js';
import { pathLand, type PathLand } from '../path-world.js';
import { ROJ_H, ROJ_W, type RojCardOf } from '../roj.js';
import { castSvg } from './cast.js';
import { pathGroundView } from './path-land.js';
import { pathLandmarkSvg } from './path-landmark.js';
import { sunRing } from './sun-ring.js';
import { mix, n, prefixFor, seeded, type Pt } from './svg.js';
import { bush, fill, foliage, poplar, poplarLeaves, smoothPath } from './valley.js';

/** The sky every one of them stands under, and the ink that reads on it. */
export const ROJ_CARD_SKY = '#A9D3E6';
export const ROJ_CARD_INK = '#16323D';
/** Where the words stand: their middle line and the room they have, clear of the viewer's own line at the top. */
export const ROJ_CARD_WORDS = { x: 80, y: 250, w: 840, h: 270 } as const;
/** Where a garden's scene stands, across the whole frame, and how far down it the card's sky fades into its own. */
export const ROJ_CARD_GARDEN = { y: 620, fade: 220 } as const;

const path = (d: string, colour: string): string => `<path d="${d}" fill="${colour}"/>`;
const disc = (x: number, y: number, r: number, colour: string): string => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${colour}"/>`;

const cloud = (x: number, y: number, s: number, colour: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${path('M0 0c-34 0-52-22-48-46 4-22 24-34 46-32 8-34 40-54 76-48 30 4 50 26 56 52 34-6 62 12 62 42 0 20-16 32-38 32Z', colour)}</g>`;

/** The Kurdish sun, low behind whatever stands on the hill. */
function sun(x: number, y: number, r: number): string {
  const size = r * 3.1;
  return `<g transform="translate(${n(x - size / 2)} ${n(y - size / 2)})">${path(sunRing(size, r * 2.12).up, '#F8DD93')}</g>${disc(x, y, r, '#FCEDBE')}`;
}

/** A drawing of its own set into the frame, its foot on `foot`. */
function placed(svg: string, cx: number, foot: number, width: number): string {
  const box = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg);
  const height = box ? (width * Number(box[2])) / Number(box[1]) : width;
  return svg
    .replace(/<svg [^>]*?(viewBox="[^"]*")[^>]*>/, `<svg x="${n(cx - width / 2)}" y="${n(foot - height)}" width="${n(width)}" height="${n(height)}" overflow="visible" $1>`)
    .replace(/<title[^>]*>[^<]*<\/title>/, '');
}

const down = (d: string): string => `${d}V${ROJ_H + 4}H-10Z`;

/** Soft peaks along `base`, filled down to the foot. */
function ridge(base: number, rise: number, step: number, rand: () => number): string {
  const pts: Pt[] = [[-10, ROJ_H + 4], [-10, base]];
  for (let x = -10; x <= ROJ_W + step; x += step) {
    pts.push([x + step * 0.5, base - rise * (0.45 + rand() * 0.55)], [x + step, base - rise * rand() * 0.3]);
  }
  pts.push([ROJ_W + step, ROJ_H + 4]);
  return smoothPath(pts, true);
}

/** Where the hill's crest runs, and where whatever stands on it has its foot. */
const CREST = 1090;
const FOOT = 1186;

/** What the mountains fade toward, far off. */
const HAZE = '#7FA6BC';

/** A land under its sky: two ridges, the hill, its trees and the road coming up it. */
function country(land: PathLand, seed: string): string {
  const rand = seeded(`roj-card|${seed}`);
  const view = pathGroundView(land.ground);
  const far = ridge(1000, 170, 300, rand);
  const out = [
    path(`M0 0H${ROJ_W}V470C700 560 300 430 0 520Z`, '#93C5DC'),
    cloud(80, 640, 1.15, '#E4F2F8'),
    cloud(690, 720, 0.95, '#F2F9FB'),
    sun(500, 800, 128),
    path(ridge(940, 150, 380, rand), mix(HAZE, ROJ_CARD_SKY, 0.5)),
    path(far, mix(view.far, HAZE, 0.5)),
  ];
  if (view.snow) out.push(`<clipPath id="snowline"><path d="M-10 0H1010V900H-10Z"/></clipPath><g clip-path="url(#snowline)">${path(far, '#F7FAFC')}</g>`);
  out.push(path(down(`M-10 ${CREST + 10}C180 ${CREST - 60} 360 ${CREST - 30} 520 ${CREST - 24}S840 ${CREST - 50} 1010 ${CREST + 6}`), view.near));
  const [leaf, tall] = [foliage(false), poplarLeaves(false)];
  out.push(poplar(84, CREST + 6, 3.2, tall, view.shade), poplar(158, CREST - 6, 2.5, tall, view.shade), poplar(918, CREST + 2, 2.9, tall, view.shade));
  out.push(bush(236, CREST + 10, 2.6, leaf, view.shade, rand), bush(846, CREST + 14, 2.4, leaf, view.shade, rand));
  out.push(path(down(`M-10 ${CREST + 70}C260 ${CREST + 26} 700 ${CREST + 26} 1010 ${CREST + 76}`), view.base));
  return out.join('');
}

/** The road, narrow at the hill's top and as wide as a doorstep at the foot. */
const road = (colour: string): string => path(`M470 ${FOOT - 20}C420 1300 640 1370 560 1500C500 1600 330 1660 250 ${ROJ_H + 4}H760C780 1650 800 1590 790 1500C776 1370 560 1290 540 ${FOOT - 20}Z`, colour);

/** The nearest rise of ground, which whoever looks into the picture stands behind. */
const rise = (colour: string): string => path(down('M-10 1724C240 1672 760 1672 1010 1724'), colour);

const landmark = (land: PathLand, cx: number, foot: number, width: number, id: string): string =>
  // A landmark stands a little above the foot of its own canvas.
  placed(pathLandmarkSvg({ landmark: land.landmark, ground: land.ground, idPrefix: `${id}lm` }), cx, foot + width * 0.07, width);

/** The trodden earth of the road, half under the snow in winter. */
const trodden = (view: ReturnType<typeof pathGroundView>, land: PathLand): string => (land.ground === 'snow' ? mix(view.base, view.shade, 0.6) : mix('#EAD7AE', view.base, 0.2));

function lesson(unit: number, id: string): string {
  const land = pathLand(unit);
  const view = pathGroundView(land.ground);
  return [
    country(land, `lesson|${land.landmark}`),
    landmark(land, 724, FOOT - 10, 400, id),
    placed(castSvg({ who: 'hevalo', pose: 'caught', idPrefix: `${id}deer` }), 360, 1712, 600),
    rise(mix(view.base, view.shade, 0.35)),
  ].join('');
}

function chapter(unit: number, id: string): string {
  const land = pathLand(unit);
  const view = pathGroundView(land.ground);
  return [
    country(land, land.landmark),
    road(trodden(view, land)),
    landmark(land, 500, FOOT + 34, 760, id),
    placed(castSvg({ who: 'hevalo', pose: 'pleased', idPrefix: `${id}deer` }), 730, 1706, 440),
    rise(mix(view.base, view.shade, 0.35)),
  ].join('');
}

function wholeRoad(id: string): string {
  const land = pathLand(0);
  const view = pathGroundView(land.ground);
  return [
    country(land, 'road'),
    road(trodden(view, land)),
    landmark(land, 500, FOOT + 40, 880, id),
    placed(castSvg({ who: 'hamo', pose: 'proud', idPrefix: `${id}hamo` }), 176, 1712, 330),
    placed(characterSvg('xezo', { crop: 'bust', idPrefix: `${id}xezo` }), 826, 1712, 350),
    placed(castSvg({ who: 'hevalo', pose: 'pleased', idPrefix: `${id}deer` }), 500, 1704, 420),
    rise(mix(view.base, view.shade, 0.35)),
  ].join('');
}

/** A garden's sky deepens upwards, which also gives its words more to stand out from. */
const deepSky = (theme: GardenThemeKey): string => mix(GARDEN_THEME_KINDS[theme].sky, '#0B1A24', 0.34);
const isLight = (sky: string): boolean => luminance(sky) > 0.4;

/** The ink a card's words read in: the dark one, and white on a sky too deep for it. */
export function rojCardInk({ of, theme = 'default' }: { of: RojCardOf; theme?: GardenThemeKey }): string {
  return of !== 'garden' || isLight(GARDEN_THEME_KINDS[theme].sky) ? ROJ_CARD_INK : '#FFFFFF';
}

function gardenSky(theme: GardenThemeKey, id: string): string {
  const { sky } = GARDEN_THEME_KINDS[theme];
  return (
    `<defs><linearGradient id="${id}up" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${isLight(sky) ? sky : deepSky(theme)}"/><stop offset="1" stop-color="${sky}"/></linearGradient></defs>` +
    fill(`M0 0H${ROJ_W}V${ROJ_CARD_GARDEN.y + 4}H0Z`, `url(#${id}up)`)
  );
}

/** One of them as an SVG document; `unit` is the chapter's place in its course from 0, `theme` the look a garden is in. */
export function rojCardSvg({
  of,
  unit = 0,
  theme = 'default',
  width = ROJ_W,
  height = ROJ_H,
}: {
  of: RojCardOf;
  unit?: number;
  theme?: GardenThemeKey;
  width?: number;
  height?: number;
}): string {
  const id = prefixFor(undefined, 'roj-card', of, of === 'lesson' || of === 'chapter' ? pathLand(unit).landmark : of === 'garden' ? theme : '');
  const body = of === 'lesson' ? lesson(unit, id) : of === 'chapter' ? chapter(unit, id) : of === 'road' ? wholeRoad(id) : gardenSky(theme, id);
  const ground = of === 'garden' ? GARDEN_THEME_KINDS[theme].sky : ROJ_CARD_SKY;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${ROJ_W} ${ROJ_H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">` +
    `<rect width="${ROJ_W}" height="${ROJ_H}" fill="${ground}"/>${body.replaceAll('snowline', `${id}snow`)}</svg>`
  );
}
