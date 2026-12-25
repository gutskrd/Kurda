import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  StyleSheet: { flatten: (style: unknown): unknown => (Array.isArray(style) ? Object.assign({}, ...style) : (style ?? undefined)) },
}));

import { lineRoom as anywhere } from './lineRoom';
import { lineRoom } from './lineRoom.ios';

/** The height the iPhone gives `lines` lines, up to the next whole pixel. */
const boxOf = (lines: number, line: number, scale: number): number => Math.ceil(lines * line * scale) / scale;

describe('room for a text’s last line', () => {
  it('leaves every other platform’s text as written', () => {
    const style = { fontSize: 17, lineHeight: 22 };
    expect(anywhere(style)).toBe(style);
  });

  it('sets the last written line height a hair lower, and nothing else', () => {
    expect(lineRoom([{ fontSize: 17, lineHeight: 22 }, { lineHeight: 44 }])).toEqual([[{ fontSize: 17, lineHeight: 22 }, { lineHeight: 44 }], { lineHeight: 43.99 }]);
    const plain = { fontSize: 17 };
    expect(lineRoom(plain)).toBe(plain);
    expect(lineRoom(undefined)).toBeUndefined();
  });

  it('keeps the box its size while the words fit even when rounding lowers it, however far down the page', () => {
    for (const scale of [2, 3]) {
      for (const line of [20, 23, 44, 60]) {
        for (const lines of [1, 2, 7, 30]) {
          const [, set] = lineRoom({ lineHeight: line }) as [unknown, { lineHeight: number }];
          const box = boxOf(lines, set.lineHeight, scale);
          expect(box).toBe(lines * line);
          // Places on a page are kept in single precision, so a box thousands of points down comes out a trace off.
          const top = 8740 + 1 / 3;
          const laid = Math.fround(Math.fround(top + box) - Math.fround(top));
          expect(lines * set.lineHeight).toBeLessThan(laid);
        }
      }
    }
  });
});
