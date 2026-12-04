/**
 * The seal a learner presses onto their own road when they name it: red wax poured and pressed like the certificate's
 * (art/certificate.ts `pressedWax`), its field left smooth for the first letter of their name, which the apps set into
 * it in type (`ROAD_SEAL_FIELD` says where), so the seal carries their mark and no one else's.
 */
import { pressedWax } from './certificate.js';
import { pathWaxColours } from './path-land.js';
import { mix, n2, prefixFor } from './svg.js';
import { ellipsePath, fill } from './valley.js';

/** The seal's own square, and its pour across. */
const BOX = 120;
const R = 46;

/** Where the smooth field sits on the seal's square, as shares of it, for the letter the apps set there. */
export const ROAD_SEAL_FIELD = { cx: 0.5, cy: 0.5, r: (R * 0.62) / BOX } as const;

export interface RoadSealOptions {
  size?: number;
  /** The evening's wax, a shade deeper. */
  dark?: boolean;
  idPrefix?: string;
}

export function roadSealSvg(opts: RoadSealOptions = {}): string {
  const size = opts.size ?? 96;
  if (!(size > 0) || !Number.isFinite(size)) throw new RangeError(`art: size must be a positive number, got ${String(opts.size)}`);
  const dark = opts.dark === true;
  const prefix = prefixFor(opts.idPrefix, 'road-seal', dark ? 'dark' : 'light');
  const wax = pathWaxColours(dark);
  let defs = '';
  let count = 0;
  const clip = (d: string): string => {
    count += 1;
    const id = `${prefix}c${count}`;
    defs += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    return id;
  };
  const c = BOX / 2;
  let body = pressedWax(c, c, R, wax, 'road-seal', clip);
  // The field inside the beads, sunk a step and shaded under its upper lip, smooth for the letter.
  const field = ellipsePath(c, c, R * 0.62, R * 0.62);
  body += fill(field, wax.field);
  body += `<g clip-path="url(#${clip(field)})">${fill(`${field}${ellipsePath(c + 1.6, c + 1.9, R * 0.62, R * 0.62)}`, mix(wax.field, wax.wallShade, 0.45)).replace('<path', '<path fill-rule="evenodd"')}</g>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${n2(size)}" height="${n2(size)}" viewBox="0 0 ${BOX} ${BOX}" aria-hidden="true" focusable="false">` +
    `${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>`
  );
}

/** The wax colours the apps draw the letter in: raised in the seal's face colour, lit and shaded as the beads are. */
export function roadSealInk(dark = false): { face: string; light: string; shade: string } {
  const wax = pathWaxColours(dark);
  return { face: mix(wax.face, wax.light, 0.3), light: wax.wallLight, shade: wax.wallShade };
}
