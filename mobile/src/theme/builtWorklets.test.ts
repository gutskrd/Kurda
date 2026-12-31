import { transformFileSync } from '@babel/core';
import { describe, expect, it } from 'vitest';

/** Node's own parts, which this workspace's types do not describe: the files are read as the build reads them. */
const [FS, URL] = ['node:fs', 'node:url'];
const { globSync, readFileSync } = (await import(/* @vite-ignore */ FS)) as { globSync(pattern: string, how: { cwd: string }): string[]; readFileSync(file: string, as: 'utf8'): string };
const { fileURLToPath } = (await import(/* @vite-ignore */ URL)) as { fileURLToPath(url: string): string };
const HOME = fileURLToPath(import.meta.url).replace(/src\/theme\/[^/]+$/, '');

/** A file as the phone's build makes it, by the app's own settings (babel.config.cjs). */
const built = (file: string): string =>
  transformFileSync(file, {
    cwd: HOME,
    compact: false,
    caller: { name: 'metro', bundler: 'metro', platform: 'ios', engine: 'hermes', isDev: false, supportsStaticESM: true, supportsReactCompiler: true, projectRoot: HOME } as never,
  })?.code ?? '';

/** The files where a worklet may hand a small function of its own to a list. */
const files = globSync('src/**/*.{ts,tsx}', { cwd: HOME }).filter((file) => {
  if (/\.test\.|\.web\.|\/i18n\//.test(file)) return false;
  const words = readFileSync(HOME + file, 'utf8');
  return /'worklet'|useDerivedValue|useAnimatedStyle|useAnimatedReaction|useFrameCallback/.test(words) && /\.(find|findIndex|some|every|map|filter|reduce|forEach|sort)\(/.test(words);
});

describe('a worklet as it is built', () => {
  it('keeps every function it hands on, or the app closes when the drawing thread calls it', () => {
    const lost: string[] = [];
    for (const file of files) {
      const code = built(HOME + file);
      const held = [...code.matchAll(/code: "(?:async )?function (\w+)\(.*?\)\{const\{([^}]*)\}=this\.__closure;/g)];
      for (const [, name, closure] of held) if (/(^|,)_temp\d*(,|$)/.test(closure!)) lost.push(`${file} ${name}`);
      if (file.endsWith('TurningSheet.tsx')) expect([code.includes('react/compiler-runtime'), held.length > 0]).toEqual([true, true]);
    }
    expect(files).toContain('src/theme/TurningSheet.tsx');
    expect(lost).toEqual([]);
  }, 60_000);
});
