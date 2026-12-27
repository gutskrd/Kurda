/**
 * The backgrounds of a chat (shared/src/chat-backgrounds.ts): the shop's own, made as tall as a phone. The postcards are
 * painted anew by scripts/garden-art/chat-grounds.js, on a 2D canvas in Chromium as the garden's painters do. The carpets
 * are laid upright, the light on them still falling from the top left. The scenes are cut round what they are about, and
 * one with open sky stands at the foot of the screen with its sky going on over it.
 *
 *   node scripts/generate-chat-grounds.mjs [--only <re>] [--out <dir>]
 *
 * It writes web/public/cosmetics/chat/<look>.webp, and a small one of each for choosing from in small/.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { random } from './cosmetic-art/kit.mjs';
import { openPainter } from './garden-art/open-painter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const flag = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const only = flag('--only') ? new RegExp(flag('--only')) : null;
const out = flag('--out') ?? join(ROOT, 'web', 'public', 'cosmetics', 'chat');
const SHOP = join(ROOT, 'web', 'public', 'cosmetics', 'backgrounds');

const TALL = { width: 840, height: 1820 };
const SMALL = { width: 208, height: 288 };
const WIDE = { width: 1280, height: 720 };

/**
 * How each scene is cut: `cx` is the middle of what is kept, in the wide picture's pixels. One with `k` is drawn that many
 * times as large and stands at the foot; its sky goes on from the picture's top `sky` pixels, which hold nothing but sky:
 * the colours of its edge drawn up, and where there are stars, strokes or a grain (`crisp`) with those laid over them
 * again, each time from another part of the sky, or of what is `clear` in it from side to side. A sky of `clouds` is
 * mirrored and drawn out softly. One without fills the height.
 */
const SCENES = {
  'made-hevalo': { cx: 750 },
  'made-seva-zozanan': { cx: 650, k: 1.9, sky: 40 },
  'made-ezmane-sterkan': { cx: 770, k: 1.9, sky: 238, crisp: true },
  'made-heyva-zivin': { cx: 800, k: 1.9, sky: 120, crisp: true },
  'made-berfa-ciyayan': { cx: 640 },
  'made-gola-sin': { cx: 697, k: 1.9, sky: 90 },
  'made-ronahiya-bakur': { cx: 800, k: 1.9, sky: 70, crisp: true },
  'made-bin-erxewanan': { cx: 610 },
  'made-berbang': { cx: 520, k: 1.9, sky: 90, crisp: true },
  'made-mija-gulan': { cx: 760 },
  'made-evara-zerin': { cx: 418, k: 1.9, sky: 40 },
  'made-agire-newroze': { cx: 850, k: 1.9, sky: 88, crisp: true, clear: [0, 545] },
  'made-evara-sor': { cx: 610, k: 1.9, sky: 120, clouds: true },
  'made-seva-sor': { cx: 600, k: 1.9, sky: 120, crisp: true },
  'made-lalezar': { cx: 690, k: 1.9, sky: 80 },
  'made-zozan': { cx: 462 },
  'made-bihar': { cx: 420 },
  'made-daristana-seve': { cx: 672 },
  'made-mij': { cx: 560 },
  'made-newroz': { cx: 400, k: 1.9, sky: 40 },
  'story-dimdim': { cx: 800, k: 1.9, sky: 200, clouds: true },
  'story-kawa': { cx: 430, k: 1.6, sky: 90, crisp: true, clear: [0, 940] },
  'story-mem-u-zin': { cx: 655, k: 1.7, sky: 130, crisp: true },
  'story-sahmaran': { cx: 620, k: 1.7, sky: 16 },
  'story-siyabend': { cx: 880, k: 1.9, sky: 90 },
  'plus-qedife': { cx: 640 },
};

const sold = readdirSync(SHOP);
/** The shop's own picture of a look: its files carry a number the look does not. */
const wide = (look) => join(SHOP, sold.find((file) => file.replace(/^made-\d+-/, 'made-') === `${look}.webp`));

const wanted = (look) => !only || only.test(look);
const keep = async (look, picture) => {
  const big = await sharp(picture).webp({ quality: 80, effort: 6 }).toBuffer();
  writeFileSync(join(out, `${look}.webp`), big);
  writeFileSync(join(out, 'small', `${look}.webp`), await sharp(picture).resize({ ...SMALL, position: SCENES[look]?.k || look.startsWith('card-') ? 'bottom' : 'centre' }).webp({ quality: 76, effort: 6 }).toBuffer());
  console.log(`${look} ${(big.length / 1024).toFixed(0)} KB`);
};

/** How far, in pixels, a scene and the sky over it go softly into each other, so that no line shows where they meet. */
const MELT = 90;

