import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Files that check what the team writes. The server and the admin panel use them; the apps never do. */
const CHECKERS = ['games/content-check.ts', 'lore-translations.ts'];

const here = import.meta.dirname;
const sources = (readdirSync(here, { recursive: true }) as string[])
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
  .map((file) => ({ file: file.replaceAll('\\', '/'), text: readFileSync(join(here, file), 'utf8') }));

describe('the validator library', () => {
  // A phone would wake it in the middle of a lesson, and everybody would download it.
  it('is used only by the files that check what the team writes', () => {
    expect(sources.filter(({ text }) => /from 'zod'/.test(text)).map(({ file }) => file).sort()).toEqual(CHECKERS);
  });

  it('is reached by nothing else, other than for a type', () => {
    const reaches = ({ text }: { text: string }) => /^import (?!type )[^;]*from '[^']*\/(content-check|lore-translations)\.js'/m.test(text);
    expect(sources.filter(reaches).map(({ file }) => file)).toEqual([]);
  });
});
