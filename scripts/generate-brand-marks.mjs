/**
 * Hevalo's logo, everywhere it appears: the app icon and its Android layers, the splash, the website's marks and
 * social card, and the admin console's mark.
 *
 *   node scripts/generate-brand-marks.mjs
 *
 * The logo is the deer mark (shared/src/art/deer-mark.ts), the owner's deer looking back over his shoulder, in white
 * on the apps' accent green (shared/src/themes.ts). Below DEER_MARK_FULL_FROM pixels, as in a browser tab, it is the
 * mark's small cut. The admin console keeps Hevalo's portrait (scripts/brand/hevalo-without-pupils.png), whose pupils
 * its page draws to follow the pointer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRAND = path.join(ROOT, 'scripts', 'brand');

register();
const { DEER_MARK_FULL_FROM, DEER_MARK_VIEW, deerMarkPath } = await import(pathToFileURL(path.join(ROOT, 'shared/src/art/deer-mark.ts')).href);

/** The bright green of the dark theme over the deep green of the light one, read from where the apps take them. */
const [BRIGHT, DEEP] = (() => {
  const themes = fs.readFileSync(path.join(ROOT, 'shared', 'src', 'themes.ts'), 'utf8');
  const accent = themes.slice(themes.indexOf('export const ACCENT'));
  const fill = (scheme) => new RegExp(`${scheme}:\\s*\\{\\s*fill:\\s*'(#[0-9A-Fa-f]{6})'`).exec(accent)?.[1];
  const greens = [fill('dark'), fill('light')];
  if (!greens[0] || !greens[1]) throw new Error('the accent greens were not found in shared/src/themes.ts');
  return greens;
})();

/** The green's top: halfway from the bright green to the deep one, so the white deer keeps its contrast up to his antlers. */
const TOP = (() => {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [a, b] = [rgb(BRIGHT), rgb(DEEP)];
  return '#' + a.map((v, i) => Math.round((v + b[i]) / 2).toString(16).padStart(2, '0')).join('');
})();

/**
 * How tall the mark stands, antler tip to the foot of his curl, as a share of the canvas. On Android the layer is
 * masked to the middle two thirds, so the same share of what shows, which keeps him inside the 66dp safe circle.
 */
const MARK = 0.58;
const ANDROID_MARK = 0.4;

/** The admin portrait's size, as the deer's width ear to ear and where his antlers start; its eyes (admin/src/brand/mark.css) are measured here. */
const ICON = { span: 0.86, top: 0.08 };

/** How a shipped PNG is encoded: a palette costs nothing visible on painted art and saves most of the bytes. */
const PNG = { palette: true, quality: 95, effort: 10, compressionLevel: 9 };

const deerNoPupils = path.join(BRAND, 'hevalo-without-pupils.png');

const kb = (f) => (fs.statSync(f).size / 1024).toFixed(0) + 'KB';
async function write(file, buffer) {
  const f = path.join(ROOT, ...file.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, buffer);
  console.log(`  ${file.padEnd(48)} ${kb(f).padStart(6)}`);
}

/** The green ground: lighter above, deep below, a soft light where the deer is. */
function field(width, height) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      '<defs>' +
      `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TOP}"/><stop offset="1" stop-color="${DEEP}"/></linearGradient>` +
      '<radialGradient id="l" cx="0.5" cy="0.42" r="0.55">' +
      '<stop offset="0" stop-color="#ffffff" stop-opacity="0.16"/><stop offset="0.5" stop-color="#ffffff" stop-opacity="0.04"/>' +
      '<stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
      '</defs>' +
      `<rect width="${width}" height="${height}" fill="url(#g)"/><rect width="${width}" height="${height}" fill="url(#l)"/>` +
      '</svg>',
  );
}

/**
 * The deer on a transparent canvas, his width a share of the shorter side, his antlers starting at `top`. His neck has
 * to run past the bottom edge (or, for a layer a launcher masks, past `reach`), so it never shows where it ends.
 */
async function placed(source, width, height, span, top, reach = 1) {
  const meta = await sharp(source).metadata();
  const w = Math.round(span * Math.min(width, height));
  const h = Math.round((meta.height * w) / meta.width);
  const y = Math.round(top * height);
  if (y + h < reach * height) throw new Error(`the neck would end inside a ${width}x${height} frame`);
  const scaled = await sharp(source).resize(w, h, { kernel: 'lanczos3' }).toBuffer();
  const shown = await sharp(scaled).extract({ left: 0, top: 0, width: w, height: Math.min(h, height - y) }).toBuffer();
  return sharp({ create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: shown, left: Math.round((width - w) / 2), top: y }])
    .png()
    .toBuffer();
}

/** Where the mark's drawing lies in its square, read from a large render trimmed to what is drawn. */
async function markBox(small) {
  const size = DEER_MARK_VIEW * 10;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${DEER_MARK_VIEW} ${DEER_MARK_VIEW}"><path d="${deerMarkPath({ small })}"/></svg>`;
  const { info } = await sharp(Buffer.from(svg)).flatten({ background: '#ffffff' }).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true });
  return { x: -info.trimOffsetLeft / 10, y: -info.trimOffsetTop / 10, w: info.width / 10, h: info.height / 10 };
}
const BOX = { full: await markBox(false), small: await markBox(true) };

