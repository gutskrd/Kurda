import { beforeEach, describe, expect, it } from 'vitest';
import { FRESH_MS, lastPress, notePress, resetOrigins } from './origin';

const card = { x: 20, y: 300, width: 160, height: 90 };

beforeEach(resetOrigins);

describe('where the last press was', () => {
  it('is the place of a press just made', () => {
    notePress(card, 1000);
    expect(lastPress(1050)).toEqual(card);
    expect(lastPress(1000 + FRESH_MS)).toEqual(card);
  });

  it('is nowhere without a press, or long after one', () => {
    expect(lastPress(1000)).toBeNull();
    notePress(card, 1000);
    expect(lastPress(1000 + FRESH_MS + 1)).toBeNull();
  });

  it('is the latest of two', () => {
    const other = { ...card, y: 500 };
    notePress(card, 1000);
    notePress(other, 1100);
    expect(lastPress(1110)).toEqual(other);
  });

  it('ignores something with no size', () => {
    notePress({ x: 0, y: 0, width: 0, height: 0 }, 1000);
    expect(lastPress(1010)).toBeNull();
  });
});
