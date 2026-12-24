import { describe, expect, it } from 'vitest';
import { pointOrigin, shareOrigin } from './turnPoint';

/** Node's file system, which this workspace's types do not include: the test reads the app's sources. */
interface Files {
  readFileSync(path: string, encoding: 'utf8'): string;
  readdirSync(path: string, options: { recursive: true; encoding: 'utf8' }): string[];
}
const FILES = 'node:fs';
const { readFileSync, readdirSync } = (await import(/* @vite-ignore */ FILES)) as Files;

const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'));

describe('the point a view turns about', () => {
  it('goes to the phone as values that keep their decimals', () => {
    expect(shareOrigin(0.52878, 0.327777777)).toEqual(['52.878%', '32.778%', 0]);
    expect(pointOrigin(12.75, 40.5)).toEqual([12.75, 40.5, 0]);
  });

  it('is never worked out into text anywhere in the app', () => {
    const written = /`[^`\n]*(?:\}|\d)(?:%|px) \$\{[^`\n]*\}(?:%|px)[^`\n]*`|transformOrigin: '[^']*\d\.\d/;
    expect(files.length).toBeGreaterThan(500);
    expect(files.filter((f) => written.test(readFileSync(`src/${f}`, 'utf8')))).toEqual([]);
  });
});
