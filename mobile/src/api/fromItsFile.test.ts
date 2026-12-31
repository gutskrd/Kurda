import { transformSync } from '@babel/core';
import { describe, expect, it } from 'vitest';
import * as shared from '@kurda/shared';
import { placesOf, INDEX } from '../../shared-names.cjs';

/** Node's own part, which this workspace's types do not describe. */
const URL = 'node:url';
const { fileURLToPath } = (await import(/* @vite-ignore */ URL)) as { fileURLToPath(url: string): string };
const HOME = fileURLToPath(import.meta.url).replace(/src\/api\/[^/]+$/, '');

/** Lines of a file in src/games as the build makes them, by the app's own settings (babel.config.cjs). */
const built = (lines: string, isDev = false): string =>
  transformSync(lines, {
    cwd: HOME,
    filename: `${HOME}src/games/sample.ts`,
    compact: false,
    caller: { name: 'metro', bundler: 'metro', platform: 'ios', isDev, supportsStaticESM: true, projectRoot: HOME } as never,
  })?.code ?? '';

describe('what the app takes from the shared workspace', () => {
  it('is the very thing its index gives, for each of its names', async () => {
    const places = placesOf(INDEX);
    expect([...places.keys()].sort()).toEqual(Object.keys(shared).sort());
    const files = new Map<string, Record<string, unknown>>();
    for (const { file } of places.values()) if (!files.has(file)) files.set(file, (await import(/* @vite-ignore */ file)) as Record<string, unknown>);
    const other = [...places].filter(([name, { file, name: there }]) => files.get(file)![there] !== shared[name as keyof typeof shared]).map(([name]) => name);
    expect(other).toEqual([]);
  }, 60_000);

  it('comes from the file that holds it, so that opening the app does not wake all the others', () => {
    const lines = "import { stampSvg, NEWROZ as day, type GameEmblem } from '@kurda/shared';\nexport { gameEmblemHue, type StampLook } from '@kurda/shared';\nexport const drawn = (game: GameEmblem) => [stampSvg, day, game];";
    const made = built(lines);
    expect(made).not.toContain('@kurda/shared');
    expect([...made.matchAll(/^(import|export) (\{.*?\}) from "(.*?)";$/gm)].map((line) => line.slice(1))).toEqual([
      ['import', '{ stampSvg }', '../../../shared/src/art/stamp'],
      ['import', '{ NEWROZ as day }', '../../../shared/src/word-sets/words'],
      ['export', '{ gameEmblemHue }', '../../../shared/src/art/games'],
    ]);
    // While the app is worked on, a new name is there at once.
    expect(built(lines, true)).toContain('@kurda/shared');
  });
});
