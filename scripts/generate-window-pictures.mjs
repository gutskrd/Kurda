/**
 * Writes the moving pictures at the top of Hevalo's emails into the website's public folder: a GIF, the one moving format
 * mail programs play, and a JPEG of the same picture at rest for readers who asked for less motion. The scenes are
 * painted by code (scripts/garden-art/mail-window.js) in Chromium, so Playwright's Chromium must be on the machine.
 * The same pictures go with pushes: wide from the website for Android, and close up in the iPhone app's extension
 * (mobile/targets/push-picture).
 * The home-screen widget "Hevalo's window" has square ones of its own (scripts/garden-art/widget-window.js).
 * It also writes Zagrosian's wordmark for the header of the mail sent in the company's name.
 *
 *   node scripts/generate-window-pictures.mjs               write into the repo
 *   node scripts/generate-window-pictures.mjs --only <re>   paint only the pictures whose name matches
 *   node scripts/generate-window-pictures.mjs --out <dir>   write the pictures elsewhere, to look at them
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';
import { openPainter } from './garden-art/open-painter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const flag = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const only = flag('--only') ? new RegExp(flag('--only')) : null;
const OUT = flag('--out') ? resolve(flag('--out')) : join(ROOT, 'web', 'public', 'email');
const PUSH_OUT = flag('--out') ? join(OUT, 'push') : join(ROOT, 'mobile', 'targets', 'push-picture');
const WIDGET_OUT = flag('--out') ? join(OUT, 'widget') : join(ROOT, 'mobile', 'targets', 'letter-widget', 'Window.xcassets');
register();
const from = (file) => import(pathToFileURL(join(ROOT, ...file.split('/'))).href);
const { letterBirdSvg } = await from('shared/src/art/letters.ts');
const { pigeonBeakTip } = await from('shared/src/art/pigeon.ts');
const { giftLoopParts } = await from('shared/src/art/gift-art.ts');
const { castSvg } = await from('shared/src/art/cast.ts');

/** Twice the width the pictures are shown at. */
const WIDTH = 800;
/** A push's picture fills the width of a phone once it is opened. */
const PUSH_WIDTH = 600;
/** A widget's window is as wide as the smallest widget, on the densest phone. */
const WIDGET_WIDTH = 540;
const FIRE_HEIGHT = 108;
/** One picture may weigh this much, so that a mail opens at once on a slow phone. */
const LIMIT = 300 * 1024;
const GREY = 0;

const svg = (markup) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
/** The brushwork laid over a pose; a blink wears the resting pose's. */
const brush = (pose) => `data:image/webp;base64,${readFileSync(join(ROOT, 'mobile', 'assets', 'letter-view', `brush-${pose.replace('blink', 'perched')}.webp`)).toString('base64')}`;
const birds = ['perched', 'blink', 'turn', 'front', 'sleep', 'perched-letter', 'blink-letter', 'turn-letter', 'front-letter'].map((name) => {
  const pose = name.replace('-letter', '');
  return [name, { flat: svg(letterBirdSvg({ bird: GREY, pose, letter: pose !== name, shadow: false, size: 720 })), brush: brush(name), tip: pigeonBeakTip(pose) }];
});
const art = { ...Object.fromEntries(birds), cay: svg(giftLoopParts('cay', 6).base), caught: svg(castSvg({ who: 'hevalo', pose: 'caught', width: 720 })), pleased: svg(castSvg({ who: 'hevalo', pose: 'pleased', width: 720 })) };

