import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { APP_LOCALES, type AppLocale } from '@kurda/shared';
import { AppTree } from '../App';
import { catalogueEntries, isFrontKey, sliceModule } from './slice';
import { forgetCatalogues, loadCatalogue, preloadCatalogue, readyCatalogue, wholeCatalogue } from './catalogues';
import { en } from './en';

const SOURCES = import.meta.glob<string>('./{en,ku,ckb,nl,de,es,fr,sv,tr,ar,fa}.ts', { query: '?raw', import: 'default', eager: true });
const MODULES = import.meta.glob<Record<string, unknown>>('./{en,ku,ckb,nl,de,es,fr,sv,tr,ar,fa}.ts', { eager: true });
const SLICES: Record<AppLocale, () => Promise<{ default: Partial<Record<string, string>> }>> = {
  en: () => import('virtual:front-catalogue/en'),
  ku: () => import('virtual:front-catalogue/ku'),
  ckb: () => import('virtual:front-catalogue/ckb'),
  nl: () => import('virtual:front-catalogue/nl'),
  de: () => import('virtual:front-catalogue/de'),
  es: () => import('virtual:front-catalogue/es'),
  fr: () => import('virtual:front-catalogue/fr'),
  sv: () => import('virtual:front-catalogue/sv'),
  tr: () => import('virtual:front-catalogue/tr'),
  ar: () => import('virtual:front-catalogue/ar'),
  fa: () => import('virtual:front-catalogue/fa'),
};

const FRONT_SOURCES = import.meta.glob<string>(['../pages/Landing.tsx', '../landing/*.{ts,tsx}', '!../landing/*.test.{ts,tsx}'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

const source = (locale: AppLocale): string => SOURCES[`./${locale}.ts`]!;
const catalogue = (locale: AppLocale): Record<string, string> => Object.values(MODULES[`./${locale}.ts`]!)[0] as Record<string, string>;

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  forgetCatalogues();
  await loadCatalogue('en');
});

describe('reading a catalogue’s source', () => {
  it.each(APP_LOCALES.map((l) => l.code))('finds every key of %s in order', (locale) => {
    expect(catalogueEntries(source(locale)).map((entry) => entry.key)).toEqual(Object.keys(catalogue(locale)));
  });

  it('keeps values joined across lines, escapes and comments as written', () => {
    const text = [
      'export const en = {',
      '  // A comment between entries.',
      "  'a.one': 'It\\'s here',",
      '  /* Another. */ "a.two":',
      "    'first ' +",
      '    `second`,',
      "  'b.three': 'last'",
      '} as const;',
    ].join('\n');
    expect(catalogueEntries(text)).toEqual([
      { key: 'a.one', value: "'It\\'s here'" },
      { key: 'a.two', value: "'first ' + `second`" },
      { key: 'b.three', value: "'last'" },
    ]);
    expect(sliceModule(text, (key) => key.startsWith('a.'))).toBe("export default {\n  'a.one': 'It\\'s here',\n  'a.two': 'first ' + `second`,\n};\n");
  });

  it('refuses a shape it does not know rather than building half a slice', () => {
    expect(() => catalogueEntries("export const en = {\n  'a.b': someName,\n};")).toThrow(/line 2/);
    expect(() => catalogueEntries("export const en = {\n  'a.b': `x ${y}`,\n};")).toThrow(/expression/);
    expect(() => catalogueEntries('const en = {};')).toThrow();
  });
});

describe('the front page’s slice of each language', () => {
  it.each(APP_LOCALES.map((l) => l.code))('holds exactly the front page’s words of %s', async (locale) => {
    const slice = (await SLICES[locale]()).default;
    const whole = catalogue(locale);
    expect(slice).toEqual(Object.fromEntries(Object.entries(whole).filter(([key]) => isFrontKey(key))));
  });

  // A word a front-page scene shows only later, such as the next game in the flip, is caught here rather than on screen.
  it('holds every key the front page’s code names', () => {
    const keys = new Set(Object.keys(en));
    const named = Object.values(FRONT_SOURCES).flatMap((code) => [...code.matchAll(/['`]([a-z][A-Za-z0-9]*\.[A-Za-z0-9_.]+)['`]/g)].map((m) => m[1]!));
    expect(named.filter((key) => keys.has(key) && !isFrontKey(key))).toEqual([]);
  });

  it('is a small part of the whole', async () => {
    const slice = (await SLICES.en()).default;
    expect(JSON.stringify(slice).length).toBeLessThan(JSON.stringify(en).length / 5);
  });
});

/** Every word on the page that is a message's key rather than its text: a word the slice does not hold. */
function keysShown(): string[] {
  const keys = new Set(Object.keys(en));
  const found = new Set<string>();
  const look = (text: string | null): void => {
    for (const word of text?.match(/[A-Za-z0-9_.-]+/g) ?? []) if (keys.has(word)) found.add(word);
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) look(walker.currentNode.textContent);
  for (const el of document.body.querySelectorAll('*')) {
    for (const name of ['aria-label', 'title', 'alt', 'placeholder', 'aria-description']) look(el.getAttribute(name));
  }
  look(document.title);
  look(document.querySelector('meta[name="description"]')?.getAttribute('content') ?? null);
  return [...found].sort();
}

/** A first visit: only the slice is here, and the rest waits until the test lets the browser go idle. */
async function firstVisit(at: string): Promise<{ idle: () => void }> {
  const waiting: Array<() => void> = [];
  vi.stubGlobal('requestIdleCallback', (run: () => void) => waiting.push(run));
  vi.stubGlobal('cancelIdleCallback', () => undefined);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })));
  forgetCatalogues();
  await preloadCatalogue({ front: true });
  const Router = ({ children }: { children: React.ReactNode }): React.JSX.Element => <MemoryRouter initialEntries={[at]}>{children}</MemoryRouter>;
  render(<AppTree Router={Router} />);
  return { idle: () => waiting.splice(0).forEach((run) => run()) };
}

describe('a first visit to the front page', () => {
  it('fetches only the slice before the page draws', async () => {
    await firstVisit('/');
    expect(readyCatalogue('en')).toBeDefined();
    expect(wholeCatalogue('en')).toBeUndefined();
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Learn Kurdish with a friend.');
  });

  it('draws every word of the page from the slice alone', async () => {
    await firstVisit('/');
    await screen.findByRole('heading', { level: 1 });
    await act(() => new Promise((done) => setTimeout(done, 300)));
    expect(wholeCatalogue('en')).toBeUndefined();
    expect(keysShown()).toEqual([]);
  });

  it('fetches the rest once the browser is idle', async () => {
    const { idle } = await firstVisit('/');
    await screen.findByRole('heading', { level: 1 });
    act(idle);
    await waitFor(() => expect(wholeCatalogue('en')).toBeDefined());
  });

  it('leaves the rest for later when the visitor is saving data', async () => {
    Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
    try {
      const { idle } = await firstVisit('/');
      await screen.findByRole('heading', { level: 1 });
      act(idle);
      await act(() => new Promise((done) => setTimeout(done, 100)));
      expect(wholeCatalogue('en')).toBeUndefined();
    } finally {
      Reflect.deleteProperty(navigator, 'connection');
    }
  });

  it('holds the next page until the rest is here, so it never shows a key', async () => {
    await firstVisit('/');
    const hero = (await screen.findByRole('heading', { level: 1 })).closest('section')!;
    await userEvent.click(hero.querySelector('a[href="/login"]')!);
    expect(await screen.findByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
    expect(wholeCatalogue('en')).toBeDefined();
    expect(keysShown()).toEqual([]);
  });
});
