import { expect, it } from 'vitest';

/** Node's own parts, which this workspace's types do not describe: the test reads the plugin and the library it changes. */
const MODULE = 'node:module';
const FILES = 'node:fs';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): ((path: string) => unknown) & { resolve(path: string): string } };
const { readFileSync } = (await import(/* @vite-ignore */ FILES)) as { readFileSync(path: string, encoding: 'utf8'): string };
const find = createRequire(import.meta.url);
const plugin = find('../../plugins/withUnwaitedVoices.cjs') as { waitForNone(podfile: string): string; WAITS: string; ASKS: string; FILE: string };

it('finds the one place where the library waits for a recording to come', () => {
  const library = readFileSync(find.resolve('expo-audio/package.json').replace('package.json', plugin.FILE), 'utf8');
  expect(library.split(plugin.WAITS)).toHaveLength(2);
  expect(library.split('currentDate()')).toHaveLength(2);
});

it('changes it once, as the pods are put in place', () => {
  const podfile = "target 'Hevalo' do\n  post_install do |installer|\n    react_native_post_install(installer)\n  end\nend\n";
  const changed = plugin.waitForNone(podfile);
  expect(changed).toContain(plugin.ASKS);
  expect(changed.indexOf(plugin.ASKS)).toBeLessThan(changed.indexOf('react_native_post_install'));
  expect(plugin.waitForNone(changed)).toBe(changed);
  expect(() => plugin.waitForNone('target')).toThrow();
});

it('is part of the build', () => {
  const app = find('../../app.json') as { expo: { plugins: (string | [string, unknown])[] } };
  expect(app.expo.plugins).toContain('./plugins/withUnwaitedVoices.cjs');
});
