/**
 * The window of the phone's letters screen, painted by code (scripts/garden-art/letter-view.js and bird-brush.js): the
 * view at each hour, the clouds that drift over it, and the brushwork laid over the pigeons on its sill. It runs in
 * Chromium, so Playwright's Chromium must be on the machine; every random choice comes from a fixed seed.
 *
 *   node scripts/generate-letter-view.mjs               write into the repo
 *   node scripts/generate-letter-view.mjs --only <re>   paint only the pictures whose name matches
 *   node scripts/generate-letter-view.mjs --out <dir>   write the pictures elsewhere, to look at them
 *
 * It writes WebP files to mobile/assets/letter-view/ and the phone's bundled files to mobile/src/letters/viewFiles.ts.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';
import { openPainter } from './garden-art/open-painter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const flag = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);
const only = flag('--only') ? new RegExp(flag('--only')) : null;
const OUT = flag('--out') ? resolve(flag('--out')) : join(ROOT, 'mobile', 'assets', 'letter-view');
register();
const { letterBirdSvg } = await import(pathToFileURL(join(ROOT, 'shared', 'src', 'art', 'letters.ts')).href);

const HOURS = ['day', 'dawn', 'dusk', 'night'];
const POSES = ['perched', 'happy', 'sleep', 'bob', 'peck-1', 'peck-2', 'peck', 'turn', 'front', 'hello'];
/** Drawn holding a letter too, which lies over the breast and is left unpainted. */
const HOLDING = ['perched', 'peck-1', 'peck-2', 'fly-up', 'fly-out', 'fly-down', 'fly-in', 'turn', 'front'];
const BROWN = 4;
const BRUSH = 360;

const { page, close } = await openPainter();
mkdirSync(OUT, { recursive: true });
let bytes = 0;
const names = [];
async function keep(name, paint, webp) {
  names.push(name);
  if (only && !only.test(name)) return;
  const url = await paint();
  const file = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ effort: 6, ...webp }).toBuffer();
  bytes += file.length;
  writeFileSync(join(OUT, `${name}.webp`), file);
}

for (const hour of HOURS) {
  for (const part of ['scene', 'clouds']) {
    await keep(
      part === 'scene' ? hour : `${hour}-clouds`,
      () =>
        page.evaluate(
          async ([hour, part]) => {
            const { env, grain } = await import('./painter.js');
            const { VIEW, paintView } = await import('./letter-view.js');
            env.scale = VIEW.scale;
            const c = document.createElement('canvas');
            c.width = VIEW.w * VIEW.scale;
            c.height = (part === 'clouds' ? VIEW.sky : VIEW.h) * VIEW.scale;
            const g = c.getContext('2d');
            g.scale(VIEW.scale, VIEW.scale);
            paintView(g, part, hour);
            g.setTransform(1, 0, 0, 1, 0, 0);
            if (part === 'scene') grain(g, c.width, c.height, 10, 6, 3);
            return c.toDataURL('image/png');
          },
          [hour, part],
        ),
      part === 'scene' ? { quality: 80 } : { quality: 74, alphaQuality: 80 },
    );
  }
}
for (const [turn, [pose, letter]] of [...POSES.map((p) => [p, false]), ...HOLDING.map((p) => [p, true])].entries()) {
  const svg = letterBirdSvg({ bird: BROWN, pose, letter, shadow: false, size: BRUSH });
  await keep(
    `brush-${pose}${letter ? '-letter' : ''}`,
    () => page.evaluate(async ([svg, size, seed]) => (await (await import('./bird-brush.js')).birdBrush(svg, size, seed)).toDataURL('image/png'), [svg, BRUSH, 40 + turn]),
    { quality: 70, alphaQuality: 76 },
  );
}
await close();

if (!flag('--out')) {
  const id = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());
  const list = (test) => names.filter(test);
  const brush = (n) => n.startsWith('brush-');
  writeFileSync(
    join(ROOT, 'mobile', 'src', 'letters', 'viewFiles.ts'),
    `// The pictures of the letters screen's window, bundled with the app; scripts/generate-letter-view.mjs writes this file.
import type { ImageSourcePropType } from 'react-native';
import type { TreeSky } from '@kurda/shared';
${names.map((n) => `import ${id(n)} from '../../assets/letter-view/${n}.webp';`).join('\n')}

/** The view at each hour, and the clouds that drift over its sky. */
export const VIEW_FILES: Record<TreeSky, { scene: ImageSourcePropType; clouds: ImageSourcePropType }> = {
${HOURS.map((h) => `  ${h}: { scene: ${h}, clouds: ${id(`${h}-clouds`)} },`).join('\n')}
};

/** The brushwork laid over a pigeon, by its pose, with \`-letter\` when it holds one. */
export const BRUSH_FILES: Readonly<Partial<Record<string, ImageSourcePropType>>> = {
${list(brush).map((n) => `  '${n.slice(6)}': ${id(n)},`).join('\n')}
};
`,
  );
}
console.log(`${only ? 'some' : names.length} pictures painted, ${(bytes / 1024).toFixed(0)} KB`);
