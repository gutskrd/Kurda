/**
 * The shop's backgrounds, icons and frames, every one of them drawn by code:
 * this file and the modules in scripts/cosmetic-art/.
 *
 *   node scripts/generate-cosmetic-art.mjs              write into the repo
 *   node scripts/generate-cosmetic-art.mjs --out <dir>  write the same tree under <dir>
 *
 * ── what it draws ─────────────────────────────────────────────────────────
 *
 * Backgrounds (1280×720 WebP, cosmetic-art/backgrounds.mjs): Kurdish places
 * and moments painted as scenes, with no people in them, each in a manner of
 * its own — a photograph, oils, an ink painting. Agirî through the pointed
 * arches of the palace of Ishak Pasha at a winter dawn, Sîpan over the lake,
 * the Delal bridge faint in the river mist behind reeds lit through at
 * daybreak, Hewlêr's citadel alone on a plain gone red, a lone tree lit by
 * the moon on stony ground under a red night with Amêdî's lamps on its cliff,
 * Newroz night at Akre with the torches climbing the mountain and the bonfire
 * in front, a village's lamps under a silver moon in oils, lambs in a
 * walnut's shade on the summer pastures in watercolour and lupins in the blue
 * fog of the dusk there, the mist over the Zagros set down in ink with a
 * spray of almond blossom, a nebula over the mountains, a wood of Judas trees
 * in flower, a spring wood with the sun coming through in shafts, tulips and
 * red scrub in the fog, wild asters under pines in the mist, a stag drinking
 * at a golden lake and another grazing in a moonlit wood, Hevalo in a violet
 * one, and Newroz's colours in flower. Each is laid up from layers: trees
 * grown branch by branch, grass, reeds, flowers, fog and cloud, a bonfire
 * (cosmetic-art/nature.mjs), ridges (landscape.mjs), the landmarks
 * (places.mjs), the deer and the lambs (figures.mjs). The compositor
 * (render.mjs) paints the mountains and the hills from a relief — great
 * ridges and the gullies scoring them lit by the sun and snow lying down
 * them, grass streaked over rolling ground, stony ground boulder by boulder —
 * and paints by hand what would read as cut out if it were filled flat
 * (marks.mjs): foliage leaf by leaf, ground cover plant by plant, a nebula's
 * gas and its stars, oil paint on canvas, ink washed onto wet paper. It puts
 * the layers together the way a camera sees a place: softened and hazed by
 * distance, light breaking through the gaps in shafts, water holding what
 * stands over it, a glow round what is bright and the soft bloom and streaks
 * of a lens, a film's grade and grain. And seven Kurdish carpets, laid out
 * knot by knot the way the weavers of Bijar and Senneh lay theirs out — a
 * field of the Herati under a stepped medallion with its pendants, a quarter
 * of it in each corner, a border of palmettes on a vine — each in its own
 * dyes, their pile knotted by the compositor (rugs.mjs, marks.mjs `pile`),
 * lying on old boards in a shaft of window light with the dust turning in it.
 *
 * Icons (512×512 PNG, cosmetic-art/icons.mjs): Kurdish things painted as
 * still lifes — a ripe pomegranate, a glass of tea on its saucer, a seal
 * of red wax with the flag's sun pressed into it, a tembûr, a sheaf of wheat
 * tied with a bow, a white dove carrying a letter, the Newroz fire — painted
 * by hand rather than modelled, their light and shadow laid on as a painter
 * lays them and brushed over (cosmetic-art/brush.mjs), a dark line drawn
 * round each as round a cut-out; the tea glass is the gift's own drawing
 * (shared gift-art), so it is one glass wherever it appears; and one drawn
 * in coloured pencil under a soft pencil line, a fawn standing and looking at us,
 * and cut out of the dark, so that each lies over a profile picture with
 * nothing round it but its own light (cosmetic-art/still.mjs).
 * Frames (512×512 PNG, cosmetic-art/frames.mjs): rings to wear round a
 * profile picture, drawn the same way — tulips, wheat, a kilim band, the
 * sun's rays, the night sky, the Newroz fire; wreaths of spring flowers; a
 * fawn, a sleeping fox, a snake, wings; stars, northern lights, a clock's
 * numerals, glowing signs, black scrollwork; an inlaid band, gilt leaves, a
 * sight's cross, a photograph; thorns, smoke, an eclipse —
 * each with its middle left for the face.
 * The royal set (cosmetic-art/royal.mjs), worn by Hevalo+ members and never
 * sold: a gold ring with a crown at its head, set with the flag's colours, and
 * royal velvet where two winged stags, traced from the owner's reference
 * (cosmetic-art/stag.mjs), leap toward a star in gold leaf — a frame and a
 * background like the others, in files named plus-*.
 * Stickers (512×512 WebP, here): the suns, a Kurdistan flag badge, the Hevalo
 * deer and a few words in a badge.
 *
 * Every piece has a Kurdish and an English name. The shop catalogue
 * (`api/content/cosmetics.json`) prices them; the names there must match the
 * ones here, which api/src/cosmetics/catalogue.test.ts checks; art.test.ts
 * checks that what is committed is what this draws.
 *
 * ── why nothing is read from disk ───────────────────────────────────────────
 *
 * Shapes are SVG strings with every number rounded to two decimals, and
 * every random choice comes from a generator seeded with the piece's name, so
 * the same script writes the same SVG on every machine and sharp turns it into
 * the same pixels; the compositor's work on them is plain arithmetic, the same
 * everywhere too. Pieces are drawn on worker threads, one per core, and as each
 * is seeded by its own name, which thread draws it changes nothing. The test
 * regenerates everything into a temporary folder and compares it with what is
 * committed: what ships is what this draws.
 *
 * ── what it owns ──────────────────────────────────────────────────────────
 *
 * `web/public/cosmetics/backgrounds`, `web/public/cosmetics/icons` and
 * `web/public/cosmetics/frames` belong to this script whole: a file in them
 * that it did not write is removed when it runs against the repo.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import sharp from 'sharp';
import { random, seedOf } from './cosmetic-art/kit.mjs';
import { BACKGROUNDS } from './cosmetic-art/backgrounds.mjs';
import { renderScene } from './cosmetic-art/render.mjs';
import { FRAMES } from './cosmetic-art/frames.mjs';
import { ICONS } from './cosmetic-art/icons.mjs';
import { ROYAL_BACKGROUNDS, ROYAL_FRAMES } from './cosmetic-art/royal.mjs';
import { renderStill } from './cosmetic-art/still.mjs';

export { BACKGROUNDS, FRAMES, ICONS, ROYAL_BACKGROUNDS, ROYAL_FRAMES };

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ──────────────────────────────────────────────────────────── backgrounds

export const BG = { width: 1280, height: 720, maxBytes: 120 * 1024 };

// ───────────────────────────────────────────────────────────────── icons

export const ICON = { size: 512, maxBytes: 80 * 1024 };

/** An icon's still life: its surfaces, shadows, light and paint (each an SVG of the whole square), in order. */
export function iconStill(piece) {
  return piece.still(random(seedOf(piece.key)));
}

