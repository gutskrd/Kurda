/**
 * Opens the sticker painters in a page of Chromium, where they have the canvas they work on, the letters they write with,
 * and the three characters. The page can import any module of this folder ('/scraps.js'). Playwright's Chromium must be on the
 * machine.
 */
import http from 'node:http';
import { register } from 'tsx/esm/api';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MOODS, moodSvg } from '../brand/moods.mjs';

const ART = dirname(fileURLToPath(import.meta.url));
const ROOTS = { fonts: join(ART, '..', '..', 'mobile', 'assets', 'fonts'), brand: join(ART, '..', 'brand'), faces: join(ART, 'fonts'), shop: join(ART, '..', '..', 'web', 'public', 'cosmetics', 'backgrounds') };
register();
const drawings = (file) => import(pathToFileURL(join(ART, '..', '..', 'shared', 'src', file)).href);
const [{ characterSvg }, { deerMarkPath }, { ZER_DEER }] = await Promise.all(['characters/index.ts', 'art/deer-mark.ts', 'art/currency.ts'].map(drawings));
/** Hamo and Xezo, from their own drawings. */
const CAST = {
  '/cast/hamo.svg': characterSvg('hamo', { mouth: 'grin', crop: 'half', width: 1400, idPrefix: 'hamo' }),
  '/cast/xezo.svg': characterSvg('xezo', { mouth: 'grin', crop: 'half', width: 1400, idPrefix: 'xezo' }),
};
/** Hevalo on each of the logo's days, his neck and antlers running on past the logo's square, and the colour behind him. */
for (const mood of Object.keys(MOODS)) CAST[`/cast/${mood}.svg`] = await moodSvg(mood, 256);
const DAYS = `export const DAYS = ${JSON.stringify(Object.fromEntries(Object.entries(MOODS).map(([mood, { ground }]) => [mood, ground])))};\n`;
/** Hevalo's mark and the coin's deer, as paths a painter can import. */
const MARKS = `export const MARK = ${JSON.stringify(deerMarkPath())};\nexport const COIN = ${JSON.stringify(ZER_DEER)};\n`;
const TYPES = { '.js': 'text/javascript', '.ttf': 'font/ttf', '.webp': 'image/webp', '.png': 'image/png' };

/** The page, and `close` for when the work is done. */
export async function openPainter() {
  const server = http.createServer((req, res) => {
    const asked = decodeURIComponent(req.url.split('?')[0]);
    if (asked === '/') {
      res.setHeader('content-type', 'text/html');
      return res.end('<!doctype html><body></body>');
    }
    if (CAST[asked]) {
      res.setHeader('content-type', 'image/svg+xml');
      return res.end(CAST[asked]);
    }
    if (asked === '/marks.js' || asked === '/days.js') {
      res.setHeader('content-type', 'text/javascript');
      return res.end(asked === '/marks.js' ? MARKS : DAYS);
    }
    const named = /^\/(fonts|brand|faces|shop)(\/.*)$/.exec(asked);
    const root = named ? ROOTS[named[1]] : ART;
    const path = join(root, named ? named[2] : asked);
    if (!path.startsWith(root) || !existsSync(path)) {
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader('content-type', TYPES[extname(path)] ?? 'application/octet-stream');
    res.end(readFileSync(path));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async () => {
    const add = async (name, url, about) => document.fonts.add(await new FontFace(name, `url(${url})`, about).load());
    await Promise.all([
      add('Lora', '/faces/Lora-Variable.ttf', { weight: '400 700' }),
      add('Amiri', '/faces/Amiri-Bold.ttf'),
      add('InstrumentSerif', '/fonts/InstrumentSerif-Italic.ttf'),
      ...['Vazirmatn', 'ArefRuqaa'].map((name) => add(name, `/fonts/${name}-Regular.ttf`)),
      ...['SpecialElite', 'PinyonScript', 'Anton', 'ArchivoBlack', 'Caprasimo', 'CaveatBrush', 'PatrickHand'].map((name) => add(name, `/faces/${name}-Regular.ttf`)),
    ]);
    await (await import('/hevalo.js')).loadCast();
  });
  return {
    page,
    close: async () => {
      await browser.close();
      server.close();
    },
  };
}
