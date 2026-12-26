import { describe, expect, it } from 'vitest';
import { ADULT_TAGS, POST_TAGS, POST_TAGS_MAX, cleanPostTags, isPostTag, postTagsFor } from './post-tags.js';

describe('post tags', () => {
  it('are a short list of plain names, each there once', () => {
    expect(new Set(POST_TAGS).size).toBe(POST_TAGS.length);
    expect(POST_TAGS.length).toBeLessThanOrEqual(24);
    for (const tag of POST_TAGS) expect(tag).toMatch(/^[a-z]{3,12}$/);
  });

  it('are kept as chosen, once each and three at most', () => {
    expect(cleanPostTags(['food', 'family', 'food', 'village', 'sport'])).toEqual(['food', 'family', 'village']);
    expect(cleanPostTags(['Food', 'politics', 3, null])).toEqual([]);
    expect(cleanPostTags('food')).toEqual([]);
    expect(cleanPostTags(undefined)).toEqual([]);
    expect(POST_TAGS_MAX).toBe(3);
  });

  it('ask only known adults to meet', () => {
    expect(ADULT_TAGS).toEqual(['meetup']);
    expect(postTagsFor(true)).toEqual(POST_TAGS);
    expect(postTagsFor(false)).toEqual(POST_TAGS.filter((tag) => tag !== 'meetup'));
  });

  it('are told from anything else', () => {
    expect(isPostTag('music')).toBe(true);
    expect(isPostTag('toString')).toBe(false);
    expect(isPostTag(undefined)).toBe(false);
  });
});
