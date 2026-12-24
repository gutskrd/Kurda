/** How Home's pages follow one another, what a post's words become on its page, the cursor, and which page from Hevalo comes. */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PAGE_TEXT_CHARS, type LearnPage } from '@kurda/shared';
import { HOME_CURSOR_MAX, decodeHomeCursor, encodeHomeCursor, type HomeCursor, type Run } from './homeCursor.js';
import { learnPage, type LearnShelf } from './homeLearn.js';
import { HOME_PLAN } from './homeOrder.js';
import { START, WORDS_READ_CHARS, pageWords, slots } from './homePages.js';

const line = (from: Run, size: number, left: number, pauseAfter = 30): string => slots(from, size, left, pauseAfter).slots.map((s) => ({ post: '.', learn: 'L', pause: 'P' })[s]).join('');

describe('how Home’s pages follow one another', () => {
  it('puts a page from Hevalo after every eight posts, never first, and a rest after thirty', () => {
    expect(line(START, 40, 200)).toBe('........L........L........L......P..L...');
  });

  it('puts them after every five when few posts are left, and none after the last post', () => {
    expect(line(START, 40, 9)).toBe('.....L....');
    expect(line(START, 40, 5)).toBe('.....');
    expect(line(START, 40, 15)).toBe('......L.....L....');
  });

  it('lets the rest go first when both are due, with a post between them', () => {
    expect(line({ posts: 19, sinceLearn: 7, learn: 2, paused: false }, 5, 100, 20)).toBe('.P.L.');
  });

  it('goes on from one answer to the next as if it were one', () => {
    let run = START;
    let all = '';
    for (const size of [6, 12, 12, 10]) {
      const next = slots(run, size, 500, 30);
      all += line(run, size, 500);
      run = next.run;
    }
    expect(all).toBe(line(START, 40, 500));
  });
});

describe('a post’s words on its page', () => {
  it('keeps the lines of a poem and drops the room around them', () => {
    expect(pageWords('\n  Çiya bilind e  \r\n\tba  sar e \n\n \n\n Dilê min\n ')).toEqual({ text: 'Çiya bilind e\nba sar e\n\nDilê min', goesOn: false });
    expect(pageWords(' \n ')).toEqual({ text: null, goesOn: false });
    expect(pageWords(null)).toEqual({ text: null, goesOn: false });
  });

  it('keeps the joiners Kurdish and Persian are written with', () => {
    expect(pageWords('می\u200cخواهم').text).toBe('می\u200cخواهم');
  });

  it('cuts long words between two of them, says so, and counts an emoji as one', () => {
    const fits = '🌷'.repeat(PAGE_TEXT_CHARS);
    expect(pageWords(fits)).toEqual({ text: fits, goesOn: false });
    expect([...pageWords(`${fits}🌷`).text!]).toHaveLength(PAGE_TEXT_CHARS);
    const long = pageWords('peyv û gotin '.repeat(80));
    expect(long.goesOn).toBe(true);
    expect([...long.text!].length).toBeGreaterThan(PAGE_TEXT_CHARS - 20);
    expect(long.text).toMatch(/(peyv|û|gotin)$/);
  });

  it('says the words go on when more was written than was read, though what was read is short', () => {
    expect(pageWords(`Silav${' '.repeat(WORDS_READ_CHARS)}`)).toEqual({ text: 'Silav', goesOn: true });
  });
});

