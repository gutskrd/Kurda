import { describe, expect, it, vi } from 'vitest';
import { CATALOGUES as EVERY } from './testing/catalogueFiles';
import { LOCALES, type Catalog, type Locale } from './translations';

/** Node's file system, which this workspace's types do not include: the test reads the table's source. */
interface Files {
  readFileSync(path: string, encoding: 'utf8'): string;
}
const FILES = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ FILES)) as Files;

/** The translations module afresh, over a table that records which languages are read. */
async function counted(): Promise<{ reads: Locale[]; i18n: typeof import('./translations') }> {
  vi.resetModules();
  const reads: Locale[] = [];
  const table = Object.fromEntries(
    Object.entries(EVERY).map(([locale, load]) => [locale, () => (reads.push(locale as Locale), load())]),
  ) as Record<Locale, () => Catalog>;
  vi.doMock('./catalogueFiles', () => ({ CATALOGUES: table }));
  return { reads, i18n: await import('./translations') };
}

describe('the catalogues', () => {
  it('reads a language only when it is asked for, and only once', async () => {
    const { reads, i18n } = await counted();
    expect(reads).toEqual([]);

    expect(i18n.catalogue('de')['stories.title']).toBe('Geschichten');
    expect(i18n.TRANSLATIONS.de['stories.title']).toBe('Geschichten');
    expect(reads).toEqual(['de']);

    expect(i18n.TRANSLATIONS.en['stories.title']).toBe('Stories');
    expect(reads).toEqual(['de', 'en']);
  });

  it('lists every language when compared, each read as it is reached', async () => {
    const { reads, i18n } = await counted();
    expect(Object.keys(i18n.TRANSLATIONS)).toEqual([...LOCALES]);
    expect(reads).toEqual([]);
    expect(Object.values(i18n.TRANSLATIONS)).toHaveLength(LOCALES.length);
    expect([...reads].sort()).toEqual([...LOCALES].sort());
  });

  /** The phone's table cannot run here, so its source is held to one shape: each language its own file and export. */
  it('requires each language’s own file on the phone, and nothing else', () => {
    const source = readFileSync(new URL('./catalogueFiles.ts', import.meta.url).pathname, 'utf8');
    for (const l of LOCALES) expect(source, l).toContain(`  ${l}: () => (require('./catalogues/${l}') as typeof import('./catalogues/${l}')).${l},`);
    expect(source.match(/require\(/g)).toHaveLength(LOCALES.length);
  });
});
