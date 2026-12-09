/**
 * The sign-in page's picture: the late afternoon sun through a window, lying as one soft patch of light on a quiet
 * blue-grey wall, with the shadows of an apple branch outside it, leaves and one apple, and of a small bird on the sill,
 * traced from the owner's reference. A shadow is the wall itself where the light does not reach it.
 * The page is the wall; the picture is drawn at the page's own width and height so the patch keeps its shape on every
 * phone, `wallLightWall` gives the plain wall for whatever lies beyond it, and `wallLightInk` the colours of what
 * stands on it. On a dark screen the hour is later: the wall in dusk, the light low and amber.
 */
import { checkSize, escapeXml, mix, n, n3, prefixFor } from './svg.js';

interface WallPalette {
  /** The wall away from the window, and its top a step darker, as a room's upper corners are. */
  wall: string;
  wallTop: string;
  /** The light where it is brightest, and where it fades. */
  light: string;
  lightLow: string;
  /** The warmth the light throws on the wall around it. */
  bloom: string;
  /** The grain's strength. */
  grain: number;
}

const DAY: WallPalette = { wall: '#96a4ba', wallTop: '#8b99b0', light: '#f7eecd', lightLow: '#ecdaa6', bloom: '#d9cba6', grain: 0.045 };
const DUSK: WallPalette = { wall: '#29313f', wallTop: '#222937', light: '#d2aa6c', lightLow: '#b98d52', bloom: '#5d5149', grain: 0.04 };

/** The plain wall, for the page around and under the picture. */
export function wallLightWall(dark = false): string {
  return (dark ? DUSK : DAY).wall;
}

/** The colours of what stands on the wall, chosen against it so words and buttons read in both lights. */
export interface WallLightInk {
  /** Words on the wall, and quieter ones. */
  ink: string;
  soft: string;
  /** The lip under a white button. */
  whiteLip: string;
  /** The wall's own button, a deeper step of the wall, with its lip and its words. */
  button: string;
  buttonLip: string;
  buttonInk: string;
  /** A small tag on a button's corner. */
  tag: string;
  tagInk: string;
}

const DAY_INK: WallLightInk = {
  ink: '#1b2333',
  soft: '#2c3648',
  whiteLip: '#c3cad6',
  button: '#2b333f',
  buttonLip: '#151a22',
  buttonInk: '#ffffff',
  tag: '#e7ebf1',
  tagInk: '#3a4558',
};
const DUSK_INK: WallLightInk = {
  ink: '#f2efe8',
  soft: '#c9cbd2',
  whiteLip: '#a9b0bb',
  button: '#3e4652',
  buttonLip: '#1a1f28',
  buttonInk: '#f2efe8',
  tag: '#3a4458',
  tagInk: '#e8eaee',
};

export function wallLightInk(dark = false): WallLightInk {
  return dark ? DUSK_INK : DAY_INK;
}

export interface WallLightOptions {
  /** The page's width and height in points or CSS pixels. */
  width: number;
  height: number;
  /** Where the light may fall: the top share of the page, above whatever the page sets under it. */
  lightIn?: number;
  dark?: boolean;
  /** The accessible label; empty where the picture only sits behind the page. */
  title?: string;
  idPrefix?: string;
}

/** A point on the patch in its widths from its top left corner, down and across alike. */
type At = readonly [number, number];

const r4 = (v: number): number => Math.round(v * 10000) / 10000;

/** An apple leaf from `base`, `len` long at `deg` degrees: rounder than a lance, widest a little before its middle. */
function leaf(base: At, len: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  const [bx, by] = base;
  const wide = len * 0.32;
  const tip: At = [bx + Math.cos(a) * len, by + Math.sin(a) * len];
  const mid: At = [bx + Math.cos(a) * len * 0.4, by + Math.sin(a) * len * 0.4];
  const off: At = [-Math.sin(a) * wide, Math.cos(a) * wide];
  return `M${r4(bx)} ${r4(by)}Q${r4(mid[0] + off[0])} ${r4(mid[1] + off[1])} ${r4(tip[0])} ${r4(tip[1])}Q${r4(mid[0] - off[0])} ${r4(mid[1] - off[1])} ${r4(bx)} ${r4(by)}Z`;
}

