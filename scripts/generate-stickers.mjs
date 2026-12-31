/**
 * The painted stickers and the paper textures: torn notes, tape, flowers, animals and Hevalo from the logo, and what a
 * sheet of paper feels like; and the three before a red kilim, over the first lesson on Home. All of it is painted by code
 * in scripts/sticker-art, with nothing from outside.
 *
 *   node scripts/generate-stickers.mjs                    write everything
 *   node scripts/generate-stickers.mjs --only '<regex>'   only the pictures whose names match
 *   node scripts/generate-stickers.mjs --out <dir>        write the same tree under <dir>
 *
 * A sticker is a square picture with a clear ground, its drawing reaching two opposite sides. The phone and the website
 * each keep a copy; the server keeps small ones for the letter it draws on a phone's home screen. A paper's texture is a
 * clear layer of shade over any colour of paper, a clear picture in its own colours (petals, clouds), or both; only the
 * phone lays them.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { openPainter } from './sticker-art/open.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const OUT = path.resolve(arg('--out') ?? ROOT);
const only = new RegExp(arg('--only') ?? '.');

const SIDE = 480;
/** The server's drawing engine reads no other kind of picture inside a drawing than PNG. */
const SMALL = 180;
/** Who looks over an edge: the side of the picture their cut edge stands on. */
const STANDS = { peek: 'southeast', peekHamo: 'southwest', peekXezo: 'south' };

let total = 0;
function write(file, buffer) {
  const f = path.join(OUT, ...file.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, buffer);
  total += buffer.length;
  return buffer.length;
}

const { page, close } = await openPainter();
page.on('pageerror', (error) => {
  throw error;
});
try {
  const names = await page.evaluate(async () => {
    const [scraps, flora, creatures, things, hevalo, words, keepsakes, papers] = await Promise.all(
      ['scraps', 'flora', 'creatures', 'things', 'hevalo', 'words', 'keepsakes', 'papers'].map((m) => import(`/${m}.js`)),
    );
    window.stickers = { ...hevalo.HEVALO, ...words.WORDS, ...things.THINGS, ...creatures.CREATURES, ...flora.FLORA, ...keepsakes.KEEPSAKES, ...scraps.SCRAPS };
    /** Paints one, and says whether it runs out of the picture. */
    window.paint = (name) => {
      const pic = window.stickers[name]();
      const { a, w, h } = pic;
      let cut = false;
      for (let i = 0; i < a.length; i++) if (a[i] > 0.5 && (i < w || i >= w * (h - 1) || i % w === 0 || i % w === w - 1)) cut = true;
      return { url: pic.canvas().toDataURL(), cut };
    };
    window.papers = papers;
    window.greeting = hevalo.greeting;
    return { stickers: Object.keys(window.stickers), shades: Object.keys(papers.SHADES), colours: Object.keys(papers.COLOURS), page: papers.PAGE };
  });
  const bytes = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');

  for (const name of names.stickers.filter((n) => only.test(n))) {
    const { url, cut } = await page.evaluate((n) => window.paint(n), name);
    if (cut && !STANDS[name]) throw new Error(`${name} runs out of its picture.`);
    const art = bytes(url);
    const fitted = await sharp(await sharp(art).trim({ background: '#00000000', threshold: 2 }).png().toBuffer())
      .resize(SIDE, SIDE, { fit: 'contain', position: STANDS[name] ?? 'centre', background: '#00000000', kernel: 'lanczos3' })
      .png()
      .toBuffer();
    const picture = await sharp(fitted).webp({ quality: 80, alphaQuality: 80, effort: 6, smartSubsample: true }).toBuffer();
    write(`mobile/assets/stickers/${name}.webp`, picture);
    write(`web/public/paper-stickers/${name}.webp`, picture);
    write(`api/content/stickers/${name}.png`, await sharp(fitted).resize(SMALL, SMALL).png({ palette: true, quality: 80, effort: 10 }).toBuffer());
    console.log(`  ${name.padEnd(16)} ${(picture.length / 1024).toFixed(0).padStart(4)} KB`);
  }

  if (only.test('greeting')) {
    const art = bytes(await page.evaluate(async () => (await window.greeting()).toDataURL()));
    const picture = await sharp(art).webp({ quality: 80, effort: 6, smartSubsample: true }).toBuffer();
    write('mobile/assets/greeting.webp', picture);
    console.log(`  greeting         ${(picture.length / 1024).toFixed(0).padStart(4)} KB`);
  }

  const { w, h } = names.page;
  for (const name of names.shades.filter((n) => only.test(n))) {
    const shade = Buffer.from(
      await page.evaluate((n) => {
        const values = window.papers.SHADES[n]();
        let text = '';
        for (let i = 0; i < values.length; i += 4096) text += String.fromCharCode(...Array.from(values.subarray(i, i + 4096), (v) => Math.min(255, Math.round(v * 255))));
        return btoa(text);
      }, name),
      'base64',
    );
    // Only how strong the shade is matters: whoever draws it gives it its colour.
    const layer = Buffer.alloc(w * h * 4);
    for (let i = 0; i < shade.length; i++) layer[i * 4 + 3] = shade[i];
    const picture = await sharp(layer, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 20, alphaQuality: 24, effort: 6 }).toBuffer();
    write(`mobile/assets/papers/${name}.webp`, picture);
    console.log(`  paper ${name.padEnd(10)} ${(picture.length / 1024).toFixed(0).padStart(4)} KB`);
  }
  for (const name of names.colours.filter((n) => only.test(n))) {
    const art = bytes(await page.evaluate((n) => window.papers.COLOURS[n]().canvas().toDataURL(), name));
    const picture = await sharp(art).resize(w, h, { fit: 'fill' }).webp({ quality: 72, alphaQuality: 60, effort: 6 }).toBuffer();
    write(`mobile/assets/papers/${name}.webp`, picture);
    console.log(`  paper ${name.padEnd(10)} ${(picture.length / 1024).toFixed(0).padStart(4)} KB`);
  }

  const files = (says, type, list, name, folder) => `// ${says}; scripts/generate-stickers.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
${type}${list.map((n) => `import ${n} from '../../assets/${folder}/${n}.webp';`).join('\n')}

export const ${name} = {
${list.map((n) => `  ${n},`).join('\n')}
} satisfies Record<${type ? 'StickerKind' : 'string'}, ImageSourcePropType>;
`;
  write('mobile/src/letters/stickerFiles.ts', Buffer.from(files('The stickers bundled with the app, by name', "import type { StickerKind } from '@kurda/shared';\n", names.stickers, 'STICKER_FILES', 'stickers')));
  write('mobile/src/letters/paperFiles.ts', Buffer.from(files('What a sheet of paper is painted with, bundled with the app, by name', '', [...names.shades, ...names.colours], 'PAPER_FILES', 'papers')));
} finally {
  await close();
}
console.log(`${(total / 1024).toFixed(0)} KB in all`);
