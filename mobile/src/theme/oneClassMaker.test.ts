import { expect, it } from 'vitest';

/** Node's own parts, which this workspace's types do not describe: the test reads the plugin and the library it changes. */
const MODULE = 'node:module';
const FILES = 'node:fs';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as {
  createRequire(from: string): ((path: string) => unknown) & { resolve(path: string, how?: { paths: string[] }): string };
};
const { readFileSync } = (await import(/* @vite-ignore */ FILES)) as { readFileSync(path: string, encoding: 'utf8'): string };
const find = createRequire(import.meta.url);
const plugin = find('../../plugins/withOneClassMaker.cjs') as { makeOnce(gradle: string): string; EACH: string; ONE: string; FILE: string };

it('finds the one place where the library hands the engine source for a class', () => {
  const library = find.resolve('expo-modules-core/package.json', { paths: [find.resolve('expo/package.json')] });
  const file = readFileSync(library.replace('package.json', plugin.FILE), 'utf8');
  expect(file.split(plugin.EACH)).toHaveLength(2);
  expect(file.split('evaluateJavaScript')).toHaveLength(2);
});

it('hands it over once, and what comes of it makes classes by their names', () => {
  const source = [...plugin.ONE.matchAll(/^ {4}"(.*)"\)?;?$/gm)].map(([, line]) => line).join('');
  const make = (0, eval)(source) as (name: string) => new (...args: number[]) => { got?: number[] };
  const [Player, Picture] = [make('Player'), make('Picture')];
  for (const made of [Player, Picture]) {
    Object.defineProperty(made.prototype, '__native_constructor__', {
      value(this: { got?: number[] }, ...args: number[]) {
        this.got = args;
      },
    });
  }
  expect([Player.name, Picture.name]).toEqual(['Player', 'Picture']);
  expect(new Player(1, 2)).toBeInstanceOf(Player);
  expect(new Player(1, 2)).not.toBeInstanceOf(Picture);
  expect(new Player(1, 2).got).toEqual([1, 2]);
});

it('is put in place as the build starts, once', () => {
  const gradle = 'apply plugin: "com.facebook.react.rootproject"\n';
  const made = plugin.makeOnce(gradle);
  expect(made.startsWith(gradle)).toBe(true);
  expect(made).toContain(plugin.EACH);
  expect(made).toContain(plugin.ONE);
  expect(plugin.makeOnce(made)).toBe(made);
});

it('is part of the build', () => {
  const app = find('../../app.json') as { expo: { plugins: (string | [string, unknown])[] } };
  expect(app.expo.plugins).toContain('./plugins/withOneClassMaker.cjs');
});
