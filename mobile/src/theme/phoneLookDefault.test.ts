import { expect, it } from 'vitest';
import { DEFAULT_PREFERENCE } from './appearance';

/** Node's file system, which this workspace's types do not describe: the default is read from its Kotlin source. */
interface Files {
  readFileSync(path: string, encoding: 'utf8'): string;
}
const FILES = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ FILES)) as Files;

it('starts Android in the look the app has before anyone chooses', () => {
  const source = readFileSync(new URL('../../modules/hevalo-look/android/src/main/java/app/hevalo/look/HevaloLookPackage.kt', import.meta.url).pathname, 'utf8');
  expect(DEFAULT_PREFERENCE).toBe('dark');
  expect(source).toMatch(/else -> AppCompatDelegate\.MODE_NIGHT_YES\n/);
});
