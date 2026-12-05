/**
 * The royal velvet's living round (shared/src/art/royal-loop.ts) as the files the apps lay over its still: each part is
 * drawn on the still's own grid (cosmetic-art/royal.mjs) and cropped to its box at a pixel a unit, as WebP with its
 * transparency.
 *
 *   node scripts/generate-royal-loop.mjs               write into web/public/cosmetics/royal-loops
 *   node scripts/generate-royal-loop.mjs --out <dir>   write the same tree under <dir>
 *   node scripts/generate-royal-loop.mjs --only <part> draw one part
 *
 * The same script writes the same files on every run, and shared/src/art/royal-loop.test.ts draws one again and holds
 * it to what is committed. The folder belongs to this script: a file in it that it did not write is removed.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';
import { royalEmblem, royalFlare, royalMote, royalSheen } from './cosmetic-art/royal.mjs';
import { bounds } from './cosmetic-art/stag.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
register();
const { ROYAL_LOOP, ROYAL_LOOP_FRAME, ROYAL_MOTES, ROYAL_SHEEN_NAMES, ROYAL_STARS, royalLoopKey } = await import(
  pathToFileURL(path.join(ROOT, 'shared/src/art/royal-loop.ts')).href
);

/** Where the parts go, and what each may weigh: the whole round stays a small part of the still it plays over. */
export const ROYAL_LOOP_DIR = 'web/public/cosmetics/royal-loops';
export const ROYAL_LOOP_BYTES = { sheen: 16 * 1024, spark: 6 * 1024 };

/**
 * The stars the round flares are where the still draws them: the stags are placed by the drawing, the round by its
 * numbers, so a redrawn emblem that moved them stops here rather than flaring beside them.
 */
function checkStars() {
  const drawn = royalEmblem().stars.map((o) => {
    const [x0, y0, x1, y1] = bounds([o]);
    return { at: [(x0 + x1) / 2, (y0 + y1) / 2], r: (y1 - y0) / 2 };
  });
  const named = [ROYAL_STARS.great, ROYAL_STARS.left, ROYAL_STARS.right];
  named.forEach((star, i) => {
    const d = drawn[i];
    const off = Math.max(Math.abs(d.at[0] - star.at[0]), Math.abs(d.at[1] - star.at[1]), Math.abs(d.r - star.r));
    if (off > 0.2) throw new Error(`the round's star ${i} is at ${star.at} r ${star.r}, the still's at ${d.at.map((v) => v.toFixed(1))} r ${d.r.toFixed(1)}`);
  });
}

/** A part's drawing on the still's grid. */
function drawing(name) {
  const sheen = ROYAL_SHEEN_NAMES.indexOf(name);
  if (sheen >= 0) return royalSheen(sheen / (ROYAL_SHEEN_NAMES.length - 1));
  const flare = { glint: ROYAL_STARS.great, glintLeft: ROYAL_STARS.left, glintRight: ROYAL_STARS.right }[name];
  const layer = ROYAL_LOOP.layers.find((l) => l.name === name);
  if (flare) return royalFlare(flare.at, layer.box[2] / 2 - 1);
  const mote = /^mote(\d+)$/.exec(name);
  if (mote) return royalMote(ROYAL_MOTES[Number(mote[1])].at, layer.box[2] / 2);
  throw new Error(`no drawing for the round's part ${name}`);
}

/** A part as its file: the drawing cropped to its box, one pixel a unit, within its budget. */
export async function renderPart(name) {
  const layer = ROYAL_LOOP.layers.find((l) => l.name === name);
  if (!layer) throw new Error(`the round has no part ${name}`);
  const [x, y, w, h] = layer.box;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${drawing(name)}</svg>`;
  const budget = name.startsWith('sheen') ? ROYAL_LOOP_BYTES.sheen : ROYAL_LOOP_BYTES.spark;
  const bytes = await sharp(Buffer.from(svg), { density: 72 }).webp({ quality: 88, alphaQuality: 90, effort: 6, smartSubsample: true }).toBuffer();
  if (bytes.length > budget) throw new Error(`${name}: ${bytes.length} bytes, over its ${budget}`);
  return bytes;
}

export async function renderAll(outRoot, { only = null, log = () => {} } = {}) {
  checkStars();
  if (ROYAL_LOOP_FRAME.w !== 1280 || ROYAL_LOOP_FRAME.h !== 720) throw new Error('the round is drawn on the still’s 1280 × 720 grid');
  const names = ROYAL_LOOP.layers.map((l) => l.name).filter((name) => !only || name === only);
  if (!names.length) throw new Error(`the round has no part ${only}`);
  const written = [];
  let total = 0;
  for (const name of names) {
    const file = `web/public/cosmetics/${royalLoopKey(name)}`;
    const bytes = await renderPart(name);
    const abs = path.join(outRoot, ...file.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, bytes);
    written.push(file);
    total += bytes.length;
    log(`  ${file.padEnd(64)} ${(bytes.length / 1024).toFixed(1).padStart(6)}KB`);
  }
  log(`  the round's parts: ${(total / 1024).toFixed(0)}KB in all`);
  if (!only) {
    const abs = path.join(outRoot, ...ROYAL_LOOP_DIR.split('/'));
    for (const f of fs.readdirSync(abs, { recursive: true })) {
      const file = `${ROYAL_LOOP_DIR}/${String(f).split(path.sep).join('/')}`;
      const full = path.join(abs, String(f));
      if (!fs.existsSync(full) || written.includes(file) || written.some((w) => w.startsWith(`${file}/`))) continue;
      fs.rmSync(full, { recursive: true });
      log(`  ${file.padEnd(64)} removed`);
    }
  }
  return written;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const out = args.includes('--out') ? path.resolve(args[args.indexOf('--out') + 1]) : ROOT;
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
  await renderAll(out, { only, log: console.log });
}