/** The still life written out as text — the same text on every machine. */
export function iconSvg(piece) {
  return JSON.stringify(iconStill(piece));
}

/**
 * An icon, painted (cosmetic-art/still.mjs) and written as a PNG of at most
 * 256 colours and its transparency, lightly dithered: as many colours as fit
 * the size budget.
 */
export async function renderIcon(piece) {
  const px = await renderStill(iconStill(piece), seedOf(`${piece.key}:grain`));
  for (const colours of [256, 192, 128, 96]) {
    const buf = await sharp(px, { raw: { width: ICON.size, height: ICON.size, channels: 4 } })
      .png({ palette: true, quality: 100, colours, effort: 10, compressionLevel: 9, dither: 0.6 })
      .toBuffer();
    if (buf.length <= ICON.maxBytes) return buf;
  }
  throw new Error(`${piece.key}: cannot fit under ${ICON.maxBytes} bytes`);
}

export const iconFile = (piece, i) => `web/public/cosmetics/icons/made-${String(i + 1).padStart(2, '0')}-${piece.key}.png`;

// ─────────────────────────────────────────────────────────────── frames

/** A frame's still life, as an icon's is. */
export function frameStill(piece) {
  return piece.still(random(seedOf(`frame:${piece.key}`)));
}

/** The still life written out as text — the same text on every machine. */
export function frameSvg(piece) {
  return JSON.stringify(frameStill(piece));
}

