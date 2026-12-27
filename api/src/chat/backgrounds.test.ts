/** The ready-made chat backgrounds against the shop and the files that ship with the site: all are offered, named and there. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CHAT_BACKGROUNDS, chatBackgroundPath, isReadyChatBackground, storyCover } from '@kurda/shared';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SITE = join(ROOT, 'web', 'public');
const shop = JSON.parse(readFileSync(join(ROOT, 'api', 'content', 'cosmetics.json'), 'utf8')) as Record<'backgrounds' | 'members', { sku: string; name: string }[]>;
/** What the shop sells or gives its members to put behind a profile, by the look it has in a chat. */
const sold = [...shop.backgrounds, ...shop.members].filter((item) => /^bg-(card|made|plus)-/.test(item.sku)).map((item) => [item.sku.slice(3), item.name]);

describe('the ready-made chat backgrounds', () => {
  it('are all the shop’s own under their own names, and the covers of five stories', () => {
    const offered = CHAT_BACKGROUNDS.map(({ look, name }) => [look, name]);
    expect(new Set(CHAT_BACKGROUNDS.map(({ look }) => look)).size).toBe(offered.length);
    expect(offered.filter(([look]) => !look!.startsWith('story-')).sort()).toEqual(sold.sort());
    for (const { look } of CHAT_BACKGROUNDS.filter((one) => one.look.startsWith('story-'))) expect(storyCover(look.slice('story-'.length))?.file, look).toBe(`${look}.webp`);
    expect(isReadyChatBackground('photo')).toBe(false);
  });

  it('are on the site, as tall as a phone and small to choose from, and light enough to send', async () => {
    for (const { look } of CHAT_BACKGROUNDS) {
      const big = join(SITE, chatBackgroundPath(look));
      const small = join(SITE, chatBackgroundPath(look, true));
      const { format, width = 0, height = 0 } = await sharp(big).metadata();
      expect(format, look).toBe('webp');
      expect(width, look).toBeGreaterThanOrEqual(720);
      // A place is as tall as the tallest phone and stands on its foot; a carpet is held by its middle, so 16 : 9 will do.
      expect(height / width, look).toBeGreaterThan(look.startsWith('made-kilima-') ? 1.77 : 2.16);
      expect(await sharp(small).metadata(), look).toMatchObject({ format: 'webp', width: 208, height: 288 });
      expect(statSync(big).size, look).toBeLessThan(140_000);
      expect(statSync(small).size, look).toBeLessThan(20_000);
    }
    // and nothing else is
    expect(readdirSync(join(SITE, 'cosmetics', 'chat')).filter((file) => file.endsWith('.webp'))).toHaveLength(CHAT_BACKGROUNDS.length);
    expect(readdirSync(join(SITE, 'cosmetics', 'chat', 'small'))).toHaveLength(CHAT_BACKGROUNDS.length);
  });
});
