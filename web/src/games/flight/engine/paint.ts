/**
 * What the flight's drawing shares: the logical stage size, seeded randomness, colour arithmetic and canvases that may
 * have no 2D context (a test page has none), in which case nothing is drawn and nothing throws.
 */

export const TAU = Math.PI * 2;
/** The stage's logical width; its height follows the screen's shape. */
export const W = 390;
/** The land's strip, which repeats without a seam as it scrolls. */
export const TILE = 2340;

export type Pen = CanvasRenderingContext2D;

export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const clamp01 = (t: number): number => clamp(t, 0, 1);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (u: number): number => {
  const x = clamp01(u);
  return x * x * (3 - 2 * x);
};

/** A repeatable stream of numbers in [0, 1) from a seed. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

export function shuffle<T>(list: readonly T[], seed: number): T[] {
  const r = rng(seed);
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const toHex = (c: number): string => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0');

export function mixHex(a: string, b: string, t: number): string {
  const x = hexRgb(a);
  const y = hexRgb(b);
  return '#' + x.map((c, i) => toHex(c + (y[i]! - c) * t)).join('');
}

/** Darker toward black for a negative `k`, lighter toward white for a positive one. */
export function shadeHex(h: string, k: number): string {
  return '#' + hexRgb(h).map((c) => toHex(k < 0 ? c * (1 + k) : c + (255 - c) * k)).join('');
}

/** A canvas's 2D context, or null where the page cannot draw. */
export function penOf(c: HTMLCanvasElement): Pen | null {
  try {
    return c.getContext('2d');
  } catch {
    return null;
  }
}

/** A detached canvas of the given size in device pixels, with its pen. */
export function sheet(w: number, h: number): { canvas: HTMLCanvasElement; pen: Pen | null } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w));
  canvas.height = Math.max(1, Math.ceil(h));
  return { canvas, pen: penOf(canvas) };
}

/** Coarse paper grain, laid thinly over the birds and the opening shot so they sit in the painting. */
let grain: { tile: HTMLCanvasElement } | null = null;
export function grainTile(): HTMLCanvasElement {
  if (grain) return grain.tile;
  const { canvas, pen } = sheet(64, 64);
  if (pen) {
    const d = pen.createImageData(64, 64);
    const r = rng(7);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = r() < 0.5 ? 0 : 255;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
      d.data[i + 3] = 90 + r() * 120;
    }
    pen.putImageData(d, 0, 0);
  }
  grain = { tile: canvas };
  return canvas;
}
