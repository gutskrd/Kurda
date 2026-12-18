/**
 * Country flags as small vector pictures in 3:2, drawn by Hevalo itself so they are crisp at any size and no outside
 * service learns who looked at a profile. The states' flags come from an open-licensed set; Kurdistan's, which no
 * state-based set has, Hevalo draws itself (kurdistan-flag.ts). Kept out of the package index so the server never loads it.
 */
import * as STATES from 'country-flag-icons/string/3x2';
import { kurdistanFlagSvg } from './kurdistan-flag.js';

const OWN: Record<string, string> = { KU: kurdistanFlagSvg() };
const ALL = STATES as unknown as Record<string, string | undefined>;

/** A country's flag as SVG markup, or null for a code that has none. */
export function flagSvg(code: string): string | null {
  const key = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(key)) return null;
  return OWN[key] ?? ALL[key] ?? null;
}

/** The flag as a picture address, for an image element. */
export function flagDataUrl(code: string): string | null {
  const svg = flagSvg(code);
  return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null;
}
