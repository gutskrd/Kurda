import { describe, expect, it } from 'vitest';
import { edgesOf } from './edgeFade';

const row = (scrollLeft: number, scrollWidth = 600, clientWidth = 300) => ({ scrollLeft, scrollWidth, clientWidth });

describe('edgesOf', () => {
  it('marks nothing on a row that fits', () => {
    expect(edgesOf(row(0, 300, 300), false)).toBe('');
    expect(edgesOf(row(0, 301, 300), false)).toBe('');
  });

  it('fades only the far side of a row at rest', () => {
    expect(edgesOf(row(0), false)).toBe('right');
  });

  it('fades both sides in the middle and only the near side at the end', () => {
    expect(edgesOf(row(150), false)).toBe('left right');
    expect(edgesOf(row(300), false)).toBe('left');
  });

  it('mirrors for a right-to-left row, whose scroll runs below zero', () => {
    expect(edgesOf(row(0), true)).toBe('left');
    expect(edgesOf(row(-150), true)).toBe('left right');
    expect(edgesOf(row(-300), true)).toBe('right');
  });
});