describe('Home’s cursor', () => {
  const run: Run = { posts: 18, sinceLearn: 2, learn: 3, paused: false };
  const ids = (n: number) => Array.from({ length: n }, () => randomUUID());

  it('carries a whole order and what was sent before it, and stays within what an address holds', () => {
    const list: HomeCursor = { kind: 'list', run, shown: ids(18), ids: ids(HOME_PLAN - 18) };
    expect(decodeHomeCursor(encodeHomeCursor(list), null)).toEqual(list);
    const full = encodeHomeCursor({ kind: 'list', run, shown: ids(HOME_PLAN), ids: ids(HOME_PLAN) });
    expect(full.length).toBeLessThan(HOME_CURSOR_MAX);
  });

  it('lets go of what was sent longest ago when there is no room', () => {
    const list = { kind: 'list' as const, run, shown: ids(HOME_PLAN), ids: ids(HOME_PLAN) };
    const read = decodeHomeCursor(encodeHomeCursor(list), null);
    expect(read).toEqual({ ...list, shown: list.shown.slice(-40) });
  });

  it('goes on with the wall’s own cursor, for the order it was made for alone', () => {
    const wall: HomeCursor = { kind: 'wall', run, after: { k: 'n', n: 12 } };
    const raw = encodeHomeCursor(wall);
    expect(decodeHomeCursor(raw, 'popular')).toEqual(wall);
    expect(decodeHomeCursor(raw, 'newest')).toBeNull();
    expect(decodeHomeCursor(raw, null)).toBeNull();
  });

  it('takes nothing else', () => {
    const good = encodeHomeCursor({ kind: 'list', run, shown: [], ids: ids(3) });
    for (const raw of ['', '.', 'x', 'e30', good.split('.')[0]!, `${good}.x`, `${good}AAAA`, `${good.split('.')[0]}.AAAA`]) expect(decodeHomeCursor(raw, null), raw).toBeNull();
    expect(decodeHomeCursor(good, 'newest')).toBeNull();
    // More said to be sent than there are.
    const [head, packed] = good.split('.');
    const lying = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(head!, 'base64url').toString()), d: 9 })).toString('base64url');
    expect(decodeHomeCursor(`${lying}.${packed}`, null)).toBeNull();
  });
});

describe('which page from Hevalo comes', () => {
  const shelf = (proverbs: number, riddles: number): LearnShelf => ({
    proverbs: Array.from({ length: proverbs }, (_, i): LearnPage => ({ type: 'proverb', slug: `p${i}`, dialect: 'kmr', text: '', translations: {} })),
    riddles: Array.from({ length: riddles }, (_, i): LearnPage => ({ type: 'riddle', slug: `r${i}`, dialect: 'kmr', question: '', answer: '', translations: {} })),
  });
  const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n, 12));
  const reader = '0000002a-0000-4000-8000-000000000000';
  const ofDay = (s: LearnShelf, d: number, count: number, who: string | null = reader) => Array.from({ length: count }, (_, i) => learnPage(s, who, day(d), i)!.slug);

  it('is steady for a reader, a day and a place, and differs between readers and days', () => {
    const s = shelf(16, 20);
    expect(ofDay(s, 0, 6)).toEqual(ofDay(s, 0, 6));
    expect(ofDay(s, 0, 6)).not.toEqual(ofDay(s, 1, 6));
    expect(ofDay(s, 0, 6)).not.toEqual(ofDay(s, 0, 6, '0000004d-0000-4000-8000-000000000000'));
  });

  it('takes a proverb and a riddle by turns, and none twice in a long day', () => {
    const slugs = ofDay(shelf(16, 20), 3, 24);
    for (let i = 1; i < slugs.length; i++) expect(slugs[i]![0]).not.toBe(slugs[i - 1]![0]);
    expect(new Set(slugs.slice(0, 16)).size).toBe(16);
  });

  it('shows a reader of two a day none twice in thirty days when there are thirty of each', () => {
    const s = shelf(30, 30);
    const month = Array.from({ length: 30 }, (_, d) => ofDay(s, d, 2)).flat();
    expect(new Set(month).size).toBe(60);
  });

  it('makes do with one kind, and with nothing', () => {
    expect(ofDay(shelf(3, 0), 0, 3).every((s) => s.startsWith('p'))).toBe(true);
    expect(ofDay(shelf(0, 3), 0, 3, null).every((s) => s.startsWith('r'))).toBe(true);
    expect(learnPage(shelf(0, 0), reader, day(0), 0)).toBeNull();
  });
});
