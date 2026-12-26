import { describe, expect, it } from 'vitest';
import { TEXT_LEADING, TITLE_LEADING, evenText, fitWords, linesOf } from './post-page.js';

describe('how large words are set', () => {
  const page = { width: 300, height: 420, most: 58, least: 20 };

  it('sets a greeting as large as may be, a sentence smaller, and fits both', () => {
    const greeting = fitWords({ ...page, text: 'Roj baş!' });
    const sentence = fitWords({ ...page, text: 'Îro ez bi dayika xwe re çûm bazarê û me hinarên sor kirîn.' });
    expect(greeting.size).toBe(58);
    expect(sentence.size).toBeLessThan(greeting.size);
    for (const fit of [greeting, sentence]) {
      expect(fit.cut).toBe(false);
      expect(fit.textLines * fit.textSize * TEXT_LEADING).toBeLessThanOrEqual(page.height);
    }
  });

  it('gives a title more room than the text under it', () => {
    const fit = fitWords({ ...page, title: 'Bihar', text: 'Gul vebûn û av diherike.' });
    expect(fit.size).toBeGreaterThan(fit.textSize);
    expect(fit.titleLines * fit.size * TITLE_LEADING + fit.textLines * fit.textSize * TEXT_LEADING).toBeLessThanOrEqual(page.height);
  });

  it('stops at the smallest size and says that the text goes on', () => {
    const fit = fitWords({ ...page, text: 'Carekê ji caran gundek hebû li çiyê. '.repeat(30) });
    expect(fit).toMatchObject({ size: 20, cut: true });
    expect(fit.textLines * fit.textSize * TEXT_LEADING).toBeLessThanOrEqual(page.height);
  });

  it('keeps the lines of a poem whole when it can', () => {
    const poem = ['Ez çiya me, ez ba me', 'Ez dengê ava zelal', 'Li ber deriyê mala te', 'Ez stranek im, ez xeyal'].join('\n');
    const fit = fitWords({ ...page, text: poem });
    expect(linesOf(poem, fit.size, page.width)).toBe(4);
  });

  it('never breaks a word: one too wide for a size takes a smaller one', () => {
    expect(linesOf('nivîskarekîpirdirêj', 58, 300)).toBe(Infinity);
    const fit = fitWords({ ...page, text: 'nivîskarekîpirdirêj' });
    expect(linesOf('nivîskarekîpirdirêj', fit.size, 300)).toBe(1);
    // Seven wide letters take more room than seven average ones.
    expect(linesOf('Baxçeyê', 28, 113)).toBe(Infinity);
    expect(linesOf('Baxçeyê', 24, 113)).toBe(1);
  });

  it('keeps a text to the size it has on another page, and its title as large as before', () => {
    const text = 'Gul vebûn û av diherike.';
    expect(fitWords({ ...page, text, textMost: 24 })).toMatchObject({ textSize: 24, cut: false });
    const free = fitWords({ ...page, title: 'Bihar', text });
    const held = fitWords({ ...page, title: 'Bihar', text, textMost: 24 });
    expect(held.textSize).toBe(24);
    expect(held.size).toBeGreaterThanOrEqual(free.size);
  });
});

describe('one size of writing over several pages', () => {
  const set = (text: string | null, textSize: number) => ({ text, fit: { textSize } });
  const long = 'Îro ez bi dayika xwe re çûm bazarê û me hinarên sor kirîn.';

  it('is the one its fullest page needs', () => {
    expect(evenText([set(long, 40), set(long, 26), set(long, 31)])).toEqual([26, 26, 26]);
  });

  it('leaves a page of a few words, or none, to stand as large as it may', () => {
    expect(evenText([set('Bihar hat!', 58), set(long, 30), set(null, 58)])).toEqual([Infinity, 30, Infinity]);
    expect(evenText([set('Yek', 58), set('Du', 58)])).toEqual([Infinity, Infinity]);
  });
});