/** An apple `r` across from its middle at `c`: broad shoulders, a dip where its stalk goes in, a little narrower below. */
function apple(c: At, r: number): string {
  const [x, y] = c;
  const p = (dx: number, dy: number): string => `${r4(x + dx * r)} ${r4(y + dy * r)}`;
  return (
    `M${p(0, -0.78)}` +
    `C${p(0.16, -0.98)} ${p(0.36, -1.02)} ${p(0.56, -0.99)}` +
    `C${p(0.88, -0.94)} ${p(1.03, -0.6)} ${p(1, -0.12)}` +
    `C${p(0.97, 0.38)} ${p(0.74, 0.9)} ${p(0.42, 0.96)}` +
    `C${p(0.24, 0.99)} ${p(0.1, 0.9)} ${p(0, 0.88)}` +
    `C${p(-0.1, 0.9)} ${p(-0.24, 0.99)} ${p(-0.42, 0.96)}` +
    `C${p(-0.74, 0.9)} ${p(-0.97, 0.38)} ${p(-1, -0.12)}` +
    `C${p(-1.03, -0.6)} ${p(-0.88, -0.94)} ${p(-0.56, -0.99)}` +
    `C${p(-0.36, -1.02)} ${p(-0.16, -0.98)} ${p(0, -0.78)}Z`
  );
}

/** A twig as a cubic curve in patch widths, with the width it is drawn at. */
interface Twig {
  from: At;
  c1: At;
  c2: At;
  to: At;
  w: number;
  /** Where leaves grow along it, from 0 at its start to 1 at its tip, each on the other side from the last. */
  leaves: number[];
  /** How long its leaves are. */
  len: number;
}

const TWIGS: Twig[] = [
  { from: [-0.26, 0.16], c1: [0, 0.17], c2: [0.3, 0.28], to: [0.55, 0.42], w: 0.036, leaves: [0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.92], len: 0.19 },
  { from: [0.55, 0.42], c1: [0.72, 0.51], c2: [0.88, 0.55], to: [1.04, 0.55], w: 0.02, leaves: [0.14, 0.32, 0.5, 0.68, 0.86, 1], len: 0.17 },
  { from: [0.17, 0.22], c1: [0.25, 0.12], c2: [0.36, 0.05], to: [0.52, 0], w: 0.016, leaves: [0.2, 0.4, 0.6, 0.8, 1], len: 0.17 },
  { from: [0.75, 0.52], c1: [0.79, 0.45], c2: [0.85, 0.4], to: [0.93, 0.37], w: 0.011, leaves: [0.3, 0.65, 1], len: 0.15 },
  { from: [0.3, 0.29], c1: [0.27, 0.38], c2: [0.24, 0.46], to: [0.2, 0.54], w: 0.011, leaves: [0.35, 0.7, 1], len: 0.15 },
  // The twig the apple hangs from, its stalk running into the dip at the apple's top.
  { from: [0.5, 0.39], c1: [0.53, 0.47], c2: [0.56, 0.56], to: [0.568, 0.66], w: 0.012, leaves: [0.4], len: 0.15 },
];

/** The point on `tw` at `t`, and the way it runs there in degrees. */
function along(tw: Twig, t: number): { at: At; deg: number } {
  const u = 1 - t;
  const at: At = [0, 1].map((i) => u * u * u * tw.from[i]! + 3 * u * u * t * tw.c1[i]! + 3 * u * t * t * tw.c2[i]! + t * t * t * tw.to[i]!) as unknown as At;
  const d = [0, 1].map((i) => 3 * u * u * (tw.c1[i]! - tw.from[i]!) + 6 * u * t * (tw.c2[i]! - tw.c1[i]!) + 3 * t * t * (tw.to[i]! - tw.c2[i]!));
  return { at, deg: (Math.atan2(d[1]!, d[0]!) * 180) / Math.PI };
}

