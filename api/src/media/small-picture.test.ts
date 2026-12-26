import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { smallCopy } from './small-picture.js';
import { mediaKey, publicKeys, smallKey, smallUrl } from './storage.js';

/** A picture with detail all over it, as a photo has. */
const photo = (width: number, height: number, quality = 82): Promise<Buffer> =>
  sharp({ create: { width, height, channels: 3, background: '#7A8F6B', noise: { type: 'gaussian', mean: 128, sigma: 24 } } }).blur(1.2).webp({ quality }).toBuffer();

describe('the small copy of a picture', () => {
  it('fills a card with its shorter side, whichever way the picture stands, and is far lighter', async () => {
    for (const [width, height, small] of [[1280, 960, [747, 560]], [960, 1280, [560, 747]], [1280, 1280, [560, 560]]] as const) {
      const whole = await photo(width, height);
      const copy = (await smallCopy(whole))!;
      const size = await sharp(copy).metadata();
      expect([size.width, size.height, size.format]).toEqual([...small, 'webp']);
      expect(copy.length).toBeLessThan(whole.length * 0.5);
    }
  });

  it('stops a very long picture at its longer side', async () => {
    const size = await sharp((await smallCopy(await photo(1280, 480)))!).metadata();
    expect([size.width, size.height]).toEqual([1000, 375]);
  });

  it('is not made of a picture that is small already, or that would hardly be lighter', async () => {
    expect(await smallCopy(await photo(540, 720))).toBeNull();
    expect(await smallCopy(await photo(580, 600, 30))).toBeNull();
  });
});

describe('where a small copy is kept', () => {
  const key = mediaKey('image-post', 'a'.repeat(64), 'image/webp');
  const beside = `image-post/${'a'.repeat(64)}-small.webp`;

  it('stands beside a posted picture, and nothing else has one', () => {
    expect(smallKey(key)).toBe(beside);
    expect(smallUrl(key, (k) => `https://cdn.test/${k}`)).toBe(`https://cdn.test/${beside}`);
    expect(smallUrl(key, () => null)).toBeNull();
    for (const other of [beside, `roj/${'a'.repeat(64)}.webp`, `profile-photo/${'a'.repeat(64)}.webp`, 'image-post/x.png', 'gdpr-exports/image-post/x.webp']) {
      expect(smallKey(other)).toBeNull();
      expect(publicKeys(other)).toEqual([other]);
    }
  });

  it('is named before its picture where both are deleted', () => {
    expect(publicKeys(key)).toEqual([beside, key]);
  });
});
