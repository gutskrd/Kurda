/**
 * Hevalo's logo, everywhere it appears: the app icon and its Android layers, the splash, the website's marks and
 * social card, and the admin console's mark.
 *
 *   node scripts/generate-brand-marks.mjs
 *
 * The deer is Hevalo's portrait in scripts/brand/hevalo.png, cut from its white page with his edges unmixed from the
 * white, so no halo shows round him. His neck runs down out of every frame as it is drawn. He stands in a meadow
 * painted the way the store pictures' grass is (scripts/store-screenshots/grass.mjs): a warm fall of sun behind his
 * head, cool shade in the corners, and small clusters of white flowers beside him, so the script needs a headless
 * browser to paint in. The browser tab icons keep the apps' two accent greens (shared/src/themes.ts), since grass at
 * 16 to 48 pixels is only noise. `hevalo-without-pupils.png` is the same drawing for the admin mark, whose pupils the
 * page draws to follow the pointer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { paintField, paintFlowers } from './store-screenshots/grass.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRAND = path.join(ROOT, 'scripts', 'brand');

/** The bright green of the dark theme over the deep green of the light one, read from where the apps take them. */
const [BRIGHT, DEEP] = (() => {
  const themes = fs.readFileSync(path.join(ROOT, 'shared', 'src', 'themes.ts'), 'utf8');
  const accent = themes.slice(themes.indexOf('export const ACCENT'));
  const fill = (scheme) => new RegExp(`${scheme}:\\s*\\{\\s*fill:\\s*'(#[0-9A-Fa-f]{6})'`).exec(accent)?.[1];
  const greens = [fill('dark'), fill('light')];
  if (!greens[0] || !greens[1]) throw new Error('the accent greens were not found in shared/src/themes.ts');
  return greens;
})();

/**
 * How big the deer is, as his width ear to ear over the canvas, and where his antlers start, as a share of its height.
 * The Android layer keeps ears and antlers inside the 66dp circle every launcher shows; its masks cut his neck.
 * The admin mark's eyes (admin/src/brand/mark.css) are measured at ICON.
 */
const ICON = { span: 0.86, top: 0.08 };
const ANDROID = { span: 0.575, top: 0.275 };

/** How a shipped PNG is encoded: a palette costs nothing visible on painted art and saves most of the bytes. */
const PNG = { palette: true, quality: 95, effort: 10, compressionLevel: 9 };

const deer = path.join(BRAND, 'hevalo.png');
const deerNoPupils = path.join(BRAND, 'hevalo-without-pupils.png');

/**
 * The meadow at 1024 pixels square, with the deer as the icon places him: blades `u` times the store pictures' size,
 * the sun falling behind his head, shade lobes from out past the corners, and flower clusters beside him as
 * { x, y, n, spread, size }. `seed` fixes every stroke, so the logo is the same each time it is drawn.
 */