/** The apple branch, in patch widths: twigs as strokes with their widths, then the leaves and the apple. */
function appleBranch(): { stems: { d: string; w: number }[]; shapes: string[] } {
  const stems = TWIGS.map((tw) => ({ d: `M${tw.from[0]} ${tw.from[1]}C${tw.c1[0]} ${tw.c1[1]} ${tw.c2[0]} ${tw.c2[1]} ${tw.to[0]} ${tw.to[1]}`, w: tw.w }));
  const shapes: string[] = [];
  let side = 1;
  for (const tw of TWIGS) {
    for (const t of tw.leaves) {
      const { at, deg } = along(tw, t);
      // A leaf leans out toward the tip, the tip's own leaf runs straight on, and each droops a little under its weight.
      const out = t === 1 ? deg : deg + side * 44;
      shapes.push(leaf(at, tw.len * (t === 1 ? 0.9 : 1), out + (90 - out) * 0.14));
      side = -side;
    }
  }
  shapes.push(apple([0.572, 0.745], 0.11));
  return { stems, shapes };
}

/**
 * The bird on the sill, traced from the owner's reference: one outline as cubic runs (a start point, then three points
 * per curve), from its forehead down its breast, under its tail and back over its crown to its beak. In its own units,
 * about 100 from beak to tail, with its feet at 0.
 */
const BIRD_OUTLINE = [
  8.6, -61.4, 9.2, -59.3, 9.4, -56.5, 9.7, -54.0, 10.0, -51.5, 10.2, -49.0, 10.3, -46.5, 10.5, -43.9, 10.2, -41.3, 10.5, -38.9,
  10.9, -36.4, 11.5, -34.0, 12.6, -31.8, 13.7, -29.7, 15.4, -27.6, 17.1, -25.8, 18.8, -24.0, 20.9, -22.4, 22.9, -20.9, 25.0, -19.5,
  27.1, -18.0, 29.4, -17.0, 31.6, -15.9, 34.0, -15.0, 36.4, -14.6, 38.9, -14.2, 41.5, -14.4, 44.0, -14.4, 46.5, -14.4, 49.1, -14.3,
  51.6, -14.6, 54.1, -14.9, 56.5, -15.8, 59.0, -16.1, 61.5, -16.3, 64.1, -16.5, 66.6, -16.2, 69.1, -16.0, 71.6, -15.4, 74.0, -14.7,
  76.4, -13.9, 78.7, -12.8, 81.0, -11.8, 83.3, -10.8, 85.6, -9.6, 87.8, -8.6, 90.1, -7.5, 93.2, -5.2, 94.7, -5.6, 96.2, -5.9,
  97.4, -8.9, 96.8, -10.5, 96.2, -12.2, 93.2, -13.9, 91.1, -15.3, 89.1, -16.7, 86.6, -17.6, 84.5, -19.0, 82.5, -20.4, 80.2, -21.8,
  78.6, -23.7, 77.0, -25.5, 76.3, -28.0, 74.9, -30.0, 73.5, -32.1, 72.0, -34.2, 70.3, -36.0, 68.6, -37.9, 66.5, -39.4, 64.6, -41.1,
  62.8, -42.8, 61.0, -44.6, 59.1, -46.3, 57.3, -48.0, 55.5, -49.8, 53.5, -51.4, 51.5, -52.9, 49.4, -54.4, 47.3, -55.7, 45.1, -57.0,
  42.6, -57.8, 40.7, -59.3, 38.7, -60.8, 37.1, -62.8, 35.5, -64.7, 33.9, -66.7, 32.7, -69.1, 30.9, -70.8, 29.1, -72.5, 27.0, -74.0,
  24.7, -74.7, 22.4, -75.4, 19.6, -75.3, 17.2, -75.1, 14.7, -74.8, 11.7, -74.1, 9.9, -73.3, 8.0, -72.4, 7.6, -70.8, 6.0, -70.0,
  4.4, -69.2, 0.0, -68.9, 0.0, -68.3, 0, -67.8, 4.4, -67.8, 5.8, -66.7, 7.3, -65.5, 7.9, -63.6, 8.6, -61.4,
];
/** Its eye, where the light shows through, and its legs, from body to sill, in the same units. */
const BIRD_EYE = { at: [14.5, -69.2], r: 1.4 } as const;
const BIRD_LEGS: readonly (readonly [At, At])[] = [
  [[37.5, -15.2], [28.2, 0]],
  [[50.8, -15.2], [43.2, 0]],
];

