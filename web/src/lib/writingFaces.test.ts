import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writingFaceFiles } from '@kurda/shared';

/* The writing faces on the website: which face a text is set in, registered once each, and every file shipped. */

// beside this file, wherever the suite is run from
const here = import.meta.url;

/** Each face the document was given: its family, its source and its descriptors. */
let added: Array<{ family: string; source: string; descriptors: FontFaceDescriptors & { sizeAdjust?: string } }> = [];

class TestFontFace {
  constructor(family: string, source: string, descriptors: FontFaceDescriptors) {
    added.push({ family, source, descriptors });
  }
}

/** The helper as a page first loads it, with nothing registered yet. */
async function fresh(): Promise<typeof import('./writingFaces')> {
  vi.resetModules();
  return import('./writingFaces');
}

beforeEach(() => {
  added = [];
  vi.stubGlobal('FontFace', TestFontFace);
  Object.defineProperty(document, 'fonts', { value: { add: vi.fn() }, configurable: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'fonts');
});

describe('the writing faces', () => {
  it('sets a text in the face for its own script, with the app’s face behind it', async () => {
    const { writingFaceStyle } = await fresh();
    expect(writingFaceStyle('hand', 'Silav hevalno')).toEqual({ '--writing-face': "'Caveat-Regular', var(--font-sans)" });
    expect(writingFaceStyle('hand', 'سڵاو هاوڕێیان')).toEqual({ '--writing-face': "'ArefRuqaa-Regular', var(--font-sans)" });
    expect(writingFaceStyle('book', 'Navê min Rojda ye')).toEqual({ '--writing-face': "'Lora-Regular', var(--font-sans)" });
  });

  it('leaves the app’s own face alone, and registers nothing for it', async () => {
    const { writingFaceStyle } = await fresh();
    expect(writingFaceStyle('clean', 'Silav')).toBeUndefined();
    expect(writingFaceStyle(undefined, 'Silav')).toBeUndefined();
    expect(writingFaceStyle(null, 'Silav')).toBeUndefined();
    expect(added).toEqual([]);
  });

  it('registers each file once, from the site’s own fonts, at the app’s apparent size', async () => {
    const { writingFaceStyle } = await fresh();
    writingFaceStyle('hand', 'Silav');
    writingFaceStyle('hand', 'Rojbaş');
    writingFaceStyle('typewriter', 'Silav');
    expect(added.map((f) => f.family)).toEqual(['Caveat-Regular', 'SpecialElite-Regular']);
    expect(added[0]!.source).toBe("url(/fonts/Caveat-Regular.woff2) format('woff2')");
    expect(added[0]!.descriptors).toEqual({ display: 'swap', sizeAdjust: '130%' });
    expect(added[1]!.descriptors.sizeAdjust).toBe('100%');
    expect(document.fonts.add).toHaveBeenCalledTimes(2);
  });

  it('still names the face where the browser cannot load one', async () => {
    vi.stubGlobal('FontFace', undefined);
    const { writingFaceStyle } = await fresh();
    expect(writingFaceStyle('typewriter', 'Silav')).toEqual({ '--writing-face': "'SpecialElite-Regular', var(--font-sans)" });
    expect(added).toEqual([]);
  });

  it('ships every face the apps name, each with its licence', async () => {
    const fileSystem = 'node:fs';
    const { existsSync, readFileSync } = (await import(/* @vite-ignore */ fileSystem)) as {
      existsSync(file: URL): boolean;
      readFileSync(file: URL): Uint8Array;
    };
    for (const face of writingFaceFiles()) {
      const file = readFileSync(new URL(`../../public/fonts/${face.file}.woff2`, here));
      // a woff2 file begins with its signature
      expect(String.fromCharCode(...file.slice(0, 4)), face.file).toBe('wOF2');
      expect(existsSync(new URL(`../../public/fonts/LICENSES/${face.file}.txt`, here)), face.file).toBe(true);
    }
  });
});
