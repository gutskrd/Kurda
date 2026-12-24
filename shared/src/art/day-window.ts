/**
 * The window the day's word stands in (shared/day-word.ts): an arched opening in a plastered wall, as in the old stone
 * houses, behind two blue shutters with the sun painted across them. Closed, they keep the day's word; as they open the
 * sun parts and the thing is there on the sill. The words someone has met stand in the same arches along their wall.
 * Flat planes only, one light and one shade to each. The shutters are drawn apart so the app can turn each on its hinge.
 */
import { sunRing } from './sun-ring.js';
import { n, prefixFor, seeded } from './svg.js';

/** The drawing's box and what stands where in it, in its own units: the opening, and the square the thing is drawn in. */
export const DAY_WINDOW = {
  w: 132,
  h: 160,
  opening: { x: 16, y: 12, w: 100, h: 134 },
  thing: { x: 24, y: 57, size: 90 },
} as const;

const { w: W, h: H, opening: O } = DAY_WINDOW;
const RIGHT = O.x + O.w;
const FOOT = O.y + O.h;
const MID = O.x + O.w / 2;

interface Paint {
  wall: string;
  sweep: string;
  stone: string;
  joint: string;
  sill: string;
  sillLight: string;
  under: string;
  reveal: string;
  inside: string;
  floor: string;
  board: string;
  boardLight: string;
  batten: string;
  gap: string;
  sun: string;
  rays: string;
  iron: string;
}

const DAY: Paint = {
  wall: '#F1E4CB',
  sweep: '#EBDABB',
  stone: '#D8BE93',
  joint: '#C3A675',
  sill: '#C9AB7B',
  sillLight: '#E6D0A8',
  under: '#DCC69E',
  reveal: '#B88F5D',
  inside: '#FAF1DF',
  floor: '#E9D2A9',
  board: '#33727F',
  boardLight: '#3D808D',
  batten: '#275C68',
  gap: '#1F4A54',
  sun: '#F3C76F',
  rays: '#E8AE4C',
  iron: '#1C2A2E',
};

// At night the wall is the app's own dark, and a lamp inside keeps the thing in its daylight colours.
const NIGHT: Paint = {
  wall: '#22323A',
  sweep: '#273942',
  stone: '#3B515B',
  joint: '#2C4049',
  sill: '#4A626C',
  sillLight: '#5F7983',
  under: '#1A282F',
  reveal: '#9A7343',
  inside: '#EFD9AE',
  floor: '#D5B47E',
  board: '#2A5F6B',
  boardLight: '#326B78',
  batten: '#1F4A54',
  gap: '#163840',
  sun: '#EBBB62',
  rays: '#D9A045',
  iron: '#0F1A1E',
};

/** The ink that reads on the wall, and a quieter one for what a word means. */
export const WALL_INK = { day: { wall: DAY.wall, ink: '#2A2118', quiet: '#6A5636' }, night: { wall: NIGHT.wall, ink: '#F3F7F8', quiet: '#B4C4CA' } } as const;

const path = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
const rect = (x: number, y: number, w: number, h: number, fill: string): string => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"/>`;

/** An arch from the sill up: straight sides and a half round over them. */
const arch = (l: number, r: number, top: number, foot: number): string => {
  const across = (r - l) / 2;
  return `M${n(l)} ${n(foot)}V${n(top + across)}A${n(across)} ${n(across)} 0 0 1 ${n(r)} ${n(top + across)}V${n(foot)}Z`;
};

function back(c: Paint): string {
  const around = 9;
  const spring = O.y + O.w / 2;
  // The joints of the arch's stones run toward its middle, those of the sides lie level.
  const joints = [-72, -48, -24, 0, 24, 48, 72]
    .map((deg) => {
      const a = (deg * Math.PI) / 180;
      const at = (r: number): string => `${n(MID + r * Math.sin(a))} ${n(spring - r * Math.cos(a))}`;
      return `M${at(O.w / 2)}L${at(O.w / 2 + around)}`;
    })
    .concat([spring + 4, spring + 30, spring + 56].flatMap((y) => [`M${n(O.x - around)} ${n(y)}H${n(O.x)}`, `M${n(RIGHT)} ${n(y)}H${n(RIGHT + around)}`]))
    .join('');
  return [
    path(arch(O.x - around, RIGHT + around, O.y - around, FOOT), c.stone),
    `<path d="${joints}" fill="none" stroke="${c.joint}" stroke-width="1.4"/>`,
    path(arch(O.x, RIGHT, O.y, FOOT), c.reveal),
    // The light falls in from the right, so the left side of the opening is in shade.
    path(arch(O.x + 9, RIGHT, O.y + 6, FOOT - 9), c.inside),
    path(`M${n(O.x)} ${n(FOOT)}L${n(O.x + 9)} ${n(FOOT - 9)}H${n(RIGHT)}V${n(FOOT)}Z`, c.floor),
    rect(O.x - around - 5, FOOT, O.w + (around + 5) * 2, 9, c.sill),
    rect(O.x - around - 5, FOOT, O.w + (around + 5) * 2, 3, c.sillLight),
    path(`M${n(O.x - around)} ${n(FOOT + 9)}H${n(RIGHT + around)}L${n(RIGHT + around - 5)} ${n(FOOT + 13)}H${n(O.x - around + 5)}Z`, c.under),
  ].join('');
}

