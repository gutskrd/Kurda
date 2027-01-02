import { describe, expect, it, vi } from 'vitest';
vi.mock('expo-font', () => ({ loadAsync: vi.fn(() => Promise.resolve()) }));
import { loadAsync } from 'expo-font';
import { writingFaceFiles } from '@kurda/shared';
import { NAME_FACE } from '../theme/nameFace';
import { SERIF } from '../welcome/serif';
import { FACE_FILES, facesLoaded, loadWritingFaces } from './faceFiles.web';

/** Node's file system, which this workspace's types do not describe: the test reads the app's config and font files. */
interface Files {
  readFileSync(path: string, encoding: 'utf8'): string;
  existsSync(path: string): boolean;
}
const FILES = 'node:fs';
const { readFileSync, existsSync } = (await import(/* @vite-ignore */ FILES)) as Files;

const at = (path: string): string => new URL(`../../${path}`, import.meta.url).pathname;

describe('the writing faces the app carries', () => {
  it('builds every face into the app, each beside its licence', () => {
    const app = JSON.parse(readFileSync(at('app.json'), 'utf8')) as { expo: { plugins: unknown[] } };
    const plugin = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-font') as [string, { fonts: string[] }] | undefined;
    // The writing's faces, the welcome's serif for the word a heading leans on, and the letters of Hevalo's own name.
    const faces = [...writingFaceFiles().map((f) => f.file), SERIF, NAME_FACE];
    const files = faces.map((face) => `./assets/fonts/${face}.ttf`);
    expect([...(plugin?.[1].fonts ?? [])].sort()).toEqual([...files].sort());
    for (const face of faces) {
      expect(existsSync(at(`assets/fonts/${face}.ttf`)), face).toBe(true);
      expect(readFileSync(at(`assets/fonts/${face}.LICENSE.txt`), 'utf8'), face).toMatch(/SIL Open Font License|Apache License/i);
    }
    const pkg = JSON.parse(readFileSync(at('package.json'), 'utf8')) as { dependencies: Record<string, string> };
    expect(pkg.dependencies['expo-font']).toBe('~58.0.12');
  });

  it('loads each face once in the web preview, under the family the writing asks for', async () => {
    expect(facesLoaded()).toBe(false);
    await Promise.all([loadWritingFaces(), loadWritingFaces()]);
    expect(loadAsync).toHaveBeenCalledTimes(1);
    expect(Object.keys(vi.mocked(loadAsync).mock.calls[0]![0] as object).sort()).toEqual(writingFaceFiles().map((f) => f.family).sort());
    expect(Object.keys(FACE_FILES)).toHaveLength(writingFaceFiles().length);
    expect(facesLoaded()).toBe(true);
  });
});
