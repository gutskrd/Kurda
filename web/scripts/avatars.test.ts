import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** The site serves the pictures of the default avatars (api/content/cosmetics.json) to the phone app, the console and emails. */
describe('the default avatars', () => {
  it('has a picture for every one the server offers, and no picture without one', () => {
    const { avatars } = JSON.parse(readFileSync(resolve(__dirname, '../../api/content/cosmetics.json'), 'utf8')) as { avatars: Array<{ key: string }> };
    const files = readdirSync(resolve(__dirname, '../public/cosmetics/avatars')).filter((f) => f.startsWith('default-'));
    expect(files.sort()).toEqual(avatars.map((a) => `${a.key}.png`).sort());
  });
});
