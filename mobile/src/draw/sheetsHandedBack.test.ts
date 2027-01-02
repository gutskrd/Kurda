import { expect, it } from 'vitest';

/** Node's own parts, which this workspace's types do not describe: the test reads the plugin and the library it changes. */
const MODULE = 'node:module';
const FILES = 'node:fs';
const { createRequire } = (await import(/* @vite-ignore */ MODULE)) as { createRequire(from: string): ((path: string) => unknown) & { resolve(path: string): string } };
const { readFileSync } = (await import(/* @vite-ignore */ FILES)) as { readFileSync(path: string, encoding: 'utf8'): string };
const find = createRequire(import.meta.url);
const plugin = find('../../plugins/withSheetsHandedBack.cjs') as Record<'inPods' | 'inGradle', (file: string) => string> & Record<'FILE' | 'KEEPS' | 'LETS_GO', string>;

it('finds the one place where what draws on a sheet keeps hold of it', () => {
  const library = readFileSync(find.resolve('@shopify/react-native-skia/package.json').replace('package.json', plugin.FILE), 'utf8');
  expect(library.split(plugin.KEEPS)).toHaveLength(2);
  expect(library).not.toContain(plugin.LETS_GO);
  // Nothing but that other engine asks for the sheet kept there, or the change would take something away.
  const draws = readFileSync(find.resolve('@shopify/react-native-skia/package.json').replace('package.json', 'cpp/api/JsiSkCanvas.h'), 'utf8');
  const others = draws.replace(/#if defined\(SK_GRAPHITE\)[\s\S]*?#endif/g, '');
  expect(others.match(/\b_surface\b/g)).toHaveLength(2);
});

it('changes it once, as either phone’s build starts', () => {
  const podfile = "target 'Hevalo' do\n  post_install do |installer|\n    react_native_post_install(installer)\n  end\nend\n";
  const pods = plugin.inPods(podfile);
  expect(pods.indexOf(plugin.FILE)).toBeGreaterThan(0);
  expect(pods.indexOf(plugin.FILE)).toBeLessThan(pods.indexOf('react_native_post_install'));
  expect(plugin.inPods(pods)).toBe(pods);
  expect(() => plugin.inPods('target')).toThrow();
  const gradle = plugin.inGradle('apply plugin: "expo-root-project"\n');
  expect(gradle).toContain(plugin.LETS_GO);
  expect(plugin.inGradle(gradle)).toBe(gradle);
});

it('is part of the build, and an iPhone’s build makes the library itself', () => {
  const app = find('../../app.json') as { expo: { plugins: (string | [string, unknown])[] } };
  expect(app.expo.plugins).toContain('./plugins/withSheetsHandedBack.cjs');
  const own = find('../../package.json') as { expo?: { autolinking?: { ios?: { buildFromSource?: string[] } } } };
  expect(own.expo?.autolinking?.ios?.buildFromSource).toContain('react-native-skia');
});