/** The sky over a scene: `height` tall, from the strip of `sky` pixels at the top of its picture. */
async function skyOver(look, left, height) {
  const { k, sky, crisp, clouds, clear = [0, WIDE.width] } = SCENES[look];
  const width = Math.round(TALL.width / k);
  const strip = Math.min(Math.round(sky * k), height);
  if (clouds) {
    const up = await sharp(await sharp(wide(look)).extract({ left, top: 0, width, height: sky }).resize(TALL.width, strip, { fit: 'fill' }).png().toBuffer()).flip().png().toBuffer();
    const drawn = await sharp(await sharp(up).resize(TALL.width, height - MELT, { fit: 'fill', kernel: 'cubic' }).png().toBuffer()).blur(30).png().toBuffer();
    return sharp(drawn).extend({ bottom: MELT, extendWith: 'mirror' }).png().toBuffer();
  }
  const across = Math.round(WIDE.width * k);
  const whole = sharp(await sharp(wide(look)).extract({ left: 0, top: 0, width: WIDE.width, height: sky }).resize(across, strip, { fit: 'fill' }).removeAlpha().png().toBuffer());
  const sharpest = await whole.clone().raw().toBuffer();
  const soft = await whole.clone().blur(36).raw().toBuffer();

  // The colours along the picture's top edge go over into its darker ones as the sky rises, so that it grows no lighter again.
  const edge = new Float32Array(TALL.width * 3);
  const start = Math.round(left * k);
  for (let x = 0; x < TALL.width; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let y = 0; y < 4; y++) sum += soft[(Math.min(across - 1, start + x) + across * y) * 3 + c];
      edge[x * 3 + c] = sum / 4;
    }
  }
  const byLight = Array.from({ length: TALL.width }, (_, x) => x).sort((a, b) => edge[a * 3] + edge[a * 3 + 1] + edge[a * 3 + 2] - (edge[b * 3] + edge[b * 3 + 1] + edge[b * 3 + 2]));
  const darker = byLight.slice(0, Math.round(TALL.width / 4));
  const high = [0, 1, 2].map((c) => darker.reduce((sum, x) => sum + edge[x * 3 + c], 0) / darker.length);
  const drawn = new Float32Array(TALL.width * height * 3);
  for (let y = 0; y < height; y++) {
    const t = Math.min(1, ((height - y) / height) * 1.5);
    const far = t * t * (3 - 2 * t);
    for (let x = 0; x < TALL.width; x++) for (let c = 0; c < 3; c++) drawn[(y * TALL.width + x) * 3 + c] = edge[x * 3 + c] * (1 - far) + high[c] * far;
  }

  // What is finer than those colours, a strip at a time from the foot up, turned over at random and each over the end of the last.
  const over = Math.round(strip * 0.4);
  const rnd = random(look.length * 977 + look.charCodeAt(6));
  for (let foot = height; crisp && foot > -over; foot -= strip - over) {
    const from = Math.floor(clear[0] * k + rnd() * ((clear[1] - clear[0]) * k - TALL.width));
    const flipX = rnd() < 0.5;
    const flipY = rnd() < 0.5;
    for (let row = 0; row < strip; row++) {
      const y = foot - strip + row;
      if (y < 0 || y >= height) continue;
      // The two shares of an overlap are such that a grain stays as strong as it was.
      const share = Math.min(1, (row + 0.5) / over, foot === height ? 1 : (strip - row - 0.5) / over);
      const weight = Math.sin((share * Math.PI) / 2);
      const at = (flipY ? strip - 1 - row : row) * across;
      for (let x = 0; x < TALL.width; x++) {
        const source = (at + from + (flipX ? TALL.width - 1 - x : x)) * 3;
        for (let c = 0; c < 3; c++) drawn[(y * TALL.width + x) * 3 + c] += (sharpest[source + c] - soft[source + c]) * weight;
      }
    }
  }
  return sharp(Buffer.from(Uint8ClampedArray.from(drawn)), { raw: { width: TALL.width, height, channels: 3 } }).png().toBuffer();
}

async function tall(look) {
  const { cx, k = TALL.height / WIDE.height } = SCENES[look];
  const width = Math.round(TALL.width / k);
  const height = Math.round(WIDE.height * k);
  const left = Math.round(cx - width / 2);
  const place = await sharp(wide(look)).extract({ left, top: 0, width, height: WIDE.height }).resize(TALL.width, height, { fit: 'fill' }).png().toBuffer();
  const over = TALL.height - height;
  if (over <= 0) return place;
  const above = await skyOver(look, left, over + MELT);
  const faded = await sharp(place)
    .ensureAlpha()
    .composite([{ input: Buffer.from(`<svg width="${TALL.width}" height="${height}"><linearGradient id="m" x2="0" y2="1"><stop stop-opacity="0"/><stop offset="${MELT / height}"/></linearGradient><path fill="url(#m)" d="M0 0h${TALL.width}v${height}H0z"/></svg>`), blend: 'dest-in' }])
    .png()
    .toBuffer();
  return sharp({ create: { ...TALL, channels: 3, background: '#000000' } })
    .composite([{ input: above, left: 0, top: 0 }, { input: faded, left: 0, top: over }])
    .png()
    .toBuffer();
}

mkdirSync(join(out, 'small'), { recursive: true });
for (const look of Object.keys(SCENES).filter(wanted)) await keep(look, await tall(look));
for (const look of sold.filter((file) => file.includes('-kilima-')).map((file) => file.replace(/^made-\d+-(.*)\.webp$/, 'made-$1'))) {
  // Turned a quarter and mirrored: its length down the screen, its lit corner where it was.
  if (wanted(look)) await keep(look, await sharp(await sharp(wide(look)).rotate(90).png().toBuffer()).flop().png().toBuffer());
}

const { page, close } = await openPainter();
const cards = await page.evaluate(async () => Object.keys((await import('./chat-grounds.js')).CHAT_GROUNDS));
for (const [turn, look] of cards.entries()) {
  if (!wanted(look)) continue;
  const url = await page.evaluate(
    async ([ground, seed]) => {
      const { env, grain } = await import('./painter.js');
      const { TALL: size, CHAT_GROUNDS } = await import('./chat-grounds.js');
      env.scale = size.scale;
      const c = document.createElement('canvas');
      c.width = size.w * size.scale;
      c.height = size.h * size.scale;
      const g = c.getContext('2d');
      g.scale(size.scale, size.scale);
      CHAT_GROUNDS[ground](g);
      g.setTransform(1, 0, 0, 1, 0, 0);
      grain(g, c.width, c.height, seed, 4, 3);
      return c.toDataURL('image/png');
    },
    [look, 40 + turn],
  );
  await keep(look, Buffer.from(url.split(',')[1], 'base64'));
}
await close();
