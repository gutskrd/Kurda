import { describe, expect, it } from 'vitest';

/*
 * The flight paints most of its colours on canvas, where the stylesheet check for violet cannot see them, so every
 * source of the flight is read from disk here: nothing it draws or styles may be violet. The file-system calls are typed
 * here so the browser-typed app cannot reach for them.
 */
interface FileSystem {
  readFileSync(file: string, encoding: 'utf8'): string;
  readdirSync(dir: string): string[];
}
const fileSystem = 'node:fs';
const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ fileSystem)) as FileSystem;

// this folder, as a plain path cut from this file's own
const here = decodeURIComponent(import.meta.url.replace(/^file:\/\//, '').replace(/[^/]+$/, ''));

/** Violet to magenta, in `#rgb`, `#rrggbb` or `rgb(a)(r, g, b…)`. */
function isViolet(colour: string): boolean {
  const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(colour);
  const hex = colour.length === 4 ? colour.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : colour;
  const [r = 0, g = 0, b = 0] = rgb ? [1, 2, 3].map((i) => Number(rgb[i])) : [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);
  if (chroma < 8) return false;
  const hue = 60 * (max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4);
  return hue >= 250 && hue <= 330;
}

describe('the flight’s colours', () => {
  // the land is painted ahead, by a script of its own
  const files = [...['', 'scene/'].flatMap((folder) => readdirSync(`${here}${folder}`).map((f) => folder + f)).filter((f) => /\.(ts|css)$/.test(f) && !f.endsWith('.test.ts')), '../../../../../scripts/flight-art/floor.ts'];

  it('are all read', () => {
    expect(files).toEqual(expect.arrayContaining(['scene/scene.ts', 'pigeon.ts', 'game.ts', 'flight.css']));
  });

  it('wear no violet anywhere', () => {
    const found = files.flatMap((file) => {
      const text = readFileSync(`${here}${file}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const colours = text.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\([^)]*\)/gi) ?? [];
      return colours.filter(isViolet).map((colour) => `${file} ${colour}`);
    });
    expect(found).toEqual([]);
  });
});