function shutter(c: Paint, side: 'left' | 'right', p: string): string {
  const left = side === 'left';
  const [from, to] = left ? [O.x, MID] : [MID, RIGHT];
  const board = O.w / 6;
  const half = O.w / 2;
  const shape = left
    ? `M${n(MID)} ${n(FOOT)}V${n(O.y)}A${n(half)} ${n(half)} 0 0 0 ${n(O.x)} ${n(O.y + half)}V${n(FOOT)}Z`
    : `M${n(MID)} ${n(FOOT)}V${n(O.y)}A${n(half)} ${n(half)} 0 0 1 ${n(RIGHT)} ${n(O.y + half)}V${n(FOOT)}Z`;
  const size = 62;
  const [sx, sy] = [MID - size / 2, O.y + 60 - size / 2];
  return [
    `<defs><clipPath id="${p}c"><path d="${shape}"/></clipPath></defs><g clip-path="url(#${p}c)">`,
    rect(from, O.y, half, O.h, c.board),
    rect(from + board, O.y, board, O.h, c.boardLight),
    `<path d="M${n(from + board)} ${O.y}V${FOOT}M${n(from + board * 2)} ${O.y}V${FOOT}" stroke="${c.gap}" stroke-width="1.1" fill="none"/>`,
    rect(from, FOOT - 26, half, 9, c.batten),
    `<g transform="translate(${n(sx)} ${n(sy)})">${path(sunRing(size, 34).up, c.rays)}<circle cx="${n(size / 2)}" cy="${n(size / 2)}" r="13.5" fill="${c.sun}"/></g>`,
    // Where the two meet, and the edge by the hinge.
    rect(left ? to - 0.7 : from, O.y, 0.7, O.h, c.gap),
    rect(left ? from : to - 2, O.y, 2, O.h, c.batten),
    `<circle cx="${n(left ? MID - 6 : MID + 6)}" cy="${n(FOOT - 42)}" r="2.6" fill="none" stroke="${c.iron}" stroke-width="1.6"/></g>`,
  ].join('');
}

export type DayWindowPart = 'back' | 'left' | 'right';

/** Where a part of the window lies in its box: the whole of it, or one shutter's half of the opening. */
export function dayWindowPlace(part: DayWindowPart): { x: number; y: number; w: number; h: number } {
  if (part === 'back') return { x: 0, y: 0, w: W, h: H };
  return { x: part === 'left' ? O.x : MID, y: O.y, w: O.w / 2, h: O.h };
}

/** One part of the window as an SVG document: the wall's opening, or one shutter by itself, closed. */
export function dayWindowSvg({ part, dark = false, idPrefix }: { part: DayWindowPart; dark?: boolean; idPrefix?: string }): string {
  const c = dark ? NIGHT : DAY;
  const { x, y, w, h } = dayWindowPlace(part);
  const p = prefixFor(idPrefix, 'day-window', part, dark);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}" height="${n(h)}" viewBox="${n(x)} ${n(y)} ${n(w)} ${n(h)}">${part === 'back' ? back(c) : shutter(c, part, p)}</svg>`;
}

/** The plastered wall itself, `width` by `height`: one flat colour with the wide sweeps of the hand that smoothed it. */
export function dayWallSvg({ width, height, dark = false }: { width: number; height: number; dark?: boolean }): string {
  const c = dark ? NIGHT : DAY;
  const r = seeded(`day-wall|${Math.round(width)}`);
  const sweeps: string[] = [];
  for (let y = 20; y < height; y += 74) {
    const [x, w, tall] = [r() * width * 0.5 - width * 0.12, width * (0.5 + r() * 0.35), 26 + r() * 16];
    sweeps.push(path(`M${n(x)} ${n(y + tall)}C${n(x + w * 0.2)} ${n(y - 4)} ${n(x + w * 0.7)} ${n(y - 10)} ${n(x + w)} ${n(y + 6)}C${n(x + w * 0.74)} ${n(y + 8)} ${n(x + w * 0.3)} ${n(y + tall * 0.7)} ${n(x)} ${n(y + tall)}Z`, c.sweep));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${n(width)} ${n(height)}">${rect(0, 0, width, height, c.wall)}${sweeps.join('')}</svg>`;
}
