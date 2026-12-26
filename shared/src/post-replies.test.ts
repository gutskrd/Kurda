import { describe, expect, it } from 'vitest';
import { QUOTE_EXCERPT_MAX, isReplyRule, mayAnswer, quoteExcerpt } from './post-replies.js';

describe('who may answer a post', () => {
  it('lets anyone, friends or only the author reply and quote, and the author always', () => {
    const stranger = { isAuthor: false, isFriend: false };
    const friend = { isAuthor: false, isFriend: true };
    const author = { isAuthor: true, isFriend: false };
    expect([mayAnswer('anyone', stranger), mayAnswer('anyone', friend)]).toEqual([true, true]);
    expect([mayAnswer('friends', stranger), mayAnswer('friends', friend)]).toEqual([false, true]);
    expect([mayAnswer('author', stranger), mayAnswer('author', friend)]).toEqual([false, false]);
    expect([mayAnswer('author', author), mayAnswer('friends', author)]).toEqual([true, true]);
  });

  it('knows its rules and nothing else', () => {
    expect(isReplyRule('friends')).toBe(true);
    expect(isReplyRule('followers')).toBe(false);
  });
});

describe('a quoted post’s excerpt', () => {
  it('keeps short words whole and cuts long ones at a space', () => {
    expect(quoteExcerpt('  Silav heval  ')).toBe('Silav heval');
    expect(quoteExcerpt('Yek\fDu')).toBe('Yek\n\nDu');
    const long = 'peyv '.repeat(100);
    const cut = quoteExcerpt(long);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(QUOTE_EXCERPT_MAX + 1);
    expect(cut.slice(0, -1).endsWith('peyv')).toBe(true);
  });
});
