/**
 * The meadow at the foot of the app's opening: the hill Hevalo comes up from behind, flat planes of grass with a few
 * spring flowers, drawn for the light page and for the dark one it usually opens on. `back` stands behind him and
 * `front` before him, both `LAUNCH_MEADOW` units wide and as deep.
 */
import { n, seeded } from './svg.js';

export const LAUNCH_MEADOW = { w: 402, h: 190 } as const;

/** How far down the drawing the front hill's crest is where Hevalo stands, in its middle. */
export const LAUNCH_CREST = 62;

interface Greens {
  far: string;
  near: string;
  foot: string;
  blade: string;
  petal: readonly [string, string];
  eye: string;
}

const GREENS: Readonly<Record<'light' | 'dark', Greens>> = {
  light: { far: '#9CCB9F', near: '#6BAA79', foot: '#5B9C6B', blade: '#4E8F5B', petal: ['#FFFFFF', '#CF3F3A'], eye: '#F1C75E' },
  dark: { far: '#1D4B41', near: '#2C6A4C', foot: '#245A41', blade: '#3A7F59', petal: ['#F2EBDA', '#D9583F'], eye: '#E9B94E' },
};

const path = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;

/** The front hill's height at `x`, for what grows on it. */
const crest = (x: number): number => LAUNCH_CREST + 34 * ((x - LAUNCH_MEADOW.w / 2) / (LAUNCH_MEADOW.w / 2)) ** 2;

/** A tuft of three blades. */
const tuft = (x: number, y: number, s: number, fill: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${path('M-7 3C-8-5-12-11-17-15-9-13-4-7-2 0-3-10-2-19 2-26 4-17 4-8 3 0 6-7 11-12 18-13 12-9 8-3 7 3Z', fill)}</g>`;

/** A daisy or a poppy, open to the sky. */
function flower(x: number, y: number, s: number, petal: string, eye: string, stem: string): string {
  const petals = Array.from({ length: 6 }, (_, i) => `<ellipse cx="0" cy="-5" rx="3.1" ry="4.6" transform="rotate(${i * 60})" fill="${petal}"/>`).join('');
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})"><path d="M0 0C2-7 1-13 0-18" fill="none" stroke="${stem}" stroke-width="2.4" stroke-linecap="round"/><g transform="translate(0 -20)">${petals}<circle r="2.7" fill="${eye}"/></g></g>`;
}

/** The two layers of the meadow for a page `scheme`. */
export function launchMeadow(scheme: 'light' | 'dark'): { back: string; front: string } {
  const { w, h } = LAUNCH_MEADOW;
  const g = GREENS[scheme];
  const wrap = (inner: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice">${inner}</svg>`;
  const back = wrap(path(`M0 56C70 22 128 40 196 44S330 10 ${w} 38V${h}H0Z`, g.far));
  const r = seeded('launch-meadow');
  const out: string[] = [path(`M0 ${crest(0)}Q${w / 2} ${2 * LAUNCH_CREST - crest(0)} ${w} ${crest(w)}V${h}H0Z`, g.near)];
  out.push(path(`M0 150C90 126 170 150 240 142S350 122 ${w} 140V${h}H0Z`, g.foot));
  // Grass along the crest and a little down the slope, thinner in the middle, where he comes up.
  for (let i = 0; i < 17; i += 1) {
    const x = 6 + i * 24.6 + r() * 8;
    out.push(tuft(x, crest(x) + 3 + r() * 5, 0.62 + r() * 0.36, i % 3 === 1 ? g.blade : g.near));
  }
  for (const [x, y, s, kind] of [[34, 26, 1, 0], [66, 44, 0.8, 1], [112, 40, 0.9, 0], [298, 34, 0.95, 1], [338, 22, 0.8, 0], [372, 42, 1.05, 0], [214, 66, 0.72, 1]] as const) {
    out.push(flower(x, crest(x) + y, s, g.petal[kind], g.eye, g.blade));
  }
  return { back, front: wrap(out.join('')) };
}
