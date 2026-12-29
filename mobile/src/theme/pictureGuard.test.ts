import { expect, it } from 'vitest';

/** Node's own parts, which this workspace's types do not describe: the test reads the plugin and the library it changes. */
const MODULE = 'node:module';
const FILES = 'node:fs';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): ((path: string) => unknown) & { resolve(path: string): string } };
const { readFileSync } = (await import(/* @vite-ignore */ FILES)) as { readFileSync(path: string, encoding: 'utf8'): string };
const find = createRequire(import.meta.url);
const plugin = find('../../plugins/withPictureGuard.cjs') as { guardPictures(podfile: string): string; STOPS: string; FILE: string };

it('finds the one place where the library stops an iPhone for a picture of a page that is gone, and an answer of none after it', () => {
  const library = readFileSync(find.resolve('@shopify/react-native-skia/package.json').replace('package.json', plugin.FILE), 'utf8');
  expect(library.split(plugin.STOPS)).toHaveLength(2);
  expect(library.split(plugin.STOPS)[1]!.trimStart().startsWith('return nullptr;')).toBe(true);
  expect(library.split('RCTFatal(')).toHaveLength(2);
});

it('changes it once, as the pods are put in place', () => {
  const podfile = "target 'Hevalo' do\n  post_install do |installer|\n    react_native_post_install(installer)\n  end\nend\n";
  const guarded = plugin.guardPictures(podfile);
  expect(guarded).toContain(plugin.STOPS);
  expect(guarded.indexOf(plugin.STOPS)).toBeLessThan(guarded.indexOf('react_native_post_install'));
  expect(plugin.guardPictures(guarded)).toBe(guarded);
  expect(() => plugin.guardPictures('target')).toThrow();
});
