import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../letter-paper.js';
import { DAY_WORDS } from '../day-word.js';
import { dayCardColors, dayCardTone } from './day-card.js';

describe('the card of a day’s word', () => {
  it('keeps the word and what stands beside it readable, by day and by night', () => {
    for (const word of [null, ...DAY_WORDS]) {
      for (const dark of [false, true]) {
        const { sheet, ink, quiet } = dayCardColors(word, dark);
        expect(contrastRatio(ink, sheet), `${word} ${dark}`).toBeGreaterThan(7);
        expect(contrastRatio(quiet, sheet), `${word} ${dark}`).toBeGreaterThan(4.5);
      }
    }
  });

  it('changes colour from one day to the next, also where the words begin again', () => {
    DAY_WORDS.forEach((word, i) => expect(dayCardTone(word), word).not.toBe(dayCardTone(DAY_WORDS[(i + 1) % DAY_WORDS.length]!)));
  });
});
