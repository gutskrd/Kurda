/**
 * Every badge still to win, and the secret not found yet, as a picture drawn from the shared art
 * (shared/src/art/badges.ts). A phone sets up each shape of a drawing on its own and a badge has about forty; the
 * badges page shows some thirty at once, nearly all of them still to win for somebody new. `drawn.json` says which
 * drawing each picture was made from, and a test holds the two together (src/ranks/lockedBadges.test.ts).
 *
 * Run from the repo root after a badge's drawing changes or a badge is added:
 *
 *   npx tsx mobile/scripts/generate-locked-badges.ts
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { badgeSvg } from '../../shared/src/art/badges.js';
import { isBadgeKey } from '../../shared/src/art/keys.js';
import { BADGES } from '../../shared/src/badges.js';

const MOBILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(MOBILE, 'assets/locked-badges');
/** Three dots to a point on the largest tile that shows one. */
const SIZE = 264;

const locked = BADGES.filter((badge) => isBadgeKey(badge.key)).map((badge) => ({ name: badge.key, key: badge.key, state: 'locked' as const, tiers: badge.tiers.length > 1 ? 4 : 1 }));
const drawn: Record<string, string> = {};
let bytes = 0;
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const { name, ...badge } of [...locked, { name: 'secret', key: locked[0]!.key, state: 'secret' as const, tiers: 1 }]) {
  const svg = badgeSvg({ ...badge, tier: 1, size: SIZE, title: name, idPrefix: 'badge' });
  const picture = await sharp(Buffer.from(svg)).resize(SIZE, SIZE).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toBuffer();
  fs.writeFileSync(path.join(OUT, `${name}.webp`), picture);
  drawn[name] = createHash('sha256').update(svg).digest('hex').slice(0, 12);
  bytes += picture.length;
}
fs.writeFileSync(path.join(OUT, 'drawn.json'), `${JSON.stringify(drawn, null, 2)}\n`);

const names = Object.keys(drawn).filter((name) => name !== 'secret');
const id = (name: string): string => name.replace(/[-_](\w)/g, (_, letter: string) => letter.toUpperCase());
fs.writeFileSync(
  path.join(MOBILE, 'src/ranks/lockedBadges.ts'),
  `// The badges still to win as ready pictures; mobile/scripts/generate-locked-badges.ts writes this file.
import type { ImageSourcePropType } from 'react-native';
${[...names, 'secret'].map((name) => `import ${id(name)} from '../../assets/locked-badges/${name}.webp';`).join('\n')}

/** Each badge as it stands before it is won, by its key. */
export const LOCKED_BADGES: Readonly<Partial<Record<string, ImageSourcePropType>>> = {
${names.map((name) => (id(name) === name ? `  ${name},` : `  '${name}': ${id(name)},`)).join('\n')}
};
/** A secret badge before it is found. */
export const SECRET_BADGE: ImageSourcePropType = secret;
`,
);
console.log(`${names.length + 1} badges, ${(bytes / 1024).toFixed(0)} KB`);