/** A frame, painted and written as an icon is: a PNG with its transparency, within the same budget. */
export async function renderFrame(piece) {
  const px = await renderStill(frameStill(piece), seedOf(`frame:${piece.key}:grain`));
  for (const colours of [256, 192, 128, 96]) {
    const buf = await sharp(px, { raw: { width: ICON.size, height: ICON.size, channels: 4 } })
      .png({ palette: true, quality: 100, colours, effort: 10, compressionLevel: 9, dither: 0.6 })
      .toBuffer();
    if (buf.length <= FRAME_MAX_BYTES) return buf;
  }
  throw new Error(`frame ${piece.key}: cannot fit under ${FRAME_MAX_BYTES} bytes`);
}

/** A frame is a ring with a great deal of edge to it, so it is allowed more than an icon is. */
export const FRAME_MAX_BYTES = 120 * 1024;

export const frameFile = (piece, i) => `web/public/cosmetics/frames/made-${String(i + 1).padStart(2, '0')}-${piece.key}.png`;

// ─────────────────────────────────────────────────────────── the royal set

/** The members' pieces are named for what they are rather than numbered, as they are not in the shop's order. */
export const royalFrameFile = (piece) => `web/public/cosmetics/frames/plus-${piece.key}.png`;
export const royalBackgroundFile = (piece) => `web/public/cosmetics/backgrounds/plus-${piece.key}.webp`;

/** Folders nothing but this script writes into. */
export const OWNED_DIRS = ['web/public/cosmetics/backgrounds', 'web/public/cosmetics/icons', 'web/public/cosmetics/frames'];

// ─────────────────────────────────────────────────────────────── rendering

/** WebP at the best quality that fits the budget. */
async function webpWithin(raw, info, maxBytes, { alpha = false, start = 92 } = {}) {
  for (let q = start; q >= 60; q -= 4) {
    const buf = await sharp(raw, { raw: info })
      .webp({ quality: q, alphaQuality: alpha ? 90 : 100, effort: 6, smartSubsample: true })
      .toBuffer();
    if (buf.length <= maxBytes) return buf;
  }
  throw new Error(`cannot fit under ${maxBytes} bytes`);
}

/** A background's scene: its layers (each an SVG of the whole canvas) and effects, in order. */
export function backgroundScene(piece) {
  return piece.scene(random(seedOf(piece.key)));
}

/** The scene written out as text — the same text on every machine. */
export function backgroundSvg(piece) {
  return JSON.stringify(backgroundScene(piece));
}

/** A background, rendered by the compositor (cosmetic-art/render.mjs) and fitted under the size budget. */
export async function renderBackground(piece) {
  const rgb = await renderScene({ w: BG.width, h: BG.height, ...backgroundScene(piece), seed: seedOf(`${piece.key}:grain`) });
  return webpWithin(rgb, { width: BG.width, height: BG.height, channels: 3 }, BG.maxBytes);
}

/** Where each background is written, relative to the repo root. */
export const backgroundFile = (piece, i) => `web/public/cosmetics/backgrounds/made-${String(i + 1).padStart(2, '0')}-${piece.key}.webp`;

// ─────────────────────────────────────────────────────────────── main

function parseArgs(argv) {
  const i = argv.indexOf('--out');
  return { out: i >= 0 ? path.resolve(argv[i + 1]) : ROOT, only: argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : null };
}

// ───────────────────────────────────────────────────────────── on every core

/** How each kind of piece is drawn, by its place in its list. */
const DRAW = {
  background: (i) => renderBackground(BACKGROUNDS[i]),
  icon: (i) => renderIcon(ICONS[i]),
  frame: (i) => renderFrame(FRAMES[i]),
  royalBackground: (i) => renderBackground(ROYAL_BACKGROUNDS[i]),
  royalFrame: (i) => renderFrame(ROYAL_FRAMES[i]),
};

