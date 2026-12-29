/**
 * Hevalo's logo on its own days (scripts/brand/moods.mjs) as the pictures the apps carry: him alone on a clear ground
 * for the phone, a little past the logo's edge on every side, the whole small logo for the console, and the icons a phone can
 * wear on its home screen (mobile/plugins/withLogoIcons.cjs), with their grounds beside them.
 *
 *   node scripts/generate-logo-moods.mjs              write them all
 *   node scripts/generate-logo-moods.mjs --only xew   write one
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { MOODS, moodSvg } from './brand/moods.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = process.argv.indexOf('--only');
const only = at < 0 ? null : process.argv[at + 1];

/** The logo is painted 1024 wide; `LOGO_ROOM` of it more on every side (shared/src/logo-days.ts). */
const ROOM = 64;
/** Sharp in the opening, where the logo is drawn largest. */
const PHONE = 432;
const CONSOLE = 192;
/** An iPhone cuts its icon out of the whole square. Android moves its own shape over a layer half as wide again. */
const IPHONE = 1024;
const ANDROID = 432;
const ANDROID_ROOM = 256;
/** What Android before 8 shows, which cuts nothing. */
const OLD_ANDROID = 192;
const ICONS = 'mobile/assets/logo/icons';

for (const mood of Object.keys(MOODS).filter((m) => !only || m === only)) {
  const save = (folder, picture, file = `${mood}.webp`) => {
    fs.mkdirSync(path.join(ROOT, folder), { recursive: true });
    fs.writeFileSync(path.join(ROOT, folder, file), picture);
    process.stdout.write(`${folder}/${file} ${Math.round(picture.length / 1024)} KB\n`);
  };
  const him = sharp(Buffer.from(await moodSvg(mood, ROOM)));
  save('mobile/assets/logo', await him.resize(PHONE, PHONE, { kernel: 'lanczos3' }).webp({ quality: 88, alphaQuality: 92, effort: 6 }).toBuffer());
  const logo = sharp(Buffer.from(await moodSvg(mood, 0))).resize(CONSOLE, CONSOLE, { kernel: 'lanczos3' });
  save('admin/public/brand/logo', await logo.flatten({ background: MOODS[mood].ground }).webp({ quality: 88, effort: 6 }).toBuffer());

  const icon = sharp(Buffer.from(await moodSvg(mood, 0))).resize(IPHONE, IPHONE).flatten({ background: MOODS[mood].ground });
  save(ICONS, await icon.png({ palette: true, colours: 256, dither: 0.6, effort: 10 }).toBuffer(), `${mood}.png`);
  const layer = sharp(Buffer.from(await moodSvg(mood, ANDROID_ROOM))).resize(ANDROID, ANDROID, { kernel: 'lanczos3' });
  save(ICONS, await layer.webp({ quality: 90, alphaQuality: 95, effort: 6 }).toBuffer(), `${mood}-layer.webp`);
  const cut = Buffer.from(`<svg width="${OLD_ANDROID}" height="${OLD_ANDROID}"><rect width="100%" height="100%" rx="${OLD_ANDROID * 0.225}"/></svg>`);
  const old = await sharp(Buffer.from(await moodSvg(mood, 0))).resize(OLD_ANDROID, OLD_ANDROID).flatten({ background: MOODS[mood].ground }).png().toBuffer();
  save(ICONS, await sharp(old).composite([{ input: cut, blend: 'dest-in' }]).webp({ quality: 90, effort: 6 }).toBuffer(), `${mood}-old.webp`);
}
const grounds = Object.fromEntries(Object.entries(MOODS).map(([mood, { ground }]) => [mood, ground]));
fs.writeFileSync(path.join(ROOT, ICONS, 'grounds.json'), `${JSON.stringify(grounds, null, 2)}\n`);
