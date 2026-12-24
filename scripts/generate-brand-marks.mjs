/**
 * Hevalo's logo, everywhere it appears: the app icon and its Android layers, the splash, the store's icon, the website's
 * marks and social card, and the admin console's marks.
 *
 *   node scripts/generate-brand-marks.mjs
 *
 * Hevalo peeks in from the side, over one flat leaf green (`LOGO_GREEN` in shared/src/themes.ts). He is the portrait in
 * scripts/brand/hevalo.png, cut from its white page with his edges unmixed from the white, so no halo shows round him.
 * His neck is drawn on past the end of that picture, so it runs out of every frame however a platform cuts it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file, pattern) => {
  const found = pattern.exec(fs.readFileSync(path.join(ROOT, ...file.split('/')), 'utf8'))?.[1];
  if (!found) throw new Error(`${pattern} was not found in ${file}`);
  return found;
};
const GREEN = read('shared/src/themes.ts', /LOGO_GREEN = '(#[0-9A-Fa-f]{6})'/);
/** The splash's tile and how far he leans in it, in degrees, which the launch screen draws again and moves him by. */
const SPLASH = 'mobile/src/navigation/launch/splash.ts';
const SPLASH_TILE = Number(read(SPLASH, /SPLASH_TILE = ([\d.]+)/));
const SPLASH_CORNER = Number(read(SPLASH, /SPLASH_CORNER = ([\d.]+)/));
const SPLASH_DEER = Number(read(SPLASH, /SPLASH_DEER = ([\d.]+)/));
const LEAN = -Number(read(SPLASH, /SPLASH_LEAN = ([\d.]+)/));

/** The circle round his antlers, ears and chin in his own picture. */
const HEAD = { x: 369, y: 289, r: 385 };
/** How many rows of neck are drawn on under his picture. */
const NECK = 700;

/**
 * Where his head's circle sits in a square frame of 1: its middle and its radius. The icon fills its square and lets the
 * corner take his chin's side. Android shows at least the middle 66 of a layer's 108 and never more than 72, and a
 * maskable web icon at least the middle four fifths, so there the circle stays inside what always shows.
 */
const ICON = { x: 0.526, y: 0.5176, r: 0.4812 };
const ANDROID = { x: 0.49, y: 0.5, r: 0.266 };
const MASKABLE = { x: 0.488, y: 0.5, r: 0.385 };
const NOTICE = { x: 0.5, y: 0.485, r: 0.48 };

/** How a shipped PNG is encoded: a palette costs nothing visible on painted art and saves most of the bytes. */
const PNG = { palette: true, quality: 95, effort: 10, compressionLevel: 9 };
const WEBP = { quality: 90, alphaQuality: 100, effort: 6 };

const kb = (f) => (fs.statSync(f).size / 1024).toFixed(0) + 'KB';
async function write(file, buffer) {
  const f = path.join(ROOT, ...file.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, buffer);
  console.log(`  ${file.padEnd(48)} ${kb(f).padStart(6)}`);
}

/** Hevalo's picture with his neck drawn on: its last row again and again, each a little wider, as the neck widens there. */
async function withNeck() {
  const { data, info } = await sharp(path.join(ROOT, 'scripts', 'brand', 'hevalo.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const span = (y) => {
    const seen = Array.from({ length: w }, (_, x) => x).filter((x) => data[(y * w + x) * 4 + 3] > 128);
    return [seen[0], seen[seen.length - 1]];
  };
  const [last, before] = [span(h - 2), span(h - 42)];
  const [left, right] = [(before[0] - last[0]) / 40, (last[1] - before[1]) / 40];
  const pad = Math.ceil(NECK * Math.max(left, right));
  const wide = w + 2 * pad;
  const out = Buffer.alloc(wide * (h + NECK) * 4);
  for (let y = 0; y < h; y++) data.copy(out, (y * wide + pad) * 4, y * w * 4, (y + 1) * w * 4);
  const row = (h - 2) * w;
  for (let i = -1; i < NECK; i++) {
    const [a, b] = [last[0] - left * (i + 1), last[1] + right * (i + 1)];
    for (let x = Math.floor(a); x <= Math.ceil(b); x++) {
      const from = Math.round(last[0] + ((x - a) / (b - a)) * (last[1] - last[0]));
      const at = ((h + i) * wide + pad + x) * 4;
      data.copy(out, at, (row + Math.min(last[1] - 1, Math.max(last[0] + 1, from))) * 4, (row + Math.min(last[1] - 1, Math.max(last[0] + 1, from)) + 1) * 4);
      out[at + 3] = Math.round(255 * Math.min(1, Math.max(0, x - a + 0.5), Math.max(0, b - x + 0.5)));
    }
  }
  return { png: await sharp(out, { raw: { width: wide, height: h + NECK, channels: 4 } }).png().toBuffer(), width: wide, height: h + NECK, pad };
}
const portrait = await withNeck();
const PORTRAIT = `data:image/png;base64,${portrait.png.toString('base64')}`;

/**
 * Hevalo leaning in on a clear canvas, his head's circle where `at` puts it in a square of `side`, that square starting
 * at `left` on a canvas `width` × `height`. His neck has to reach the canvas's edge, so it never shows where it ends.
 */
async function leaning(at, side, width = side, height = side, left = 0) {
  const s = (at.r * side) / HEAD.r;
  const t = (LEAN * Math.PI) / 180;
  const move = `translate(${left + at.x * side} ${at.y * side}) rotate(${LEAN}) scale(${s}) translate(${-HEAD.x} ${-HEAD.y})`;
  for (const x of [164, 573]) {
    const [dx, dy] = [(x - HEAD.x) * s, (portrait.height - HEAD.y) * s];
    const end = [left + at.x * side + dx * Math.cos(t) - dy * Math.sin(t), at.y * side + dx * Math.sin(t) + dy * Math.cos(t)];
    if (end[0] < width && end[1] < height) throw new Error(`the neck would end inside a ${width}x${height} frame`);
  }
  return sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g transform="${move}">` +
        `<image href="${PORTRAIT}" x="${-portrait.pad}" y="0" width="${portrait.width}" height="${portrait.height}"/></g></svg>`,
    ),
    { unlimited: true },
  )
    .png()
    .toBuffer();
}

/** Art on the logo's green, opaque: iOS rejects an app icon with an alpha channel. */
const onGreen = (art) => sharp(art).flatten({ background: GREEN }).png().toBuffer();

/** A tile cut out of square art by an SVG shape in a frame of 1, clear outside it. */
async function cut(art, size, shape) {
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1 1">${shape}</svg>`);
  const scaled = await sharp(art).resize(size, size, { kernel: 'lanczos3' }).ensureAlpha().png().toBuffer();
  return sharp(scaled).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
}