const MEADOW = {
  seed: 'icon-meadow-3',
  u: 1.45,
  sun: [0.5, 0.42],
  shade: [
    { x: -200, y: -140, w: 240, h: 180 }, { x: 980, y: -140, w: 240, h: 180 },
    { x: -240, y: 900, w: 240, h: 180 }, { x: 1000, y: 920, w: 240, h: 180 },
  ],
  blooms: [
    { x: 118, y: 862, n: 6, spread: 78, size: 33 }, { x: 52, y: 640, n: 2, spread: 26, size: 24 }, { x: 238, y: 985, n: 3, spread: 40, size: 27 },
    { x: 908, y: 858, n: 6, spread: 78, size: 33 }, { x: 975, y: 655, n: 2, spread: 26, size: 24 }, { x: 800, y: 990, n: 3, spread: 40, size: 27 },
    { x: 88, y: 150, n: 3, spread: 44, size: 22 }, { x: 945, y: 165, n: 3, spread: 44, size: 22 }, { x: 508, y: 52, n: 2, spread: 34, size: 19 },
  ],
};
/** Android's layer: the deer smaller, so the blades are too, and the flowers inside the circle every launcher shows. */
const ANDROID_MEADOW = {
  ...MEADOW,
  u: 0.97,
  blooms: [
    { x: 262, y: 712, n: 5, spread: 52, size: 22 }, { x: 232, y: 610, n: 2, spread: 18, size: 16 },
    { x: 762, y: 712, n: 5, spread: 52, size: 22 }, { x: 792, y: 610, n: 2, spread: 18, size: 16 },
    { x: 512, y: 208, n: 2, spread: 24, size: 14 },
  ],
};
/** The link preview's meadow, 1200 × 630, its blades in proportion to the deer there. */
const CARD_MEADOW = {
  ...MEADOW,
  u: 0.89,
  shade: MEADOW.shade.map((b) => ({ x: (b.x * 1200) / 1024, y: (b.y * 630) / 1024, w: b.w, h: b.h })),
  blooms: [
    { x: 200, y: 515, n: 6, spread: 60, size: 24 }, { x: 92, y: 365, n: 2, spread: 20, size: 18 }, { x: 255, y: 598, n: 3, spread: 30, size: 20 },
    { x: 1000, y: 515, n: 6, spread: 60, size: 24 }, { x: 1108, y: 365, n: 2, spread: 20, size: 18 }, { x: 945, y: 598, n: 3, spread: 30, size: 20 },
    { x: 110, y: 92, n: 3, spread: 34, size: 16 }, { x: 1090, y: 98, n: 3, spread: 34, size: 16 },
  ],
};

const kb = (f) => (fs.statSync(f).size / 1024).toFixed(0) + 'KB';
async function write(file, buffer) {
  const f = path.join(ROOT, ...file.split('/'));
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, buffer);
  console.log(`  ${file.padEnd(48)} ${kb(f).padStart(6)}`);
}

/** The green ground of the tab icons: bright above, deep below, a soft light where the face is. */
function field(width, height) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      '<defs>' +
      `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BRIGHT}"/><stop offset="1" stop-color="${DEEP}"/></linearGradient>` +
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

let browser = null;
/**
 * A meadow `width` × `height` painted in the browser. `under` is the placed deer, if he covers it whole: where he
 * stands, a little inside his outline, nothing shows, so no blade is painted there.
 */
async function meadow(width, height, look, under = null) {
  const holes = [];
  if (under) {
    const { data, info } = await sharp(under).extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
    const across = (y) => {
      let [a, b] = [-1, -1];
      for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 128) [a, b] = [a < 0 ? x : a, x];
      return a < 0 ? null : [a + 28, b - 28];
    };
    const top = Math.round(ICON.top * height);
    for (let y = top + 300; y + 32 < height; y += 32) {
      const [e0, e1] = [across(y), across(y + 32)];
      if (e0 && e1 && e0[1] > e0[0] && e1[1] > e1[0]) holes.push([[e0[0], y], [e0[1], y], [e1[1], y + 32], [e1[0], y + 32]]);
    }
  }
  const spec = {
    width, height, panel: width, ribbon: null, holes, u: look.u, seed: look.seed, masses: 0, heads: look.shade,
    fallAt: [[width * look.sun[0], height * look.sun[1]]], flowers: 0, petals: 2,
  };
  browser ??= await createRequire(import.meta.url)('playwright').chromium.launch();
  const tab = await browser.newPage({ viewport: { width, height } });
  const canvas = (id) => `<canvas id="${id}" width="${width}" height="${height}" style="position:absolute;left:0;top:0"></canvas>`;
  await tab.setContent(
    `<!doctype html><body style="margin:0"><div style="position:relative;width:${width}px;height:${height}px;overflow:hidden">` +
      `${canvas('g')}${canvas('o')}${canvas('f')}</div><script>const [g, o, f] = ['g', 'o', 'f'].map((id) => document.getElementById(id));` +
      `(${paintField})(g, o, ${JSON.stringify(spec)});(${paintFlowers})(f, [g, o], ${JSON.stringify(look.blooms)}, ${JSON.stringify(look.seed)});` +
      'window.painted = true;</script></body>',
    { waitUntil: 'load', timeout: 120000 },
  );
  await tab.waitForFunction('window.painted === true', null, { timeout: 120000 });
  const shot = await tab.screenshot({ clip: { x: 0, y: 0, width, height } });
  await tab.close();
  return shot;
}

