/**
 * Opens the garden's painters in a page of Chromium, where they have the canvas they paint on. The page can import any
 * module of this folder ('./postcards.js'). Playwright's Chromium must be on the machine.
 */
import http from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ART = dirname(fileURLToPath(import.meta.url));

/** The page, and `close` for when the painting is done. */
export async function openPainter() {
  const server = http.createServer((req, res) => {
    if (req.url === '/') {
      res.setHeader('content-type', 'text/html');
      return res.end('<!doctype html><body></body>');
    }
    const path = join(ART, decodeURIComponent(req.url.split('?')[0]));
    if (!path.startsWith(ART) || !existsSync(path)) {
      res.statusCode = 404;
      return res.end();
    }
    res.setHeader('content-type', extname(path) === '.js' ? 'text/javascript' : 'application/octet-stream');
    res.end(readFileSync(path));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  return {
    page,
    close: async () => {
      await browser.close();
      server.close();
    },
  };
}
