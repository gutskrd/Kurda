import { describe, expect, it } from 'vitest';

/*
 * Rules every stylesheet keeps: the website wears the slate page and the one green, so none may bring back violet, and
 * a label's capitals and letter spacing follow the script (tokens.css). Every stylesheet under src is read from disk,
 * since an imported stylesheet arrives empty in tests; the file-system calls are typed here so the browser-typed app
 * cannot reach for them.
 */
interface FileSystem {
  readFileSync(file: string, encoding: 'utf8'): string;
  readdirSync(dir: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
}
const fileSystem = 'node:fs';
const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ fileSystem)) as FileSystem;

// the src folder, as a plain path cut from this file's own: the test page's URL class does not resolve file addresses
const src = decodeURIComponent(import.meta.url.replace(/^file:\/\//, '').replace(/styles\/[^/]+$/, ''));

function stylesheets(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return stylesheets(`${dir}${entry.name}/`);
    return entry.name.endsWith('.css') ? [`${dir}${entry.name}`] : [];
  });
}

/** Violet to magenta, in `#rgb`, `#rrggbb` or `rgb(a)(r, g, b…)`. */
function isViolet(colour: string): boolean {
  const rgb = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(colour);
  const hex = colour.length === 4 ? colour.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : colour;
  const [r, g, b] = rgb ? [1, 2, 3].map((i) => Number(rgb[i])) : [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const max = Math.max(r!, g!, b!);
  const chroma = max - Math.min(r!, g!, b!);
  if (chroma < 8) return false;
  const hue = 60 * (max === r ? ((g! - b!) / chroma + 6) % 6 : max === g ? (b! - r!) / chroma + 2 : (r! - g!) / chroma + 4);
  return hue >= 250 && hue <= 330;
}

describe('the website’s stylesheets', () => {
  const sheets = stylesheets(src);

  it('are all found', () => {
    expect(sheets.length).toBeGreaterThan(40);
  });

  it('wear no violet anywhere', () => {
    const found = sheets.flatMap((file) => {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const colours = css.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\([^)]*\)/gi) ?? [];
      return colours.filter(isViolet).map((colour) => `${file.slice(src.length)} ${colour}`);
    });
    expect(found).toEqual([]);
  });

  it('leave capitals and letter spacing to the script being written', () => {
    // codes, counters and typing texts, which are Latin letters or digits in every language
    const latin = ['.cr-reference', '.cmp-foot .cmp-count', '.race-text', '.parental-code-input', '.parental-code'];
    const found = sheets.flatMap((file) => {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((rule) => /letter-spacing: -?0?\.\d|text-transform: uppercase/.test(rule[2]!));
      return rules.map((rule) => rule[1]!.trim()).filter((selector) => !latin.includes(selector));
    });
    expect(found).toEqual([]);
  });

  it('catch a violet when one is there', () => {
    expect(['#8a5bd6', '#c9b5ff', 'rgba(143, 107, 255, 0.4)', '#a7f'].every(isViolet)).toBe(true);
    expect(['#32d46b', '#1f3840', '#f2b632', 'rgba(238, 245, 247, 0.7)', '#ff8fbd'].some(isViolet)).toBe(false);
  });
});
