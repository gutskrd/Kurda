/** What a post's words become on its page of Home. */
import { describe, expect, it } from 'vitest';
import { PAGE_TEXT_CHARS, WORDS_READ_CHARS, pageWords } from './home-feed.js';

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
