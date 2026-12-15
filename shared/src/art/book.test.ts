import { describe, expect, it } from 'vitest';
import { BOOK_ASPECT, bookCloth, shelfSize, stackAt, stackFront, stackOrder, stackPlace, stackSettle, stackSize } from './book.js';
import { HUE_NAMES } from '../hues.js';
import { contrastRatio } from '../letter-paper.js';

describe('the pile of story books', () => {
  it('fits its column, with a spine thick enough for a title and covers as deep as a book is wide', () => {
    for (const column of [288, 343, 640]) {
      const size = stackSize(column);
      expect(size.long).toBeLessThanOrEqual(column);
      expect(size.long).toBeLessThanOrEqual(340);
      expect(size.depth * BOOK_ASPECT).toBeCloseTo(size.long, -1);
      expect(size.spine).toBeGreaterThanOrEqual(26);
      // Some cover shows between two spines.
      expect(size.pitch - size.spine).toBeGreaterThanOrEqual(44);
      expect(size.height).toBeGreaterThan(size.pitch * 4);
    }
  });

  it('shows only the front book’s spine, and tips the others back towards it from either side', () => {
    const size = stackSize(343);
    const front = stackPlace(0, size);
    expect(front.spineY).toBe(0);
    expect(front.covered).toBe(false);
    const below = stackPlace(1, size);
    const above = stackPlace(-1, size);
    expect(below.spineY).toBe(size.pitch);
    expect(above.spineY).toBe(-size.pitch);
    // Hinged on the spine's edge nearer the front, the cover reaching towards it and tipped back.
    expect(below.hingeY).toBe(size.pitch - size.spine / 2);
    expect(below.reach).toBeLessThan(0);
    expect(below.turn).toBeGreaterThan(45);
    expect(below.turn).toBeLessThan(90);
    // The further from the front, the more of its painting faces the reader.
    expect(stackPlace(2, size).turn).toBeLessThan(below.turn);
    expect(above.hingeY).toBe(-size.pitch + size.spine / 2);
    expect(above.reach).toBeGreaterThan(0);
    expect(above.turn).toBe(-below.turn);
    // The nearer the front, the higher it is drawn; the furthest fade out.
    expect(front.layer).toBeGreaterThan(below.layer);
    expect(below.layer).toBeGreaterThan(stackPlace(2, size).layer);
    expect(stackPlace(2, size).opacity).toBe(1);
    expect(stackPlace(3.2, size).opacity).toBe(0);
  });

  it('lies closer further from the front, as the bottom of a pile', () => {
    const size = stackSize(343);
    const gap = (from: number) => stackPlace(from + 1, size).spineY - stackPlace(from, size).spineY;
    expect(gap(0)).toBe(size.pitch);
    expect(gap(2)).toBeLessThan(size.pitch);
    expect(gap(2)).toBeGreaterThan(size.spine);
  });

  it('finds the book under a finger: its spine, or its cover’s strip on the side towards the front', () => {
    const size = stackSize(343);
    const { pitch, spine } = size;
    expect(stackAt(0, 2, 5, size)).toBe(2);
    expect(stackAt(spine / 2 + 1, 2, 5, size)).toBe(3);
    expect(stackAt(pitch, 2, 5, size)).toBe(3);
    expect(stackAt(pitch + spine / 2 + 1, 2, 5, size)).toBe(4);
    expect(stackAt(-pitch + spine / 2 - 1, 2, 5, size)).toBe(1);
    expect(stackAt(-pitch - spine, 2, 5, size)).toBe(0);
    // Past the end of the pile, the last book that way.
    expect(stackAt(10 * pitch, 2, 5, size)).toBe(4);
    expect(stackAt(-10 * pitch, 0, 5, size)).toBe(0);
    expect(stackAt(40, 0, 0, size)).toBe(0);
  });

  it('settles on a book, coasting on after a flick and stopping at either end', () => {
    expect(stackFront(2.4, 5)).toBe(2);
    expect(stackFront(-0.6, 5)).toBe(0);
    expect(stackSettle(2.2, 0, 5)).toBe(2);
    expect(stackSettle(2.2, 6, 5)).toBe(3);
    expect(stackSettle(2.2, 60, 5)).toBe(4);
    expect(stackSettle(0.3, -30, 5)).toBe(0);
  });

  it('lays the first pick at the front and the next ones round it, below then above', () => {
    expect(stackOrder(['a', 'b', 'c', 'd', 'e'])).toEqual({ books: ['e', 'c', 'a', 'b', 'd'], start: 2 });
    expect(stackOrder(['a', 'b', 'c', 'd'])).toEqual({ books: ['c', 'a', 'b', 'd'], start: 1 });
    expect(stackOrder(['a', 'b'])).toEqual({ books: ['a', 'b'], start: 0 });
    expect(stackOrder(['a'])).toEqual({ books: ['a'], start: 0 });
    expect(stackOrder([])).toEqual({ books: [], start: 0 });
  });

  it('prints titles in ink that reads on the cloth in every hue', () => {
    for (const hue of HUE_NAMES) {
      const { cloth, ink } = bookCloth(hue);
      expect(contrastRatio(ink, cloth)).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('shelfSize', () => {
  it('gives the open cover half the column, with spines a fifth of it, and stops growing on a wide screen', () => {
    const phone = shelfSize(358);
    expect(phone.cover).toBe(179);
    expect(phone.height).toBe(Math.round((179 * 4) / 3));
    expect(phone.spine).toBeGreaterThanOrEqual(30);
    expect(shelfSize(2000).cover).toBe(196);
    expect(shelfSize(100).cover).toBe(96);
  });
});