/** Hevalo as one shape a system can tint, `tone` grey: everything drawn but the whites of his eyes, which stay clear. */
async function shape(art, size, tone) {
  const { data, info } = await sharp(art).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const white = Math.min(1, Math.max(0, (Math.min(data[i], data[i + 1], data[i + 2]) - 222) / 24));
    data[i + 3] = Math.round(data[i + 3] * (1 - white));
    data[i] = data[i + 1] = data[i + 2] = tone;
  }
  const whole = await sharp(data, { raw: info }).png().toBuffer();
  return sharp(whole).resize(size, size, { kernel: 'lanczos3' }).png(PNG).toBuffer();
}

/** The continuous-corner tile a phone gives an app icon. */
const SQUIRCLE = (() => {
  const bend = (v) => (0.5 + 0.5 * Math.sign(v) * Math.abs(v) ** 0.4).toFixed(5);
  const points = Array.from({ length: 360 }, (_, i) => `${bend(Math.cos((i * Math.PI) / 180))},${bend(Math.sin((i * Math.PI) / 180))}`);
  return `<polygon points="${points.join(' ')}"/>`;
})();
const tile = (art, size) => cut(art, size, SQUIRCLE);

/** Square, at a size: what a platform wants for an icon it rounds itself. */
const square = (art, size) => sharp(art).resize(size, size, { kernel: 'lanczos3' }).png(PNG).toBuffer();

const icon = await onGreen(await leaning(ICON, 1024));

console.log('phone');
await write('mobile/assets/icon.png', await square(icon, 1024));
// the sign-in page's mark beside the name: square, the app rounds it to its own corner
await write('mobile/assets/logo-mark.png', await square(icon, 128));
await write('mobile/assets/favicon.png', await square(icon, 48));
// Google Play's store icon: 512 square as a full 32-bit picture, which its console asks for; the store rounds it
await write('docs/app-store/screenshots/play-icon.png', await sharp(await square(icon, 512)).ensureAlpha().png().toBuffer());
{
  // The splash opens on the icon itself, small enough that Android's round splash mask never reaches its corners. Its
  // corners are plain round ones, which the launch screen can draw again exactly.
  const plain = await cut(icon, Math.round(1024 * SPLASH_TILE), `<rect width="1" height="1" rx="${SPLASH_CORNER}"/>`);
  const splash = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: plain, gravity: 'centre' }])
    .png(PNG)
    .toBuffer();
  await write('mobile/assets/splash-icon.png', splash);
  // The launch screen's own Hevalo, who draws back out of that tile: more of his neck than the tile shows.
  const wide = Math.round(1024 * SPLASH_DEER);
  const deer = await leaning(ICON, 1024, wide, wide);
  const size = Math.round(480 * SPLASH_DEER);
  await write('mobile/assets/launch-deer.webp', await sharp(deer).resize(size, size, { kernel: 'lanczos3' }).webp({ ...WEBP, quality: 92 }).toBuffer());
}
{
  // an adaptive icon is masked to whatever shape the launcher likes: the green is its own layer (app.json), Hevalo the other
  const layer = await leaning(ANDROID, 1024);
  await write('mobile/assets/android-icon-foreground.png', await sharp(layer).resize(512, 512, { kernel: 'lanczos3' }).png(PNG).toBuffer());
  await write('mobile/assets/android-icon-monochrome.png', await shape(layer, 432, 0));
  // the mark beside a notification, white as Android asks
  await write('mobile/assets/notification-icon.png', await shape(await leaning(NOTICE, 1024), 96, 255));
}

console.log('web');
await write('web/public/logo.png', await sharp(await tile(icon, 512)).png(PNG).toBuffer());
// the header's mark is square: the page rounds it to its own corner
await write('web/public/logo-mark.png', await square(icon, 128));
await write('web/public/favicon.png', await sharp(await tile(icon, 64)).png(PNG).toBuffer());
await write('web/public/apple-touch-icon.png', await square(icon, 180));
// a link's preview: Hevalo leaning in from below, nothing else
await write('web/public/og.png', await sharp(await onGreen(await leaning(ICON, 630, 1200, 630, 285))).png(PNG).toBuffer());

console.log('admin');
for (const size of [96, 192, 288]) await write(`admin/public/brand/hevalo-${size}.webp`, await sharp(await tile(icon, size)).webp(WEBP).toBuffer());
await write('admin/public/brand/apple-touch-icon.png', await square(icon, 180));
for (const size of [192, 512]) await write(`admin/public/brand/icon-${size}.png`, await square(icon, size));
await write('admin/public/brand/icon-maskable-512.png', await square(await onGreen(await leaning(MASKABLE, 1024)), 512));
