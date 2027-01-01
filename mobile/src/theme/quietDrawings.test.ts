import { expect, it } from 'vitest';

/** Node's own parts, which this workspace's types do not describe: the test reads the plugin and the library it changes. */
const MODULE = 'node:module';
const FILES = 'node:fs';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): ((path: string) => unknown) & { resolve(path: string): string } };
const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ FILES)) as {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, how: { recursive: true }): string[];
};
const find = createRequire(import.meta.url);
const plugin = find('../../plugins/withQuietDrawings.cjs') as { keepQuiet(gradle: string): string; TELLS: string; FILE: string };

it('finds the one place where the library tells the app where each shape lies', () => {
  const library = readFileSync(find.resolve('react-native-svg/package.json').replace('package.json', plugin.FILE), 'utf8');
  expect(library.split(plugin.TELLS)).toHaveLength(2);
  expect(library.split('new SvgOnLayoutEvent')).toHaveLength(2);
});

it('takes it out as the build starts, once', () => {
  const gradle = 'apply plugin: "com.facebook.react.rootproject"\n';
  const quiet = plugin.keepQuiet(gradle);
  expect(quiet.startsWith(gradle)).toBe(true);
  expect(quiet).toContain(plugin.TELLS);
  expect(plugin.keepQuiet(quiet)).toBe(quiet);
});

it('is missed by nobody: no shape in the app is asked where it lies', () => {
  const src = find.resolve('../../app.json').replace('app.json', 'src/');
  const asked = /<(?:Path|G|Circle|Ellipse|Rect|Line|Polygon|Polyline|Use|Mask|ClipPath|TSpan|TextPath|ForeignObject)\s[^<]*\bonLayout=/;
  const pages = readdirSync(src, { recursive: true }).filter((name) => name.endsWith('.tsx'));
  expect(pages.length).toBeGreaterThan(500);
  expect(pages.filter((name) => asked.test(readFileSync(src + name, 'utf8')))).toEqual([]);
});

it('is part of the build', () => {
  const app = find('../../app.json') as { expo: { plugins: (string | [string, unknown])[] } };
  expect(app.expo.plugins).toContain('./plugins/withQuietDrawings.cjs');
});