/**
 * The bird in patch widths, standing on a sill `sill` widths down with its beak at `x`, `len` widths from beak to tail:
 * its body and eye as one path (the eye a hole in it), and its legs.
 */
function sillBird(x: number, sill: number, len: number): { body: string; legs: string[] } {
  const k = len / 100;
  const at = (u: number, v: number): string => `${r4(x + u * k)} ${r4(sill + v * k)}`;
  let body = `M${at(BIRD_OUTLINE[0]!, BIRD_OUTLINE[1]!)}`;
  for (let i = 2; i < BIRD_OUTLINE.length; i += 6) {
    const q = BIRD_OUTLINE.slice(i, i + 6);
    body += `C${at(q[0]!, q[1]!)} ${at(q[2]!, q[3]!)} ${at(q[4]!, q[5]!)}`;
  }
  // The eye as four quarter curves, a hole in the body under the even-odd rule.
  const [ex, ey] = BIRD_EYE.at;
  const r = BIRD_EYE.r;
  const c = r * 0.5523;
  body +=
    `ZM${at(ex + r, ey)}C${at(ex + r, ey - c)} ${at(ex + c, ey - r)} ${at(ex, ey - r)}` +
    `C${at(ex - c, ey - r)} ${at(ex - r, ey - c)} ${at(ex - r, ey)}` +
    `C${at(ex - r, ey + c)} ${at(ex - c, ey + r)} ${at(ex, ey + r)}` +
    `C${at(ex + c, ey + r)} ${at(ex + r, ey + c)} ${at(ex + r, ey)}Z`;
  return { body, legs: BIRD_LEGS.map(([a, b]) => `M${at(a[0], a[1])}L${at(b[0], b[1])}`) };
}

/** The window's opening as a path in page points: straight sides and a low arch, its sill flat. */
function windowPath(x: number, y: number, w: number, h: number): string {
  const rise = w * 0.36;
  return (
    `M${n(x)} ${n(y + h)}V${n(y + rise)}` +
    `C${n(x)} ${n(y + rise * 0.3)} ${n(x + w * 0.22)} ${n(y)} ${n(x + w / 2)} ${n(y)}` +
    `C${n(x + w * 0.78)} ${n(y)} ${n(x + w)} ${n(y + rise * 0.3)} ${n(x + w)} ${n(y + rise)}` +
    `V${n(y + h)}Z`
  );
}

/** The grain over the whole wall: a small tile of faint light and dark specks, the same every time it is drawn. */
function grainTile(id: string, strength: number): string {
  let seed = 11;
  const rand = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const size = 48;
  const specks: string[] = [];
  for (let i = 0; i < 220; i++) {
    const light = rand() < 0.5;
    const r = 0.25 + rand() * 0.3;
    specks.push(
      `<circle cx="${n(rand() * size)}" cy="${n(rand() * size)}" r="${n3(r)}" fill="${light ? '#ffffff' : '#000000'}" fill-opacity="${n3(strength * (0.5 + rand()))}"/>`,
    );
  }
  return `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${specks.join('')}</pattern>`;
}

/** Narrower than this, in points, a window reads as a smudge and its bird as a speck, so the wall stays bare. */
const SMALLEST_WINDOW = 64;

/**
 * Where the light falls on a page `width` × `height` whose top `lightIn` share is free: its box in page points, or
 * null where the words leave too little room above them for a window.
 */
export function wallLightPatch(width: number, height: number, lightIn = 0.56): { x: number; y: number; width: number; height: number } | null {
  const room = height * Math.min(1, Math.max(0, lightIn));
  const pw = Math.min(width * 0.54, room * 0.6);
  if (pw < SMALLEST_WINDOW) return null;
  const ph = Math.min(pw * 1.42, room * 0.8);
  return { x: (width - pw) / 2, y: Math.max(room * 0.14, (room - ph) * 0.62), width: pw, height: ph };
}

