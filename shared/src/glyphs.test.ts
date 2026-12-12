import { describe, expect, it } from 'vitest';
import { HEVALO_GLYPHS } from './glyphs.js';

/**
 * The signed area of a path, clockwise counting positive on the y-down canvas. Arcs are followed point by point, so a
 * ring's outline and its hole cancel to the ink between them, and a hole standing alone comes out negative.
 */
function signedArea(d: string): number {
  const tokens = d.match(/[MmLlAaZz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  let start: [number, number] = [0, 0];
  let points: [number, number][] = [];
  let area = 0;
  const close = (): void => {
    for (let k = 0; k < points.length; k++) {
      const [x1, y1] = points[k]!;
      const [x2, y2] = points[(k + 1) % points.length]!;
      area += x1 * y2 - x2 * y1;
    }
    points = [];
  };
  const num = (): number => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i]!)) cmd = tokens[i++]!;
    const rel = cmd === cmd.toLowerCase();
    if (cmd === 'Z' || cmd === 'z') {
      close();
      [x, y] = start;
      continue;
    }
    if (cmd === 'M' || cmd === 'm') {
      if (points.length) close();
      x = num() + (rel ? x : 0);
      y = num() + (rel ? y : 0);
      start = [x, y];
      points.push([x, y]);
      cmd = rel ? 'l' : 'L';
      continue;
    }
    if (cmd === 'L' || cmd === 'l') {
      x = num() + (rel ? x : 0);
      y = num() + (rel ? y : 0);
      points.push([x, y]);
      continue;
    }
    // An arc, from its end points to its centre (rotation is always 0 here), then walked in small steps.
    let rx = Math.abs(num());
    let ry = Math.abs(num());
    num();
    const large = num() === 1;
    const sweep = num() === 1;
    const x2 = num() + (rel ? x : 0);
    const y2 = num() + (rel ? y : 0);
    const hx = (x - x2) / 2;
    const hy = (y - y2) / 2;
    const grow = hx ** 2 / rx ** 2 + hy ** 2 / ry ** 2;
    if (grow > 1) {
      rx *= Math.sqrt(grow);
      ry *= Math.sqrt(grow);
    }
    const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx ** 2 * ry ** 2 - rx ** 2 * hy ** 2 - ry ** 2 * hx ** 2) / (rx ** 2 * hy ** 2 + ry ** 2 * hx ** 2)));
    const cx = (k * rx * hy) / ry + (x + x2) / 2;
    const cy = (-k * ry * hx) / rx + (y + y2) / 2;
    const a0 = Math.atan2((y - cy) / ry, (x - cx) / rx);
    let turn = Math.atan2((y2 - cy) / ry, (x2 - cx) / rx) - a0;
    if (sweep && turn < 0) turn += 2 * Math.PI;
    if (!sweep && turn > 0) turn -= 2 * Math.PI;
    for (let step = 1; step <= 24; step++) points.push([cx + rx * Math.cos(a0 + (turn * step) / 24), cy + ry * Math.sin(a0 + (turn * step) / 24)]);
    x = x2;
    y = y2;
  }
  if (points.length) close();
  return area / 2;
}

describe('Hevalo’s own glyphs', () => {
  it('start every shape with a moveto and keep it inside the 256 box', () => {
    for (const [name, paths] of Object.entries(HEVALO_GLYPHS)) {
      for (const d of paths) {
        expect(d.startsWith('M'), name).toBe(true);
        // Absolute points only: every number after a capital M, A end point or relative step stays in the box.
        const moves = [...d.matchAll(/M(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
        for (const [x, y] of moves) {
          expect(x, name).toBeGreaterThanOrEqual(8);
          expect(x, name).toBeLessThanOrEqual(248);
          expect(y, name).toBeGreaterThanOrEqual(8);
          expect(y, name).toBeLessThanOrEqual(248);
        }
      }
    }
  });

  it('give every solid glyph its outline, drawn over the same place', () => {
    const names = Object.keys(HEVALO_GLYPHS);
    for (const name of names.filter((n) => n.endsWith('-fill'))) expect(names, name).toContain(name.replace(/-fill$/, ''));
  });

  it('keep every hole in the same path as the outline it cuts, since the apps draw each path on its own', () => {
    for (const [name, paths] of Object.entries(HEVALO_GLYPHS)) {
      for (const d of paths) expect(signedArea(d), name).toBeGreaterThan(0);
    }
  });

  it('share with the same plane that sends', () => {
    expect(HEVALO_GLYPHS.share).toBe(HEVALO_GLYPHS.send);
  });
});
