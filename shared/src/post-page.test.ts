import { describe, expect, it } from 'vitest';
import { PAGE_GROUNDS, PAGE_GROUND_LOOK } from './art/page-grounds.js';
import { TEXT_LEADING, TITLE_LEADING, fitWords, linesOf, pageGroundOf } from './post-page.js';

const ids = Array.from({ length: 1200 }, (_, i) => `post-${i}-${(i * 7919) % 997}`);

describe('the page a post’s words stand on', () => {
  it('is always the same for a post, and every page is used about as often', () => {
    expect(ids.map((id) => pageGroundOf(id))).toEqual(ids.map((id) => pageGroundOf(id)));
    for (const ground of PAGE_GROUNDS) {
      const used = ids.filter((id) => pageGroundOf(id) === ground).length;
      expect(used).toBeGreaterThan(60);
      expect(used).toBeLessThan(140);
    }
  });

  it('has light ink under pictures, whose captions are white', () => {
    for (const id of ids) expect(PAGE_GROUND_LOOK[pageGroundOf(id, { under: 'pictures' })].ink).toBe('light');
  });
});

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
});