/** The deer's soft shadow on the meadow, cast down and to the right, `reach` as the deer's width over 1024's icon. */
async function shadowOf(art, width, height, reach) {
  const alpha = await sharp(art).extractChannel('alpha').blur(20 * reach).linear(0.5, 0).toBuffer();
  const ink = await sharp({ create: { width, height, channels: 3, background: { r: 8, g: 30, b: 26 } } }).joinChannel(alpha).png().toBuffer();
  return { input: ink, left: Math.round(12 * reach), top: Math.round(22 * reach) };
}

/** The deer standing in the meadow, his shadow under him, `width` × `height`. */
async function inMeadow(ground, art, width, height, reach) {
  return sharp(ground).composite([await shadowOf(art, width, height, reach), { input: art }]).png().toBuffer();
}

/** The icon's art, square: the deer in the meadow, or on the green for a tab icon. */
let iconMeadow = null;
async function iconArt(size, source = deer, ground = 'meadow') {
  if (ground === 'green') {
    return sharp(field(size, size)).composite([{ input: await placed(source, size, size, ICON.span, ICON.top) }]).png().toBuffer();
  }
  const art = await placed(source, 1024, 1024, ICON.span, ICON.top);
  iconMeadow ??= await meadow(1024, 1024, MEADOW, await placed(deer, 1024, 1024, ICON.span, ICON.top));
  const square = await inMeadow(iconMeadow, art, 1024, 1024, 1);
  return size === 1024 ? square : sharp(square).resize(size, size, { kernel: 'lanczos3' }).png().toBuffer();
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

const icon = await iconArt(1024);

console.log('phone');
// iOS rejects an app icon with an alpha channel, and rounds the square itself
await write('mobile/assets/icon.png', await square(icon, 1024));
await write('mobile/assets/favicon.png', await square(await iconArt(1024, deer, 'green'), 48));
{
  // the splash opens on the icon itself, small enough that Android's round splash mask never reaches its corners
  const inner = Math.round(1024 * 0.46);
  const splash = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await tile(icon, inner), gravity: 'centre' }])
    .png(PNG)
    .toBuffer();
  await write('mobile/assets/splash-icon.png', splash);
}
// an adaptive icon is masked to whatever shape the launcher likes: the meadow is its own layer, the deer and his
// shadow the other
{
  const art = await placed(deer, 1024, 1024, ANDROID.span, ANDROID.top, 0.86);
  const layer = await sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([await shadowOf(art, 1024, 1024, ANDROID.span / ICON.span), { input: art }])
    .png()
    .toBuffer();
  await write('mobile/assets/android-icon-foreground.png', await sharp(layer).resize(512, 512, { kernel: 'lanczos3' }).png(PNG).toBuffer());
  const ground = await meadow(1024, 1024, ANDROID_MEADOW);
  await write('mobile/assets/android-icon-background.png', await sharp(ground).resize(512, 512, { kernel: 'lanczos3' }).png(PNG).toBuffer());
}
{
  // themed icons tint one shape: everything drawn becomes one colour, everything else stays clear
  const { data, info } = await sharp(await placed(deer, 432, 432, ANDROID.span, ANDROID.top, 0.86)).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = 0;
  await write('mobile/assets/android-icon-monochrome.png', await sharp(data, { raw: info }).png(PNG).toBuffer());
}

console.log('web');
await write('web/public/logo.png', await sharp(await tile(icon, 512)).png(PNG).toBuffer());
// the header's mark is square: the page rounds it to its own corner
await write('web/public/logo-mark.png', await square(icon, 128));
await write('web/public/favicon.png', await sharp(await tile(await iconArt(1024, deer, 'green'), 64)).png(PNG).toBuffer());
await write('web/public/apple-touch-icon.png', await square(icon, 180));
{
  // a link's preview: the deer rising from the bottom of the meadow, nothing else
  const art = await placed(deer, 1200, 630, ICON.span, ICON.top);
  const card = await sharp(await inMeadow(await meadow(1200, 630, CARD_MEADOW), art, 1200, 630, 630 / 1024))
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

await browser?.close();