/** The picture as an SVG document, `width` × `height`. */
export function wallLightSvg(options: WallLightOptions): string {
  const width = checkSize(options.width, 390);
  const height = checkSize(options.height, 844);
  const dark = options.dark ?? false;
  const p = dark ? DUSK : DAY;
  const id = prefixFor(options.idPrefix, 'wl', dark);
  const wall = `<linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.wallTop}"/><stop offset="0.5" stop-color="${p.wall}"/></linearGradient>`;
  const patch = wallLightPatch(width, height, options.lightIn);
  const lit = patch ? windowLight(p, id, width, height, patch) : { defs: [], parts: [] };
  const defs = [wall, ...lit.defs, grainTile(`${id}g`, p.grain)];
  const parts = [`<rect width="${n(width)}" height="${n(height)}" fill="url(#${id}w)"/>`, ...lit.parts, `<rect width="${n(width)}" height="${n(height)}" fill="url(#${id}g)"/>`];

  const title = options.title ?? '';
  const t = `${id}t`;
  const label = title ? ` role="img" aria-labelledby="${t}"` : ' aria-hidden="true"';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${n(width)} ${n(height)}"${label}>` +
    (title ? `<title id="${t}">${escapeXml(title)}</title>` : '') +
    `<defs>${defs.join('')}</defs>${parts.join('')}</svg>`
  );
}

/** The window of light on the wall, with the branch's and the bird's shadows in it: its defs and its drawing. */
function windowLight(
  p: WallPalette,
  id: string,
  width: number,
  height: number,
  { x: px, y: py, width: pw, height: ph }: { x: number; y: number; width: number; height: number },
): { defs: string[]; parts: string[] } {
  // The branch is drawn in patch widths, down as well as across, so the apple stays round on any phone.
  const inPatch = (d: string): string => d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, u: string, v: string) => `${n(px + Number(u) * pw)} ${n(py + Number(v) * pw)}`);

  // A shadow is simply the wall where the light does not reach: the wall's own colour at the window's height.
  const shade = mix(p.wallTop, p.wall, Math.min(1, (py + ph / 2) / (height * 0.5)));
  const soft = pw * 0.015;
  const defs = [
    `<radialGradient id="${id}b" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${p.bloom}" stop-opacity="0.6"/><stop offset="1" stop-color="${p.bloom}" stop-opacity="0"/></radialGradient>`,
    `<radialGradient id="${id}l" cx="0.42" cy="0.38" r="0.75"><stop offset="0" stop-color="${p.light}"/><stop offset="1" stop-color="${p.lightLow}"/></radialGradient>`,
    `<filter id="${id}s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${n3(soft)}"/></filter>`,
    `<filter id="${id}f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${n3(pw * 0.011)}"/></filter>`,
    // The bird sits close to the window, so its shadow is sharper than the branch's out in the tree.
    `<filter id="${id}k" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${n3(pw * 0.0035)}"/></filter>`,
    `<clipPath id="${id}c"><path d="${windowPath(px - soft * 3, py - soft * 3, pw + soft * 6, ph + soft * 6)}"/></clipPath>`,
  ];

  const branch = appleBranch();
  // On the sill, right of the middle, facing into the room's light from the left, as in the reference.
  const bird = sillBird(0.535, ph / pw, 0.29);
  const parts = [
    `<ellipse cx="${n(px + pw / 2)}" cy="${n(py + ph * 0.55)}" rx="${n(pw * 1.05)}" ry="${n(ph * 0.85)}" fill="url(#${id}b)"/>`,
    `<path d="${windowPath(px, py, pw, ph)}" fill="url(#${id}l)" filter="url(#${id}s)"/>`,
    // The shadow is kept to the light and a little round it, so its soft edges meet the wall as the light's own do.
    `<g clip-path="url(#${id}c)"><g filter="url(#${id}f)">`,
    ...branch.stems.map((s) => `<path d="${inPatch(s.d)}" fill="none" stroke="${shade}" stroke-width="${n3(s.w * pw)}" stroke-linecap="round"/>`),
    ...branch.shapes.map((d) => `<path d="${inPatch(d)}" fill="${shade}"/>`),
    '</g>',
    `<g filter="url(#${id}k)">`,
    `<path d="${inPatch(bird.body)}" fill="${shade}" fill-rule="evenodd"/>`,
    ...bird.legs.map((d) => `<path d="${inPatch(d)}" fill="none" stroke="${shade}" stroke-width="${n3(Math.max(0.9, pw * 0.0042))}" stroke-linecap="round"/>`),
    '</g></g>',
  ];
  return { defs, parts };
}
