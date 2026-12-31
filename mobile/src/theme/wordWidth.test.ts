import { describe, expect, it } from 'vitest';
import { typography } from './tokens';
import { lineWidth, widestWord, wordsCap } from './wordWidth';

/** What these words really take, in ems, drawn in a semibold sans: a guess must never come out under it. */
const DRAWN: Record<string, number> = { Gemüse: 4.0, Familie: 3.44, Klassisch: 4.64, Übersetzer: 5.26, Wohnzimmer: 6.47, Kommentar: 5.64, Sehenswürdigkeiten: 9.94, Kullanıcı: 4.13 };

describe('how wide words will stand', () => {
  it('is never less than they take, nor much more', () => {
    for (const [word, ems] of Object.entries(DRAWN)) {
      const guess = lineWidth(word) / typography.sizes.text;
      expect(guess, word).toBeGreaterThanOrEqual(ems);
      expect(guess, word).toBeLessThan(ems * 1.08);
    }
  });

  it('counts the widest single word, since lines break between words', () => {
    expect(widestWord(['xwarin û vexwarin', 'av'])).toBe(lineWidth('vexwarin'));
    expect(widestWord([])).toBe(0);
  });

  it('lets words side by side grow only as far as the widest stays whole, and never under the usual size', () => {
    expect(wordsCap(['ajal', 'Tier'], 120, 2)).toBeUndefined();
    const cap = wordsCap(['Gemüse'], 124, 2)!;
    expect(lineWidth('Gemüse', cap)).toBeLessThan(124);
    expect(lineWidth('Gemüse', cap)).toBeGreaterThan(118);
    expect(wordsCap(['Sehenswürdigkeiten'], 124, 2)).toBe(1);
  });
});
