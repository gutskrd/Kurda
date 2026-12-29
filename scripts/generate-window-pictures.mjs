/**
 * Writes the moving things at the top of Hevalo's emails into the website's public folder: a GIF, the one moving format mail
 * programs play, and a PNG of the same thing at rest for readers who asked for less motion. They are painted by code
 * (scripts/garden-art/mail-things.js) in Chromium, so Playwright's Chromium must be on the machine, and so must ImageMagick.
 * The pictures that go with pushes are the window those things stand in (scripts/garden-art/mail-window.js): wide from the
 * website for Android, and close up in the iPhone app's extension (mobile/targets/push-picture); one more is the streak's fire, alone.
 * The home-screen widget "Hevalo's window" has square ones of its own (scripts/garden-art/widget-window.js).
 * It also writes Zagrosian's wordmark for the header of the mail sent in the company's name.
 *
 *   node scripts/generate-window-pictures.mjs               write into the repo
 *   node scripts/generate-window-pictures.mjs --only <re>   paint only the pictures whose name matches
 *   node scripts/generate-window-pictures.mjs --out <dir>   write the pictures elsewhere, to look at them
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';
import { openPainter } from './garden-art/open-painter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const flag = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const only = flag('--only') ? new RegExp(flag('--only')) : null;
const OUT = flag('--out') ? resolve(flag('--out')) : join(ROOT, 'web', 'public', 'email');
const THINGS_OUT = join(OUT, 'things');
const PUSH_OUT = flag('--out') ? join(OUT, 'push') : join(ROOT, 'mobile', 'targets', 'push-picture');
const WIDGET_OUT = flag('--out') ? join(OUT, 'widget') : join(ROOT, 'mobile', 'targets', 'letter-widget', 'Window.xcassets');
register();
const from = (file) => import(pathToFileURL(join(ROOT, ...file.split('/'))).href);
const { letterBirdSvg } = await from('shared/src/art/letters.ts');
const { pigeonBeakTip } = await from('shared/src/art/pigeon.ts');
const { giftLoopParts } = await from('shared/src/art/gift-art.ts');
const { castSvg } = await from('shared/src/art/cast.ts');

/** Twice the size an email's thing is shown at. */
const THING_WIDTH = 400;
const WIDTH = 800;
/** A push's picture fills the width of a phone once it is opened. */
const PUSH_WIDTH = 600;
/** A widget's window is as wide as the smallest widget, on the densest phone. */
const WIDGET_WIDTH = 540;
/** The fire on the wide widget, 72 points square. */
const FIRE_SIDE = 216;
/** The Lock Screen's flame, and the one over the clock, where a picture shows at its own size: 17 points. */
const MARK_HEIGHT = 90;
const LINE_MARK_HEIGHT = 51;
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
mkdirSync(THINGS_OUT, { recursive: true });
mkdirSync(PUSH_OUT, { recursive: true });
mkdirSync(WIDGET_OUT, { recursive: true });
const { things, pushes, scenes } = await page.evaluate(async () => {
  const { MAIL_THINGS } = await import('./mail-things.js');
  const { PUSH_VIEWS } = await import('./mail-window.js');
  const { WIDGET_SCENES } = await import('./widget-window.js');
  return { things: Object.entries(MAIL_THINGS).map(([name, { rounds }]) => ({ name, rounds })), pushes: Object.entries(PUSH_VIEWS), scenes: Object.keys(WIDGET_SCENES) };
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
const CATALOGUE_INFO = '"info": { "author": "xcode", "version": 1 }';
/** Where a widget's picture goes: an image set of its own in the iPhone widget's catalogue, which Android's widget reads the picture from too. */
const imageset = (name, kind, properties) => {
  const dir = join(WIDGET_OUT, `${name}.imageset`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(WIDGET_OUT, 'Contents.json'), `{ ${CATALOGUE_INFO} }\n`);
  writeFileSync(join(dir, 'Contents.json'), `{\n  "images": [{ "idiom": "universal", "filename": "${name}.${kind}", "scale": "3x" }],\n  ${CATALOGUE_INFO}${properties ? `,\n  "properties": ${properties}` : ''}\n}\n`);
  return join(dir, `${name}.${kind}`);
};
const jpeg = async (png, file) => Math.round((await sharp(png).flatten().jpeg({ quality: 80, mozjpeg: true }).toFile(file)).size / 1024);
for (const { name, rounds } of things) {
  if (only && !only.test(name)) continue;
  const { still, moments } = await page.evaluate(async ([name, width]) => (await import('./mail-things.js')).paintThing(name, width, window.art), [name, THING_WIDTH]);
  const at = join(THINGS_OUT, name);
  const { size: rest } = await sharp(png(still)).png({ compressionLevel: 9, palette: true, quality: 92 }).toFile(`${at}.png`);
  await sharp(moments.map(({ url }) => png(url)), { join: { animated: true } })
    .gif({ delay: moments.map(({ ms }) => ms), loop: rounds, effort: 10, colours: 128, dither: 0.2, interFrameMaxError: 0, interPaletteMaxError: 256 })
    .toFile(`${at}.whole.gif`);
  // each moment again as only what changed since the one before it, clear pixels among it
  execFileSync('convert', [`${at}.whole.gif`, '-coalesce', '-layers', 'OptimizePlus', '-layers', 'OptimizeTransparency', `${at}.gif`]);
  rmSync(`${at}.whole.gif`);
  const { size } = statSync(`${at}.gif`);
  console.log(`${name.padEnd(14)} still ${Math.round(rest / 1024)} kB, ${moments.length} moments ${Math.round(size / 1024)} kB${size > LIMIT ? '  too heavy' : ''}`);
}
for (const [name, close] of pushes) {
  if (only && !only.test(name)) continue;
  const paint = (width, part) => page.evaluate(async ([name, width, part]) => (await import('./mail-window.js')).paintPush(name, width, window.art, part), [name, width, part]);
  const wide = await jpeg(png(await paint(WIDTH, null)), join(OUT, `${name}.jpg`));
  console.log(`push ${name.padEnd(14)} ${wide} kB, close up ${await jpeg(png(await paint(PUSH_WIDTH, close)), join(PUSH_OUT, `${name}.jpg`))} kB`);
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

// The streak's fire on the widget: the app's own, logs and all, at each stage, standing on the foot of the same square so the
// number beside it never moves; and the small flame in one colour for the iPhone's Lock Screen.
if (!only || only.test('fire')) {
  const { FIRE_SMALL, fireColours, fireDrawing, fireFrame } = await from('shared/src/art/fire.ts');
  const { FIRE_STAGES } = await from('shared/src/fire-stages.ts');
  const picture = (view, inside, height) =>
    sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${(height * view.w) / view.h}" height="${height}" viewBox="${view.x} ${view.y} ${view.w} ${view.h}">${inside}</svg>`)).png();
  const written = async (picture, file) => (await picture.png({ compressionLevel: 9, palette: true, quality: 92 }).toFile(file)).size;
  const atRest = async (stage, height) => {
    const { back, painted, front } = fireDrawing({ stage, growth: 0.5 }, 200);
    const { base } = fireColours({ stage, scheme: 'dark' });
    const { sheet, box } = painted;
    const flame = await sharp(join(ROOT, 'mobile', 'assets', 'fire', sheet.file)).extract({ left: 0, top: 0, width: sheet.frame.w, height: sheet.frame.h }).png().toBuffer();
    const defs = Object.entries(base).map(([part, stops]) => `<linearGradient id="${part}" x1="0" y1="0" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`).join('');
    const pieces = (list) => list.map(({ part, d }) => `<path d="${d}" fill="url(#${part})"/>`).join('');
    const burning = `<image x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="none" href="data:image/png;base64,${flame.toString('base64')}"/>`;
    return sharp(await picture(fireFrame(stage), `<defs>${defs}</defs>${pieces(back)}${burning}${pieces(front)}`, height).toBuffer()).trim().toBuffer();
  };
  for (const stage of FIRE_STAGES.slice(1)) {
    const size = await written(sharp(await atRest(stage, FIRE_SIDE * 2)).resize({ width: FIRE_SIDE, height: FIRE_SIDE, fit: 'contain', position: 'bottom', background: '#0000' }), imageset(`fire-${stage}`, 'png'));
    console.log(`widget fire ${stage.padEnd(8)} ${(size / 1024).toFixed(1)} kB`);
  }
  // the same fire alone in the dark, for the push that says it grows today
  for (const [w, h, file] of [[WIDTH, Math.round((WIDTH * 347) / 480), join(OUT, 'fire.jpg')], [PUSH_WIDTH, PUSH_WIDTH, join(PUSH_OUT, 'fire.jpg')]]) {
    const flame = await sharp(await atRest('bigfire', 700)).resize({ height: Math.round(h * 0.74) }).toBuffer();
    const { width, height } = await sharp(flame).metadata();
    const night = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><radialGradient id="g" cx="50%" cy="56%" r="62%"><stop offset="0" stop-color="#6b4a2c"/><stop offset="0.5" stop-color="#27392f"/><stop offset="1" stop-color="#14231d"/></radialGradient><rect width="${w}" height="${h}" fill="url(#g)"/><ellipse cx="${w / 2}" cy="${h * 0.87}" rx="${width * 0.62}" ry="${h * 0.03}" fill="#0c1511" opacity="0.6"/></svg>`;
    const layers = [{ input: flame, left: Math.round((w - width) / 2), top: Math.round(h * 0.88 - height) }];
    await jpeg(await sharp(Buffer.from(night)).composite(layers).png().toBuffer(), file);
  }
  const { tongues, view } = fireDrawing({ stage: 'campfire', growth: 0.5 }, FIRE_SMALL);
  const [outer, core] = tongues;
  for (const [name, height] of [['fire-mark', MARK_HEIGHT], ['fire-line', LINE_MARK_HEIGHT]]) {
    await written(picture(view, `<path fill-rule="evenodd" d="${outer.d} ${core.d}"/>`, height), imageset(name, 'png', '{ "template-rendering-intent": "template" }'));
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
      { input: await painted('fire-campfire', 250), left: height + 145, top: 104 },
    ])
    .png()
    .toBuffer();
  const file = flag('--out') ? join(WIDGET_OUT, 'window-preview.png') : join(ROOT, 'mobile', 'assets', 'widget', 'window-preview.png');
  const { size } = await sharp(wide).composite([{ input: corners, blend: 'dest-in' }]).png({ compressionLevel: 9, palette: true, quality: 88 }).toFile(file);
  console.log(`widget preview ${Math.round(size / 1024)} kB`);
}

/** Hevalo's name in its own lettering, for the day and the night, on nothing, at three times the shown size. */
if (!only || only.test('hevalo')) {
  const { HEVALO_LETTERING } = await from('shared/src/brand/hevalo.ts');
  const { HEVALO_EMAIL_LETTERING } = await from('api/src/email/layout.ts');
  const { width, height, colors } = HEVALO_EMAIL_LETTERING;
  for (const when of ['day', 'night']) {
    const file = HEVALO_EMAIL_LETTERING[when];
    const letters =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 3}" height="${height * 3}" viewBox="0 0 ${HEVALO_LETTERING.width} ${HEVALO_LETTERING.height}">` +
      `<path fill="${colors[when]}" d="${HEVALO_LETTERING.path}"/></svg>`;
    const { size } = await sharp(Buffer.from(letters)).png({ compressionLevel: 9, palette: true, quality: 92 }).toFile(join(OUT, file));
    console.log(`${file} ${(size / 1024).toFixed(1)} kB`);
  }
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