/** The mark on a transparent canvas, `share` of its shorter side tall, centred a touch above the middle as the eye reads it. */
function mark(width, height, share, ink = '#ffffff', small = false) {
  const box = small ? BOX.small : BOX.full;
  const scale = (share * Math.min(width, height)) / box.h;
  const x = (width - box.w * scale) / 2 - box.x * scale;
  const y = height * 0.49 - (box.h * scale) / 2 - box.y * scale;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<path transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(5)})" d="${deerMarkPath({ small })}" fill="${ink}"/></svg>`,
  );
}

/** The logo, square: the white mark on the green, its small cut where it will be shown smaller than it draws whole. */
async function logoArt(size, shownAt = size) {
  return sharp(field(size, size))
    .composite([{ input: mark(size, size, MARK, '#ffffff', shownAt < DEER_MARK_FULL_FROM) }])
    .png()
    .toBuffer();
}

/** The admin portrait on the green, square. */
async function iconArt(size, source) {
  return sharp(field(size, size))
    .composite([{ input: await placed(source, size, size, ICON.span, ICON.top) }])
    .png()
    .toBuffer();
}

/** A continuous-corner tile, the shape a phone gives an app icon, as an SVG mask. */
function squircle(size) {
  const n = 5;
  const r = size / 2;
  const points = [];
  for (let i = 0; i < 360; i++) {
    const t = (i / 360) * 2 * Math.PI;
    const c = Math.cos(t);
    const s = Math.sin(t);
    points.push(`${(r + r * Math.sign(c) * Math.abs(c) ** (2 / n)).toFixed(2)},${(r + r * Math.sign(s) * Math.abs(s) ** (2 / n)).toFixed(2)}`);
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><polygon points="${points.join(' ')}"/></svg>`);
}

/** Art cut to the tile, transparent outside it. */
async function tile(art, size) {
  const scaled = await sharp(art).resize(size, size, { kernel: 'lanczos3' }).toBuffer();
  return sharp(scaled).composite([{ input: squircle(size), blend: 'dest-in' }]).png().toBuffer();
}

/** Square and opaque, at a size: what a platform wants for an icon it rounds itself. */
async function square(art, size) {
  return sharp(art).resize(size, size, { kernel: 'lanczos3' }).flatten({ background: DEEP }).png(PNG).toBuffer();
}

const icon = await logoArt(1024);

console.log('phone');
// iOS rejects an app icon with an alpha channel, and rounds the square itself
await write('mobile/assets/icon.png', await square(icon, 1024));
await write('mobile/assets/favicon.png', await square(icon, 48));
{
  // the splash opens on the icon itself, small enough that Android's round splash mask never reaches its corners
  const inner = Math.round(1024 * 0.46);
  const splash = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await tile(icon, inner), gravity: 'centre' }])
    .png(PNG)
    .toBuffer();
  await write('mobile/assets/splash-icon.png', splash);
}
// an adaptive icon is masked to whatever shape the launcher likes: the green is its own layer, the deer the other
await write('mobile/assets/android-icon-foreground.png', await sharp(mark(512, 512, ANDROID_MARK)).png(PNG).toBuffer());
await write('mobile/assets/android-icon-background.png', await sharp(field(512, 512)).png(PNG).toBuffer());
// a themed icon tints one shape: the mark alone, the rest clear, placed as on the masked layer
await write('mobile/assets/android-icon-monochrome.png', await sharp(mark(432, 432, ANDROID_MARK, '#000000')).png(PNG).toBuffer());
// the status bar shows a notification's icon whole at 24dp, unmasked: the mark's small cut filling it, at 4x
await write('mobile/assets/notification-icon.png', await sharp(mark(96, 96, 0.9, '#ffffff', true)).png(PNG).toBuffer());

console.log('web');
await write('web/public/logo.png', await sharp(await tile(icon, 512)).png(PNG).toBuffer());
// the header's mark is square: the page rounds it to its own corner
await write('web/public/logo-mark.png', await square(icon, 128));
// a tab shows it at 16 or 32 pixels, where his eyes would close up: the small cut
await write('web/public/favicon.png', await sharp(await tile(await logoArt(1024, 16), 64)).png(PNG).toBuffer());
await write('web/public/apple-touch-icon.png', await square(icon, 180));
{
  // a link's preview: the mark on the green, nothing else
  const card = await sharp(field(1200, 630))
    .composite([{ input: mark(1200, 630, 0.52) }])
    .flatten({ background: DEEP })
    .png(PNG)
    .toBuffer();
  await write('web/public/og.png', card);
}

console.log('admin');
{
  // the pupils are drawn by the page (admin/src/brand/mark.css), placed where this drawing's own pupils are in the icon
  const art = await iconArt(1024, deerNoPupils);
  for (const size of [96, 192, 288]) {
    await write(`admin/public/brand/hevalo-${size}.webp`, await sharp(await tile(art, size)).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toBuffer());
  }
}
