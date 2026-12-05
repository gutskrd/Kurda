import { describe, expect, it } from 'vitest';
import { giftLoopPoseAt } from './gift-loop.js';
import { ROYAL_LOOP, ROYAL_LOOP_FRAME, royalLoopCover, royalLoopKey, royalLoopPicture } from './royal-loop.js';

describe('royal velvet’s living round', () => {
  it('starts and ends on the still, every part unseen', () => {
    for (const layer of ROYAL_LOOP.layers) {
      expect(giftLoopPoseAt(layer.keys, 0).o, layer.name).toBe(0);
      expect(giftLoopPoseAt(layer.keys, 1).o, layer.name).toBe(0);
    }
    expect(ROYAL_LOOP.base).toBe('still');
  });

  it('keeps every part inside the picture, in whole units', () => {
    for (const { name, box } of ROYAL_LOOP.layers) {
      const [x, y, w, h] = box;
      for (const v of box) expect(Number.isInteger(v), name).toBe(true);
      expect(x >= 0 && y >= 0 && x + w <= ROYAL_LOOP_FRAME.w && y + h <= ROYAL_LOOP_FRAME.h, name).toBe(true);
    }
  });

  it('finds the round only beside the royal velvet’s still', () => {
    const picture = royalLoopPicture('https://cdn.example/cosmetics/backgrounds/plus-qedife.webp?v=2');
    expect(picture?.layers[0]?.src).toBe(`https://cdn.example/cosmetics/${royalLoopKey('sheen0')}`);
    expect(royalLoopPicture('/cosmetics/backgrounds/made-21-kilima-sor.webp')).toBeNull();
    expect(royalLoopPicture(null)).toBeNull();
  });

  it('places the picture covered and centred, as the apps draw the still', () => {
    expect(royalLoopCover(1280, 720)).toEqual({ scale: 1, x: 0, y: 0 });
    const wide = royalLoopCover(1000, 238);
    expect(wide.scale).toBeCloseTo(1000 / 1280);
    expect(wide.y).toBeCloseTo((238 - 720 * wide.scale) / 2);
    const tall = royalLoopCover(300, 400);
    expect(tall.scale).toBeCloseTo(400 / 720);
    expect(tall.x).toBeCloseTo((300 - 1280 * tall.scale) / 2);
  });
});
