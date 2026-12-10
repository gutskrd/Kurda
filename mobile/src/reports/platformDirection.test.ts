import { describe, expect, it } from 'vitest';

/** Node's file system, which this workspace's types do not describe: the test reads the app's config. */
interface Files {
  readFileSync(path: string, encoding: 'utf8'): string;
}
const FILES = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ FILES)) as Files;

describe('the platform’s own right to left', () => {
  it('stays off, so a phone set to Arabic or Persian does not mirror a Kurmancî or English screen', () => {
    const app = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url).pathname, 'utf8')) as { expo: { plugins: unknown[] } };
    const plugin = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-localization') as [string, { supportsRTL?: boolean }] | undefined;
    expect(plugin?.[1].supportsRTL).toBe(false);
  });
});
