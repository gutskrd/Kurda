/**
 * Writes the moving pictures at the top of Hevalo's emails into the website's public folder: a GIF, the one moving format
 * mail programs play, and a JPEG of the same picture at rest for readers who asked for less motion. The scenes are
 * painted by code (scripts/garden-art/mail-window.js) in Chromium, so Playwright's Chromium must be on the machine.
 * It also writes Zagrosian's wordmark for the header of the mail sent in the company's name.
 *
 *   node scripts/generate-email-pictures.mjs               write into the repo
 *   node scripts/generate-email-pictures.mjs --only <re>   paint only the pictures whose name matches
 *   node scripts/generate-email-pictures.mjs --out <dir>   write the pictures elsewhere, to look at them
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';
import { openPainter } from './garden-art/open-painter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const flag = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const only = flag('--only') ? new RegExp(flag('--only')) : null;
const OUT = flag('--out') ? resolve(flag('--out')) : join(ROOT, 'web', 'public', 'email');
register();
const from = (file) => import(pathToFileURL(join(ROOT, ...file.split('/'))).href);
const { letterBirdSvg } = await from('shared/src/art/letters.ts');
const { pigeonBeakTip } = await from('shared/src/art/pigeon.ts');
const { giftLoopParts } = await from('shared/src/art/gift-art.ts');

/** Twice the width the pictures are shown at. */
const WIDTH = 800;
/** One picture may weigh this much, so that a mail opens at once on a slow phone. */
const LIMIT = 300 * 1024;
const GREY = 0;

const svg = (markup) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
/** The brushwork laid over a pose; a blink wears the resting pose's. */
const brush = (pose) => `data:image/webp;base64,${readFileSync(join(ROOT, 'mobile', 'assets', 'letter-view', `brush-${pose.replace('blink', 'perched')}.webp`)).toString('base64')}`;
const birds = ['perched', 'blink', 'perched-letter', 'blink-letter', 'turn-letter', 'front-letter'].map((name) => {
  const pose = name.replace('-letter', '');
  return [name, { flat: svg(letterBirdSvg({ bird: GREY, pose, letter: pose !== name, shadow: false, size: 720 })), brush: brush(name), tip: pigeonBeakTip(pose) }];
});
const art = { ...Object.fromEntries(birds), cay: svg(giftLoopParts('cay', 6).base) };

const { page, close } = await openPainter();
mkdirSync(OUT, { recursive: true });
const names = await page.evaluate(async () => Object.entries((await import('./mail-window.js')).MAIL_PICTURES).map(([name, { rounds }]) => ({ name, rounds })));
for (const { name, rounds } of names) {
  if (only && !only.test(name)) continue;
  const moments = await page.evaluate(
    async ([name, width, art]) => {
      const load = async (src) => {
        const picture = new Image();
        picture.src = src;
        await picture.decode();
        return picture;
      };
      const ready = {};
      for (const [key, it] of Object.entries(art)) ready[key] = typeof it === 'string' ? await load(it) : { ...it, flat: await load(it.flat), brush: await load(it.brush) };
      return (await import('./mail-window.js')).paintMail(name, width, ready);
    },
    [name, WIDTH, art],
  );
  const frames = moments.map(({ url }) => Buffer.from(url.split(',')[1], 'base64'));
  const still = await sharp(frames[0]).flatten().jpeg({ quality: 80, mozjpeg: true }).toFile(join(OUT, `${name}.jpg`));
  const moving = await sharp(frames, { join: { animated: true } })
    .gif({ delay: moments.map(({ ms }) => ms), loop: rounds, effort: 10, colours: 128, dither: 0.3, interFrameMaxError: 6, interPaletteMaxError: 256 })
    .toFile(join(OUT, `${name}.gif`));
  console.log(`${name.padEnd(14)} still ${Math.round(still.size / 1024)} kB, ${moments.length} moments ${Math.round(moving.size / 1024)} kB${moving.size > LIMIT ? '  too heavy' : ''}`);
}
await close();

/*
 * The wordmark in white on the company's black tile, as its icons are: a mail program that darkens the page leaves a
 * picture alone, so letters in one colour on nothing would vanish on one of the two grounds. Capitals 16 high with the
 * robin on the I, in its pale edge for the dark ground, and more than half a capital clear all round, at twice the
 * shown size.
 */
if (!only || only.test('zagrosian')) {
  const { ZAGROSIAN_WORDMARK, ZAGROSIAN_WORDMARK_VIEWBOX, zagrosianRobin } = await from('shared/src/brand/zagrosian.ts');
  const { ZAGROSIAN_EMAIL_WORDMARK } = await from('api/src/email/layout.ts');
  const { file, width, height, cap } = ZAGROSIAN_EMAIL_WORDMARK;
  const [, minY, boxW, boxH] = ZAGROSIAN_WORDMARK_VIEWBOX.split(' ').map(Number);
  const scale = cap / 1000;
  const [x, y] = [(width - boxW * scale) / 2, (height - boxH * scale) / 2 - minY * scale];
  const mark =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 2}" height="${height * 2}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" rx="11" fill="#0a0a0a"/>` +
    `<g transform="translate(${x} ${y}) scale(${scale})"><path fill="#ffffff" d="${ZAGROSIAN_WORDMARK}"/>${zagrosianRobin('dark')}</g></svg>`;
  const { size } = await sharp(Buffer.from(mark)).png({ compressionLevel: 9, palette: true, quality: 92 }).toFile(join(OUT, file));
  console.log(`${file} ${(size / 1024).toFixed(1)} kB`);
}
