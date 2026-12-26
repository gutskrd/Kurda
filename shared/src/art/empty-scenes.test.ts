/** The scenes of empty pages: every part that moves is painted, every round ends where it began, and all of it stays light. */
import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { EMPTY_BOXES } from './empty-boxes.js';
import { EMPTY_FRAME, emptyScene, type EmptySceneName } from './empty-scenes.js';
import { giftLoopPoseAt } from './gift-loop.js';

const FILES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'mobile', 'assets', 'empty');
const NAMES = Object.keys(EMPTY_BOXES) as EmptySceneName[];

describe('the scenes of empty pages', () => {
  it('paints every part of every scene, and nothing that no scene uses', () => {
    const wanted = NAMES.flatMap((name) => emptyScene(name).map((part) => `${name}-${part.name}.webp`));
    expect(readdirSync(FILES).sort()).toEqual(wanted.sort());
  });

  it.each(NAMES)('%s ends its round as it began it, so it never jumps', (name) => {
    for (const { name: part, keys } of emptyScene(name)) {
      expect(keys[0]!.at, part).toBe(0);
      expect(keys.at(-1)!.at, part).toBe(1);
      const [first, last] = [giftLoopPoseAt(keys, 0), giftLoopPoseAt(keys, 1)];
      for (const axis of ['x', 'y', 'sx', 'sy', 'o'] as const) expect(last[axis], `${part} ${axis}`).toBeCloseTo(first[axis], 3);
      expect((last.rot - first.rot) % 360, `${part} rot`).toBeCloseTo(0, 3);
    }
  });

  it.each(NAMES)('%s stands inside its frame on its first picture, which is all that Reduce Motion shows', (name) => {
    const shown = emptyScene(name).filter((part) => giftLoopPoseAt(part.keys, 0).o > 0 && !part.window);
    expect(shown.length).toBeGreaterThan(0);
    for (const part of shown) {
      const { x, y } = giftLoopPoseAt(part.keys, 0);
      const middle = [part.box[0] + part.box[2] / 2 + x, part.box[1] + part.box[3] / 2 + y];
      expect(middle[0], part.name).toBeGreaterThanOrEqual(0);
      expect(middle[0], part.name).toBeLessThanOrEqual(EMPTY_FRAME.w);
      expect(middle[1], part.name).toBeGreaterThanOrEqual(0);
      expect(middle[1], part.name).toBeLessThanOrEqual(EMPTY_FRAME.h);
    }
  });

  it('stays light: few parts, few rounds at a time, and small files', () => {
    let all = 0;
    for (const name of NAMES) {
      const parts = emptyScene(name);
      expect(parts.length, name).toBeLessThanOrEqual(18);
      expect(new Set(parts.map((part) => part.ms)).size, name).toBeLessThanOrEqual(3);
      const bytes = parts.reduce((sum, part) => sum + statSync(join(FILES, `${name}-${part.name}.webp`)).size, 0);
      expect(bytes, name).toBeLessThanOrEqual(48 * 1024);
      all += bytes;
    }
    expect(all).toBeLessThanOrEqual(400 * 1024);
  });
});