const { page, close } = await openPainter();
mkdirSync(OUT, { recursive: true });
mkdirSync(PUSH_OUT, { recursive: true });
mkdirSync(WIDGET_OUT, { recursive: true });
const { pictures, squares, scenes } = await page.evaluate(async () => {
  const { MAIL_PICTURES, PUSH_PICTURES, PUSH_VIEWS } = await import('./mail-window.js');
  const { WIDGET_SCENES } = await import('./widget-window.js');
  return { pictures: Object.entries({ ...MAIL_PICTURES, ...PUSH_PICTURES }).map(([name, { rounds }]) => ({ name, rounds })), squares: PUSH_VIEWS, scenes: Object.keys(WIDGET_SCENES) };
});
// the borrowed drawings, once for every scene
await page.evaluate(async (art) => {
  const load = async (src) => {
    const picture = new Image();
    picture.src = src;
    await picture.decode();
    return picture;
  };
  window.art = {};
  for (const [key, it] of Object.entries(art)) window.art[key] = typeof it === 'string' ? await load(it) : { ...it, flat: await load(it.flat), brush: await load(it.brush) };
}, art);
const png = (url) => Buffer.from(url.split(',')[1], 'base64');
/** A picture's moments, the whole of it or one part of its view. */
const paint = async (name, width, part) => {
  const moments = await page.evaluate(async ([name, width, part]) => (await import('./mail-window.js')).paintMail(name, width, window.art, part), [name, width, part]);
  return moments.map(({ ms, url }) => ({ ms, png: png(url) }));
};
const CATALOGUE_INFO = '"info": { "author": "xcode", "version": 1 }';
/** Where a widget's picture goes: an image set of its own in the iPhone widget's catalogue, which Android's widget reads the picture from too. */
const imageset = (name, kind) => {
  const dir = join(WIDGET_OUT, `${name}.imageset`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(WIDGET_OUT, 'Contents.json'), `{ ${CATALOGUE_INFO} }\n`);
  writeFileSync(join(dir, 'Contents.json'), `{\n  "images": [{ "idiom": "universal", "filename": "${name}.${kind}", "scale": "3x" }],\n  ${CATALOGUE_INFO}\n}\n`);
  return join(dir, `${name}.${kind}`);
};
const jpeg = async (png, file) => Math.round((await sharp(png).flatten().jpeg({ quality: 80, mozjpeg: true }).toFile(file)).size / 1024);
for (const { name, rounds } of pictures) {
  if (only && !only.test(name)) continue;
  const moments = await paint(name, WIDTH);
  const told = [`still ${await jpeg(moments[0].png, join(OUT, `${name}.jpg`))} kB`];
  if (squares[name]) told.push(`push ${await jpeg((await paint(name, PUSH_WIDTH, squares[name]))[0].png, join(PUSH_OUT, `${name}.jpg`))} kB`);
  if (rounds) {
    const { size } = await sharp(moments.map(({ png }) => png), { join: { animated: true } })
      .gif({ delay: moments.map(({ ms }) => ms), loop: rounds, effort: 10, colours: 128, dither: 0.3, interFrameMaxError: 6, interPaletteMaxError: 256 })
      .toFile(join(OUT, `${name}.gif`));
    told.push(`${moments.length} moments ${Math.round(size / 1024)} kB${size > LIMIT ? '  too heavy' : ''}`);
  }
  console.log(`${name.padEnd(14)} ${told.join(', ')}`);
}
for (const name of [...scenes, 'boards']) {
  if (only && !only.test(name)) continue;
  const url = await page.evaluate(async ([name, width]) => {
    const { paintBoards, paintScene } = await import('./widget-window.js');
    return name === 'boards' ? paintBoards(width) : paintScene(name, width, window.art);
  }, [name, WIDGET_WIDTH]);
  console.log(`widget ${name.padEnd(8)} ${await jpeg(png(url), imageset(`window-${name}`, 'jpg'))} kB`);
}
await close();

// The streak's fire beside its number on the widget: one frame of each stage's painted flame, every one as tall as the others.
if (!only || only.test('fire')) {
  const { FIRE_SPRITES } = await from('shared/src/art/fire-sprites.ts');
  for (const { stage, file, frame } of Object.values(FIRE_SPRITES)) {
    const flame = await sharp(join(ROOT, 'mobile', 'assets', 'fire', file)).extract({ left: 0, top: 0, width: frame.w, height: frame.h }).png().toBuffer();
    const { size } = await sharp(await sharp(flame).trim().toBuffer())
      .resize({ height: FIRE_HEIGHT })
      .png({ compressionLevel: 9, palette: true, quality: 90 })
      .toFile(imageset(`fire-${stage}`, 'png'));
    console.log(`widget fire ${stage.padEnd(8)} ${(size / 1024).toFixed(1)} kB`);
  }
}

// What Android's list of widgets shows for it: the wide widget without its words, which a picture would say in one language only.
if (!only || only.test('preview')) {
  const [width, height] = [1014, 474];
  const painted = (name, w, extra = {}) => sharp(join(WIDGET_OUT, `${name}.imageset`, `${name}.${name.startsWith('fire') ? 'png' : 'jpg'}`)).resize({ width: w, ...extra }).toBuffer();
  const corners = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="72"/></svg>`);
  const wide = await sharp({ create: { width, height, channels: 4, background: '#3f2516' } })
    .composite([
      { input: await painted('window-boards', width - height, { height: width - height }).then((b) => sharp(b).extract({ left: 0, top: 0, width: width - height, height }).toBuffer()), left: height, top: 0 },
      { input: await painted('window-pleased', height - 4), left: 0, top: 0 },
      { input: await painted('fire-campfire', 150), left: height + 195, top: 130 },
    ])
    .png()
    .toBuffer();
  const file = flag('--out') ? join(WIDGET_OUT, 'window-preview.png') : join(ROOT, 'mobile', 'assets', 'widget', 'window-preview.png');
  const { size } = await sharp(wide).composite([{ input: corners, blend: 'dest-in' }]).png({ compressionLevel: 9, palette: true, quality: 88 }).toFile(file);
  console.log(`widget preview ${Math.round(size / 1024)} kB`);
}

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
