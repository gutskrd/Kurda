/**
 * Paint that lets the paper show, for an SVG and for the phone's own canvas: the paper's tooth (paper-tooth.ts) in a paint's
 * colour, there where the colour catches. The picture's steps carry their colour and how much each covers in two short
 * lists, so any paint at any dryness is the same small picture with other lists written into it.
 */
import type { Grain } from '../ink.js';
import { TOOTH_HEAD, TOOTH_STEPS, TOOTH_TAIL } from './paper-tooth.js';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Bytes in whole groups of three, as text. */
function text64(bytes: readonly number[]): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const v = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out += LETTERS[v >> 18]! + LETTERS[(v >> 12) & 63]! + LETTERS[(v >> 6) & 63]! + LETTERS[v & 63]!;
  }
  return out;
}

function checksum(bytes: readonly number[]): number {
  let sum = ~0;
  for (const byte of bytes) {
    sum ^= byte;
    for (let k = 0; k < 8; k++) sum = sum & 1 ? (sum >>> 1) ^ 0xedb88320 : sum >>> 1;
  }
  return ~sum >>> 0;
}
const fourBytes = (v: number): number[] => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
function chunk(name: string, data: readonly number[]): number[] {
  const body = [...Array.from(name, (letter) => letter.charCodeAt(0)), ...data];
  return [...fourBytes(data.length), ...body, ...fourBytes(checksum(body))];
}

/** How many points across the tooth's picture is. */
export const GRAIN_SIDE = 256;

/** How much of the colour stays on each step of the paper's height, lowest first, from 0 to 255. */
export function grainCover({ cover, soft }: Grain): number[] {
  return Array.from({ length: TOOTH_STEPS }, (_, i) => {
    const t = Math.max(0, Math.min(1, ((i + 0.5) / TOOTH_STEPS - (1 - cover - soft)) / (2 * soft)));
    return Math.round(255 * t * t * (3 - 2 * t));
  });
}

const tiles = new Map<string, string>();
/** The tooth in a colour (`#rrggbb`) as a PNG in base64: a square that repeats every `grain.size` page units. */
export function grainTile(color: string, grain: Grain): string {
  const key = `${color}${grain.cover}/${grain.soft}`;
  const known = tiles.get(key);
  if (known) return known;
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  // Fifteen of sixteen covers are written, for whole groups of three bytes; the one left out covers whole and is never used.
  const covers = [...grainCover(grain), ...new Array<number>(15 - TOOTH_STEPS).fill(255)];
  const colours = Array.from({ length: 16 }, () => rgb).flat();
  const tile = TOOTH_HEAD + text64([...chunk('PLTE', colours), ...chunk('tRNS', covers)]) + TOOTH_TAIL;
  tiles.set(key, tile);
  return tile;
}

/** What a grained paint is called in a drawing's own list of paints. */
export const grainId = (color: string, { cover, size }: Grain): string => `grain-${color.slice(1)}-${Math.round(cover * 100)}-${size}`;
export const grainHref = (color: string, grain: Grain): string => `data:image/png;base64,${grainTile(color, grain)}`;
