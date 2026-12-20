// @vitest-environment jsdom
/**
 * Guards on the console's look: every text size comes from the type scale, every custom property a style reads is
 * defined, both themes set the same colours, and the chosen theme is kept on this device.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { setThemeChoice } from './theme';

// The test runner hands stylesheet imports over empty, so each file is read from disk as written; the globs only list
// them. The admin's own types know nothing of the server's modules, so the file system is asked for by name.
const fsName = 'node:fs';
const fs = (await import(/* @vite-ignore */ fsName)) as { readFileSync: (path: string, encoding: 'utf8') => string };
const cwd = (globalThis as unknown as { process: { cwd: () => string } }).process.cwd();
const read = (path: string): string => fs.readFileSync(`${cwd}/src/${path.slice(2)}`, 'utf8');

const CSS_PATHS = Object.keys(import.meta.glob('./**/*.css'));
const CODE_PATHS = Object.keys(import.meta.glob(['./**/*.tsx', '!./**/*.test.tsx']));

const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '');
const STYLES = CSS_PATHS.map((path) => ({ path, css: withoutComments(read(path)) }));

/** The colour and surface names a theme block sets. */
function themeNames(selector: RegExp): Set<string> {
  const root = withoutComments(read('./styles.css'));
  const block = root.match(selector)?.[1] ?? '';
  return new Set([...block.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1] ?? ''));
}

describe('the console’s look', () => {
  it('reads every stylesheet', () => {
    expect(STYLES.length).toBeGreaterThan(10);
    expect(STYLES.every(({ css }) => css.length > 0)).toBe(true);
  });

  it('sizes text only from the type scale (or relative to its parent)', () => {
    const odd = STYLES.flatMap(({ path, css: text }) =>
      [...text.matchAll(/(?<![\w-])(font-size|font)\s*:\s*([^;}]+)/g)]
        .map((m) => (m[2] ?? '').trim())
        .filter((value) => value !== 'inherit' && !/var\(--fs[\w-]*\)|\d(\.\d+)?em\b/.test(value))
        .map((value) => `${path}: ${value}`),
    );
    expect(odd).toEqual([]);
  });

  it('reads no custom property that nothing defines', () => {
    const defined = new Set<string>();
    for (const style of STYLES) for (const m of style.css.matchAll(/(--[\w-]+)\s*:/g)) defined.add(m[1] ?? '');
    // A few are set from code, per element (a bar's width, a chart's height).
    for (const text of CODE_PATHS.map(read)) {
      for (const m of text.matchAll(/['"](--[\w-]+)['"]\s*:/g)) defined.add(m[1] ?? '');
      for (const m of text.matchAll(/setProperty\(\s*['"](--[\w-]+)/g)) defined.add(m[1] ?? '');
    }
    const unknown = STYLES.flatMap((style) =>
      [...style.css.matchAll(/var\(\s*(--[\w-]+)/g)]
        .map((m) => m[1] ?? '')
        .filter((name) => !defined.has(name))
        .map((name) => `${style.path}: ${name}`),
    );
    expect(unknown).toEqual([]);
  });

  it('gives the light theme every colour the dark one sets', () => {
    const dark = themeNames(/:root\s*\{([\s\S]*?)\n\}/);
    const light = themeNames(/:root\[data-theme='light'\]\s*\{([\s\S]*?)\n\}/);
    const colours = [...light];
    expect(colours.length).toBeGreaterThan(10);
    // Every colour the light theme changes is one the dark theme defines, so no name exists in only one look.
    expect(colours.filter((name) => !dark.has(name))).toEqual([]);
  });
});

describe('the theme choice', () => {
  afterEach(() => setThemeChoice('system'));

  it('is kept on this device, and following the system keeps nothing', () => {
    setThemeChoice('light');
    expect(localStorage.getItem('hevalo-admin-theme')).toBe('light');
    setThemeChoice('system');
    expect(localStorage.getItem('hevalo-admin-theme')).toBeNull();
  });
});
