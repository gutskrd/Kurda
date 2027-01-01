/**
 * Writes the front page into the built shell (dist/index.html), so `/` answers with its real headings, words and links
 * even to a reader that never runs the app, and gives it the front page's own title. The shell is also what every other
 * address is answered with, so the edge Worker (src/worker.ts) empties the page again for those; the app draws each page
 * over whatever it finds. The page is rendered through Vite, in a browser-like document, as a first visit in English
 * signed out; the build fails if what comes out is not a page (one h1, a title, a description and a canonical). In every
 * other language it is a file beside the shell (dist/front/de.txt), which public/language.js puts in the English one's place.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { APP_LOCALES, type AppLocale } from '../../shared/src/locales';
import { __test as worker } from '../src/worker';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const shellPath = join(web, 'dist', 'index.html');

/** A browser's globals for the render: a document at the front page, nothing stored, motion and wide screens unknown. */
function browserLike(): void {
  const dom = new JSDOM('<!doctype html><html lang="en"><body><div id="root"></div></body></html>', { url: 'https://hevalo.app/', pretendToBeVisual: true });
  const win = dom.window as unknown as Window & typeof globalThis;
  const g = globalThis as Record<string, unknown>;
  for (const key of ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'location', 'history', 'HTMLElement', 'Element', 'Node', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'DOMParser']) {
    try {
      g[key] = (win as unknown as Record<string, unknown>)[key];
    } catch {
      // a global Node already has, such as navigator, stays as it is
    }
  }
}

/** The front page's head, from the Worker's table, so the two can never say different things. */
function frontHead(shell: string): string {
  const page = worker.STATIC_PAGES.find((p) => p.path === '/');
  if (!page) throw new Error('prerender: the Worker lists no front page');
  const esc = worker.attr;
  return shell
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${esc(page.title)}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*(")/, `$1${esc(page.title)}$2`);
}

/**
 * The page without the weight of its characters' drawings: each large picture keeps its frame, so nothing moves, and is
 * drawn in when the app starts. They are hidden from readers and say nothing to a search engine. Nor does it carry the
 * notes the renderer leaves for itself where a scene's own code had not come yet.
 */
function lean(html: string): string {
  return html.replace(/<template\b[^>]*><\/template>/g, '').replace(/(<svg\b[^>]*>)([\s\S]*?)(<\/svg>)/g, (whole, open: string, inner: string, close: string) => (inner.length > 12_000 ? open + close : whole));
}

/** The words of a page's one h1; refuses a page with none or several. */
function heading(html: string): string {
  const h1s = [...html.matchAll(/<h1[\s>][\s\S]*?<\/h1>/g)];
  if (h1s.length !== 1) throw new Error(`prerender: the front page has ${h1s.length} h1 headings, not one`);
  return h1s[0]![0].replace(/<[^>]*>/g, '');
}

/** Refuses a page that is not one: a single h1, and the head a search engine reads. */
function check(html: string): void {
  heading(html);
  if (html.includes('data-msg=')) throw new Error('prerender: the front page carries the renderer’s own notes');
  for (const [what, pattern] of [
    ['title', /<title>[^<]{10,}<\/title>/],
    ['description', /<meta\s+name="description"\s+content="[^"]{50,}"/],
    ['canonical', /<link rel="canonical" href="https:\/\/hevalo\.app\/"/],
  ] as const) {
    if (!pattern.test(html)) throw new Error(`prerender: the front page has no ${what}`);
  }
}

async function main(): Promise<void> {
  browserLike();
  const vite = await createServer({ root: web, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const mod = (await vite.ssrLoadModule('/src/prerender/front.tsx')) as { renderFronts: (locales: readonly AppLocale[]) => Promise<string[]> };
    const others = APP_LOCALES.map(({ code }) => code).filter((code) => code !== 'en');
    const [body = '', ...beside] = (await mod.renderFronts(['en', ...others])).map(lean);
    const shell = readFileSync(shellPath, 'utf8');
    if (!shell.includes('<div id="root"></div>')) throw new Error('prerender: the shell has no empty root to fill');
    const page = frontHead(shell).replace('<div id="root"></div>', `<div id="root" data-prerendered="/"><!--front-->${body}<!--/front--></div>`);
    check(page);
    writeFileSync(shellPath, page);
    const folder = join(web, 'dist', 'front');
    mkdirSync(folder, { recursive: true });
    beside.forEach((words, i) => {
      if (heading(words) === heading(body)) throw new Error(`prerender: the front page in ${others[i]!} came out in English`);
      writeFileSync(join(folder, `${others[i]!}.txt`), `<!--front-->${words}<!--/front-->`);
    });
    console.log(`prerender: the front page, ${(body.length / 1024).toFixed(0)} kB of HTML, written into dist/index.html, and into dist/front in ${others.length} more languages`);
  } finally {
    await vite.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
