/**
 * The pictures Kevok's flight is laid with, all made by code and kept as pictures, because making them takes a minute and
 * they come out the same each time: the valley's floor painted on a canvas (scripts/flight-art/floor.ts), far mountains worn
 * by water, trees grown leaf by leaf, clouds the light was followed through, and the grain of rock and earth. Only the floor's
 * picture holds colours; the others hold how each point takes the light, and the flight lights them for the hour. Two more are
 * drawn from these by the flight itself, for a phone that cannot draw it in the round (scripts/flight-art/still.ts).
 * The floor and those two are painted by a browser, so Playwright's Chromium must be on the machine.
 *
 *   node scripts/generate-flight-land.mjs                     writes web/src/games/flight/engine/pictures/*.webp
 *   node scripts/generate-flight-land.mjs --only land,trees   only these
 *   node scripts/generate-flight-land.mjs --out <dir>         writes them there instead
 *
 * The app carries the pictures inside Kevok's page: run mobile/scripts/generate-flight-page.mjs after it.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { build } from 'esbuild';
import sharp from 'sharp';

const HERE = fileURLToPath(import.meta.url);
const ROOT = join(dirname(HERE), '..');
const ART = join(ROOT, 'scripts', 'flight-art');
/** Pixels to a unit of the valley's floor: as tall as the largest picture every phone's pen can hold. */
const SHARP = 4;
/** What makes each picture, and how closely it is kept. */
const MADE = {
  land: { quality: 60, smartSubsample: true },
  ranges: { from: 'paintRanges', quality: 86 },
  detail: { from: 'paintDetail', quality: 78 },
  trees: { from: 'paintTrees', quality: 72 },
  clouds: { from: 'paintClouds', quality: 74 },
};
/** What is drawn from those by the flight's own engine. */
const TAKEN = {
  valley: { call: 'art.valley(sources, 1.7)', quality: 74, smartSubsample: true },
  cast: { call: 'art.cast()', quality: 62, smartSubsample: true },
};

async function painted(entry, call, sources = {}) {
  const { outputFiles } = await build({ entryPoints: [join(ART, entry)], bundle: true, write: false, format: 'iife', globalName: 'art', loader: { '.webp': 'empty' } });
  const browser = await createRequire(import.meta.url)('playwright').chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<!doctype html><body></body>');
  await page.addScriptTag({ content: outputFiles[0].text });
  await page.evaluate((all) => Object.assign(window, { sources: all }), sources);
  const made = await page.evaluate(call);
  await browser.close();
  return sharp(Buffer.from(made.split(',')[1], 'base64'));
}
async function reckoned(name) {
  const { outputFiles } = await build({ entryPoints: [join(ART, `${name}.ts`)], bundle: true, write: false, format: 'esm' });
  const art = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
  const { width, height, data } = art[MADE[name].from]();
  return sharp(data, { raw: { width, height, channels: 4 } });
}

if (isMainThread) {
  const flag = (name) => {
    const i = process.argv.indexOf(name);
    return i >= 0 ? process.argv[i + 1] : null;
  };
  const out = flag('--out') ?? join(ROOT, 'web', 'src', 'games', 'flight', 'engine', 'pictures');
  mkdirSync(out, { recursive: true });
  const names = flag('--only')?.split(',') ?? [...Object.keys(MADE), ...Object.keys(TAKEN)];
  const all = (some) => Promise.all(some.map((name) => new Promise((done, failed) => new Worker(HERE, { workerData: { name, out } }).on('message', (line) => console.log(line)).on('error', failed).on('exit', done))));
  await all(names.filter((name) => MADE[name]));
  await all(names.filter((name) => TAKEN[name]));
} else {
  const { name, out } = workerData;
  const { from: _from, call, ...kept } = MADE[name] ?? TAKEN[name];
  const laid = () => Object.fromEntries(Object.keys(MADE).map((of) => [of, `data:image/webp;base64,${readFileSync(join(out, `${of}.webp`)).toString('base64')}`]));
  const picture = name === 'land' ? await painted('floor.ts', `art.buildFloor(${SHARP}).toDataURL('image/png')`) : call ? await painted('still.ts', call, laid()) : await reckoned(name);
  const { width, height, size } = await picture.webp({ alphaQuality: 80, effort: 6, exact: true, ...kept }).toFile(join(out, `${name}.webp`));
  parentPort.postMessage(`${name}.webp, ${width} by ${height}, ${Math.round(size / 1024)} KB`);
}
