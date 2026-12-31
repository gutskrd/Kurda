import { describe, expect, it } from 'vitest';
import { wholeWordShare } from './wholeWords';

const share = (...texts: string[]): number => wholeWordShare(texts.map((text) => ({ text })));

describe('how much smaller a text must stand to keep its words whole', () => {
  it('is not at all where its lines end between words', () => {
    expect(share('Eine Runde ', 'spielen')).toBe(1);
    expect(share('Eine Runde', ' spielen')).toBe(1);
    expect(share('E-', 'Mail')).toBe(1);
    expect(share('Erste\n', 'Zweite')).toBe(1);
    expect(share('Baxçeyê te')).toBe(1);
    expect(share()).toBe(1);
  });

  it('is the part of a torn word that found room on its line', () => {
    expect(share('Einstellung', 'en')).toBeGreaterThan(0.8);
    expect(share('Einstellung', 'en')).toBeLessThan(0.9);
    // Only the part after a hyphen is torn, so only that has to fit.
    expect(share('Profil-', 'Einstellung', 'en')).toBeCloseTo(share('Einstellung', 'en'));
    // In three pieces, by the narrowest.
    expect(share('Einst', 'ellun', 'gen ')).toBeLessThan(0.45);
    expect(share('Einst', 'ellun', 'gen ')).toBeGreaterThan(0.3);
  });

  it('goes by the word torn worst', () => {
    expect(share('Sprichwörte', 'r ', 'Woche', 'ntage')).toBeCloseTo(share('Woche', 'ntage'));
  });

  it('keeps a comma with its word', () => {
    expect(share('Fünf ', 'Sprichwörter', ', jeweils')).toBeLessThan(1);
    expect(share('Fünf ', 'Sprichwörter', ', jeweils')).toBeGreaterThan(0.9);
  });

  it('leaves what is no word to the phone: an address, a row of emoji, a string of letters', () => {
    expect(share('hevalo.app/le', 'tters')).toBe(1);
    expect(share('https://hevalo.', 'app')).toBe(1);
    expect(share('🌷🌷🌷', '🌷🌷')).toBe(1);
    expect(share('hahahahahahahahahaha', 'hahahahahahahahahaha', 'haha')).toBe(1);
  });
});
