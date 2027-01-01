import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_LOCALES, LOCALES_IN_REVIEW } from '@kurda/shared';

const script = readFileSync(resolve(__dirname, '../public/language.js'), 'utf8');
const ENGLISH = '<div id="root" data-prerendered="/"><!--front--><h1>Learn Kurdish</h1><!--/front--></div>';

const root = document.documentElement;
/** Opens an address on a device whose browser speaks `language`, with the front page's files answered by `files`. */
async function open(path: string, language: string, files: (url: string) => Promise<Response> = async (url) => new Response(`<!--front--><h1>${url}</h1><!--/front-->`)): Promise<void> {
  window.history.replaceState({}, '', path);
  vi.stubGlobal('navigator', { language });
  vi.stubGlobal('fetch', vi.fn(files));
  document.body.innerHTML = ENGLISH;
  new Function(script)();
  await vi.advanceTimersByTimeAsync(0);
}
const words = (): string => document.getElementById('root')!.textContent;
const waits = (): boolean => root.classList.contains('fp-waits');

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  root.removeAttribute('dir');
  root.lang = 'en';
  root.className = '';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the language before the first paint', () => {
  it('knows the languages the app speaks, which run from the right, and which are not offered yet', () => {
    const list = (name: string): string[] => JSON.parse(new RegExp(`var ${name} = (\\[[^\\]]*\\])`).exec(script)![1]!.replace(/'/g, '"')) as string[];
    expect(list('KNOWN').sort()).toEqual(APP_LOCALES.map(({ code }) => code as string).sort());
    expect(list('RIGHT_TO_LEFT').sort()).toEqual(APP_LOCALES.filter(({ dir }) => dir === 'rtl').map(({ code }) => code as string).sort());
    expect(list('IN_REVIEW')).toEqual(LOCALES_IN_REVIEW);
  });

  it('is the one asked for, else the one chosen here, else the sender’s, else the browser’s, else English', async () => {
    await open('/privacy', 'de-AT');
    expect([root.lang, root.dir]).toEqual(['de', 'ltr']);
    await open('/win/streak?l=ku', 'de');
    expect(root.lang).toBe('ku');
    localStorage.setItem('hevalo_locale', 'ckb');
    await open('/win/streak?l=ku', 'de');
    expect([root.lang, root.dir]).toEqual(['ckb', 'rtl']);
    await open('/?lang=fa', 'de');
    expect(root.lang).toBe('fa');
    localStorage.clear();
    await open('/', 'ja');
    expect([root.lang, root.dir]).toEqual(['en', 'ltr']);
  });
});

describe('the front page in the reader’s language', () => {
  it('takes the place of the English one, which is never shown', async () => {
    let arrive: (res: Response) => void = () => undefined;
    await open('/', 'sv-SE', () => new Promise((done) => (arrive = done)));
    expect(waits()).toBe(true);
    arrive(new Response('<!--front--><h1>Lär dig kurdiska</h1><!--/front-->'));
    await vi.advanceTimersByTimeAsync(0);
    expect([words(), waits()]).toEqual(['Lär dig kurdiska', false]);
    expect(fetch).toHaveBeenCalledWith('/front/sv.txt');
  });

  it('stays in English where the file is missing, out of reach or too slow', async () => {
    await open('/', 'de', async () => new Response('<!doctype html><title>Hevalo</title>'));
    expect([words(), waits()]).toEqual(['Learn Kurdish', false]);
    await open('/', 'de', () => Promise.reject(new TypeError('Failed to fetch')));
    expect([words(), waits()]).toEqual(['Learn Kurdish', false]);
    await open('/', 'de', () => new Promise(() => undefined));
    expect(waits()).toBe(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect([words(), waits()]).toEqual(['Learn Kurdish', false]);
  });

  it('is never laid over the app once it has started', async () => {
    let arrive: (res: Response) => void = () => undefined;
    await open('/', 'de', () => new Promise((done) => (arrive = done)));
    const page = document.getElementById('root')!;
    page.removeAttribute('data-prerendered');
    page.textContent = 'Hevalo';
    arrive(new Response('<!--front--><h1>Lerne Kurdisch</h1><!--/front-->'));
    await vi.advanceTimersByTimeAsync(0);
    expect([words(), waits()]).toEqual(['Hevalo', false]);
  });

  it('is not fetched in English, on another page, or for somebody signed in', async () => {
    await open('/', 'en-GB');
    expect(fetch).not.toHaveBeenCalled();
    await open('/about', 'de');
    expect(fetch).not.toHaveBeenCalled();
    localStorage.setItem('hevalo_tokens', '{}');
    await open('/', 'de');
    expect(fetch).not.toHaveBeenCalled();
    expect(waits()).toBe(false);
  });
});
