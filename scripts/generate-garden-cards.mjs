/**
 * The garden's postcards, painted by code: one landscape or close look for each card in shared/src/garden-postcards.ts.
 * The painters in scripts/garden-art/postcards.js lay gouache on a 2D canvas, so this runs in Chromium; Playwright's
 * Chromium must be on the machine. Every random choice comes from a fixed seed, so each machine paints the same cards.
 *
 *   node scripts/generate-garden-cards.mjs              write into the repo
 *   node scripts/generate-garden-cards.mjs --only <re>  paint only the cards whose name matches
 *
 * It writes WebP files to mobile/assets/garden-cards/ and the phone's bundled files to mobile/src/garden/cardFiles.ts.
 * Only the phone shows them, so the website carries none.
 */
import http from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(ROOT, 'scripts', 'garden-art');
const OUT = join(ROOT, 'mobile', 'assets', 'garden-cards');
const onlyFlag = process.argv.indexOf('--only');
const only = onlyFlag >= 0 ? new RegExp(process.argv[onlyFlag + 1]) : null;
register();
const { GARDEN_POSTCARDS } = await import(pathToFileURL(join(ROOT, 'shared', 'src', 'garden-postcards.ts')).href);
const names = Object.keys(GARDEN_POSTCARDS);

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
mkdirSync(OUT, { recursive: true });
let bytes = 0;
for (const [turn, name] of names.entries()) {
  if (only && !only.test(name)) continue;
  const url = await page.evaluate(
    async ([card, seed]) => {
      const { env, grain } = await import('./painter.js');
      const { CARD, POSTCARDS } = await import('./postcards.js');
      env.scale = CARD.scale;
      const c = document.createElement('canvas');
      c.width = CARD.w * CARD.scale;
      c.height = CARD.h * CARD.scale;
      const g = c.getContext('2d');
      g.scale(CARD.scale, CARD.scale);
      POSTCARDS[card](g);
      g.setTransform(1, 0, 0, 1, 0, 0);
      grain(g, c.width, c.height, seed, 6, 3);
      return c.toDataURL('image/png');
    },
    [name, 10 + turn],
  );
  const file = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: 78, effort: 6 }).toBuffer();
  bytes += file.length;
  writeFileSync(join(OUT, `${name}.webp`), file);
}
await browser.close();
server.close();

writeFileSync(
  join(ROOT, 'mobile', 'src', 'garden', 'cardFiles.ts'),
  `// The garden's postcards bundled with the app, by name; scripts/generate-garden-cards.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import type { GardenPostcard } from '@kurda/shared';
${names.map((n) => `import ${n} from '../../assets/garden-cards/${n}.webp';`).join('\n')}

export const GARDEN_CARD_FILES: Record<GardenPostcard, ImageSourcePropType> = {
${names.map((n) => `  ${n},`).join('\n')}
};
`,
);
console.log(`${only ? 'some' : names.length} postcards painted, ${(bytes / 1024).toFixed(0)} KB`);
