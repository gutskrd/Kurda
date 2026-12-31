import { expect, it } from 'vitest';

/** Node's own part, which this workspace's types do not describe: the plugin is read as the build reads it. */
const MODULE = 'node:module';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): (path: string) => unknown };
const find = createRequire(import.meta.url);
type Property = { type: string; key?: string; value: string };
const { askForLess, makeQuicker, keep } = find('../../plugins/withSmallerAndroid.cjs') as {
  askForLess(properties: Property[]): Property[];
  makeQuicker(gradle: string): string;
  keep(rules: string): string;
};

it('asks the release once to leave out what nothing uses, and keeps every other setting', () => {
  const before = [
    { type: 'comment', value: 'ours' },
    { type: 'property', key: 'hermesEnabled', value: 'true' },
    { type: 'property', key: 'android.enableMinifyInReleaseBuilds', value: 'false' },
  ];
  const after = askForLess(before);
  expect(after.slice(0, 2)).toEqual(before.slice(0, 2));
  expect(after.filter((p) => p.key?.startsWith('android.enable')).map((p) => p.value)).toEqual(['true', 'true']);
  expect(askForLess(after)).toEqual(after);
});

it('uses the rules that also make the code quicker, and says so when the build has changed', () => {
  const gradle = 'proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"';
  const after = makeQuicker(gradle);
  expect(after).toBe('proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"');
  expect(makeQuicker(after)).toBe(after);
  expect(() => makeQuicker('proguardFiles "other.pro"')).toThrow();
});

it('names once what is looked up by its name, after the rules that were there', () => {
  const after = keep('-keep class a.b { *; }\n');
  expect(after.startsWith('-keep class a.b { *; }\n')).toBe(true);
  for (const name of ['reactnative.skia.**', 'JSPointerDispatcher', 'ReactNestedScrollView', 'dev.hyo.openiap.**']) expect(after).toContain(name);
  expect(keep(after)).toBe(after);
});

it('is part of the build', () => {
  const app = find('../../app.json') as { expo: { plugins: (string | [string, unknown])[] } };
  expect(app.expo.plugins).toContain('./plugins/withSmallerAndroid.cjs');
});

it('leaves nothing for our own Android parts to look up by its name, which a smaller build may no longer find', async () => {
  const FILES = 'node:fs';
  const { readdirSync, readFileSync } = (await import(/* @vite-ignore */ FILES)) as {
    readdirSync(folder: string, how: { recursive: true }): string[];
    readFileSync(file: string, how: 'utf8'): string;
  };
  const modules = decodeURIComponent(new URL('../../modules/', import.meta.url).pathname);
  const code = readdirSync(modules, { recursive: true }).filter((file) => file.endsWith('.kt'));
  expect(code.length).toBeGreaterThan(5);
  // A record is filled in by its fields' names unless the build writes the filling in beforehand.
  expect(code.filter((file) => /(?<!@OptimizedRecord\s+(?:data )?)class \w+[^{]*:\s*Record\b/.test(readFileSync(modules + file, 'utf8')))).toEqual([]);
});