/**
 * Draws `jobs` ({ kind, i }) on worker threads, one per core up to eight, each
 * of which loads this script and draws what it is handed; the backgrounds take
 * seconds apiece, the compositor being plain JavaScript. Every piece is seeded
 * by its own name, so which thread draws it, and when, changes nothing in what
 * comes out. Resolves to the files' bytes, in the order of `jobs`.
 */
function drawAll(jobs) {
  if (!jobs.length) return Promise.resolve([]);
  const out = new Array(jobs.length);
  let next = 0;
  let failed = null;
  const threads = Math.min(os.availableParallelism(), jobs.length, 8);
  const crew = Array.from({ length: threads }, () => new Promise((resolve, reject) => {
    // plain Node: none of the flags this process was started with (a test runner's, an -e's)
    const worker = new Worker(new URL(import.meta.url), { workerData: { draws: true }, execArgv: [] });
    let stopped = false;
    const stop = (err) => {
      stopped = true;
      if (err) failed ??= err;
      worker.terminate().then(() => (err ? reject(err) : resolve()), reject);
    };
    const hand = () => {
      if (failed || next >= jobs.length) return stop(null);
      const at = next++;
      worker.postMessage({ at, kind: jobs[at].kind, i: jobs[at].i });
    };
    worker.on('message', ({ at, bytes, error }) => {
      if (error) return stop(new Error(`drawing ${jobs[at].file}: ${error}`));
      out[at] = Buffer.from(bytes);
      hand();
    });
    worker.on('error', (err) => stop(err));
    worker.on('exit', (code) => {
      if (!stopped) stop(new Error(`a drawing thread stopped (exit code ${code})`));
    });
    hand();
  }));
  return Promise.all(crew).then(() => out);
}

if (!isMainThread && workerData?.draws) {
  parentPort.on('message', async ({ at, kind, i }) => {
    try {
      parentPort.postMessage({ at, bytes: await DRAW[kind](i) });
    } catch (err) {
      parentPort.postMessage({ at, error: err?.stack ?? String(err) });
    }
  });
}

export async function renderAll(outRoot, { only = null, log = () => {} } = {}) {
  const wanted = (name) => !only || name.includes(only);
  const jobs = [
    ...BACKGROUNDS.map((piece, i) => ({ kind: 'background', i, name: piece.key, file: backgroundFile(piece, i) })),
    ...ICONS.map((piece, i) => ({ kind: 'icon', i, name: piece.key, file: iconFile(piece, i) })),
    ...FRAMES.map((piece, i) => ({ kind: 'frame', i, name: `frame-${piece.key}`, file: frameFile(piece, i) })),
    ...ROYAL_BACKGROUNDS.map((piece, i) => ({ kind: 'royalBackground', i, name: `plus-${piece.key}`, file: royalBackgroundFile(piece) })),
    ...ROYAL_FRAMES.map((piece, i) => ({ kind: 'royalFrame', i, name: `frame-plus-${piece.key}`, file: royalFrameFile(piece) })),
  ].filter((job) => wanted(job.name));
  const files = await drawAll(jobs);
  const written = [];
  jobs.forEach((job, k) => {
    const f = path.join(outRoot, ...job.file.split('/'));
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, files[k]);
    written.push(job.file);
    log(`  ${job.file.padEnd(64)} ${(files[k].length / 1024).toFixed(0).padStart(4)}KB`);
  });
  // the folders are this script's: whatever it did not just write goes, except the legends' own covers and the postcards'
  // backgrounds (backgrounds/story-<key>.webp, backgrounds/card-<key>.webp), which story-covers.mjs and
  // postcard-backgrounds.mjs in scripts/cosmetic-art paint into the same folder
  if (!only) {
    for (const dir of OWNED_DIRS) {
      const abs = path.join(outRoot, ...dir.split('/'));
      for (const f of fs.readdirSync(abs)) {
        const rel = `${dir}/${f}`;
        if (written.includes(rel) || /^web\/public\/cosmetics\/backgrounds\/(story|card)-/.test(rel)) continue;
        fs.rmSync(path.join(abs, f), { recursive: true });
        log(`  ${rel.padEnd(64)} removed`);
      }
    }
  }
  return written;
}

if (isMainThread && process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { out, only } = parseArgs(process.argv.slice(2));
  await renderAll(out, { only, log: console.log });
}
