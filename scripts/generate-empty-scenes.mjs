/**
 * The scenes an empty page shows, painted by code (garden-art/empties.js) and cut into the parts that move.
 *
 *   node scripts/generate-empty-scenes.mjs                paint every scene
 *   node scripts/generate-empty-scenes.mjs --only <re>    paint only the scenes whose name matches, and keep the rest
 *
 * It writes the parts to mobile/assets/empty/, where each lies in its scene to shared/src/art/empty-boxes.ts, and the
 * phone's bundled files to mobile/src/theme/emptyFiles.ts. Playwright's Chromium must be on the machine.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { register } from 'tsx/esm/api';
import { openPainter } from './garden-art/open-painter.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = join(ROOT, 'mobile', 'assets', 'empty');
const BOXES = join(ROOT, 'shared', 'src', 'art', 'empty-boxes.ts');
const flag = process.argv.indexOf('--only');
const only = flag >= 0 ? new RegExp(process.argv[flag + 1]) : null;
/** Pixels per unit: a scene is drawn about 200 points wide, on screens of up to three pixels a point. */
const SCALE = 4;

register();
const { page, close } = await openPainter();
const names = await page.evaluate(async () => {
  const { EMPTY_PICTURES } = await import('./empties.js');
  return Object.entries(EMPTY_PICTURES).map(([scene, parts]) => [scene, Object.keys(parts)]);
});
const kept = only ? (await import(pathToFileURL(BOXES).href)).EMPTY_BOXES : {};
mkdirSync(FILES, { recursive: true });
const boxes = {};
let bytes = 0;
for (const [scene, parts] of names) {
  if (only && !only.test(scene)) {
    if (kept[scene]) boxes[scene] = kept[scene];
    continue;
  }
  boxes[scene] = {};
  for (const file of readdirSync(FILES)) if (file.startsWith(`${scene}-`)) rmSync(join(FILES, file));
  for (const part of parts) {
    const { url, box } = await page.evaluate(async ([s, p, k]) => (await import('./empties.js')).paintPart(s, p, k), [scene, part, SCALE]);
    const file = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: 82, alphaQuality: 88, effort: 6 }).toBuffer();
    writeFileSync(join(FILES, `${scene}-${part}.webp`), file);
    boxes[scene][part] = box;
    bytes += file.length;
  }
}
await close();

/** What a part is called in the phone's file: `duckTail` for the duck's tail. */
const inApp = (scene, part) => `${scene}${part[0].toUpperCase()}${part.slice(1)}`;
const row = (parts, value) => parts.map(([part, box]) => `    ${part}: ${value(part, box)},`).join('\n');
writeFileSync(
  BOXES,
  `/** Written by scripts/generate-empty-scenes.mjs: where each part of a scene lies in its frame, as left, top, width and height. */
export const EMPTY_BOXES = {
${Object.entries(boxes).map(([scene, parts]) => `  ${scene}: {\n${row(Object.entries(parts), (_, box) => `[${box.join(', ')}]`)}\n  },`).join('\n')}
} as const;
`,
);
writeFileSync(
  join(ROOT, 'mobile', 'src', 'theme', 'emptyFiles.ts'),
  `/** Written by scripts/generate-empty-scenes.mjs: the bundled picture of every part of a scene. */
import type { ImageSourcePropType } from 'react-native';
import type { EmptySceneName } from '@kurda/shared';
${Object.entries(boxes).flatMap(([scene, parts]) => Object.keys(parts).map((part) => `import ${inApp(scene, part)} from '../../assets/empty/${scene}-${part}.webp';`)).join('\n')}

export const EMPTY_FILES: Readonly<Record<EmptySceneName, Readonly<Record<string, ImageSourcePropType>>>> = {
${Object.entries(boxes).map(([scene, parts]) => `  ${scene}: {\n${row(Object.entries(parts), (part) => inApp(scene, part))}\n  },`).join('\n')}
};
`,
);
console.log(`${Object.keys(boxes).join(', ')}: ${Math.round(bytes / 1024)} KB painted`);
