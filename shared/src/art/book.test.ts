import { describe, expect, it } from 'vitest';
import { DISPLAY_ASPECT, DISPLAY_PLINTH, bookCloth, displayAt, displayFront, displayPlace, displaySettle, displaySize, shelfSize } from './book.js';
import { HUE_NAMES } from '../hues.js';
import { contrastRatio } from '../letter-paper.js';

describe('the display shelf of story books', () => {
  it('stands a book a little under half the column wide, with its neighbours cut off at the column’s edges on a phone', () => {
    const phone = displaySize(343);
    expect(phone.width).toBe(158);
    expect(phone.height).toBe(Math.round(158 * DISPLAY_ASPECT));
    // The next book starts inside the column and ends outside it.
    const nextStarts = 343 / 2 + phone.pitch - phone.width / 2;
    expect(nextStarts).toBeLessThan(343);
    expect(nextStarts + phone.width).toBeGreaterThan(343);
    // Air between two books, more than their page blocks.
    expect(phone.pitch - phone.width).toBeGreaterThan(phone.pages);
    // The plinth is wider than the book and its pages, and the stage holds both.
    expect(phone.plinth.width).toBeGreaterThan(phone.width + phone.pages);
    expect(phone.stage).toBeGreaterThan(phone.height + phone.plinth.front);
  });

  it('stops growing on a wide screen and keeps room for a title on a narrow one', () => {
    expect(displaySize(1200).width).toBe(200);
    expect(displaySize(200).width).toBe(120);
  });

  it('stands the plinth’s book whole and square on, and the others smaller with their outer edges turned back', () => {
    const size = displaySize(343);
    const middle = displayPlace(0, size);
    expect(middle).toEqual({ x: 0, scale: 1, turn: 0, opacity: 1, layer: 100 });
    const after = displayPlace(1, size);
    const before = displayPlace(-1, size);
    expect(after.x).toBe(size.pitch);
    expect(before.x).toBe(-size.pitch);
    expect(after.scale).toBeLessThan(1);
    expect(before.scale).toBe(after.scale);
    // Positive turns the right edge away: the book after the plinth turns its right edge back, the one before its left.
    expect(after.turn).toBeGreaterThan(0);
    expect(before.turn).toBe(-after.turn);
    // Halfway onto the plinth, halfway turned.
    expect(displayPlace(0.5, size).turn).toBeCloseTo(after.turn / 2);
    expect(displayPlace(2, size).turn).toBe(after.turn);
    // The nearer the plinth, the higher it is drawn; the furthest fade out.
    expect(middle.layer).toBeGreaterThan(after.layer);
    expect(after.layer).toBeGreaterThan(displayPlace(2, size).layer);
    expect(displayPlace(2, size).opacity).toBe(1);
    expect(displayPlace(3.2, size).opacity).toBe(0);
  });

  it('finds the book under a finger, and the last one that way past either end', () => {
    const size = displaySize(343);
    expect(displayAt(0, 2, 5, size)).toBe(2);
    expect(displayAt(size.pitch * 0.4, 2, 5, size)).toBe(2);
    expect(displayAt(size.pitch * 0.6, 2, 5, size)).toBe(3);
    expect(displayAt(-size.pitch, 2, 5, size)).toBe(1);
    // While the shelf moves, by where each book stands then.
    expect(displayAt(size.pitch * 0.2, 1.5, 5, size)).toBe(2);
    expect(displayAt(10 * size.pitch, 2, 5, size)).toBe(4);
    expect(displayAt(-10 * size.pitch, 0, 5, size)).toBe(0);
    expect(displayAt(40, 0, 0, size)).toBe(0);
  });

  it('settles on a book, coasting on after a flick and stopping at either end', () => {
    expect(displayFront(2.4, 5)).toBe(2);
    expect(displayFront(-0.6, 5)).toBe(0);
    expect(displaySettle(2.2, 0, 5)).toBe(2);
    expect(displaySettle(2.2, 6, 5)).toBe(3);
    expect(displaySettle(2.2, 60, 5)).toBe(4);
    expect(displaySettle(0.3, -30, 5)).toBe(0);
  });

  it('prints titles in ink that reads on the cloth in every hue, with a back board darker than the cloth', () => {
    for (const hue of HUE_NAMES) {
      const { cloth, ink, board } = bookCloth(hue);
      expect(contrastRatio(ink, cloth)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(board, '#000000')).toBeLessThan(contrastRatio(cloth, '#000000'));
    }
  });

  it('lights the plinth’s top face and shades its front, by day and by night', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const { face, side } = DISPLAY_PLINTH[scheme];
      expect(contrastRatio(face, '#000000')).toBeGreaterThan(contrastRatio(side, '#000000'));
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
