import { describe, expect, it } from 'vitest';
import { pushRecent, recentsFor, storedRecents } from './recents';

describe('pushRecent', () => {
  it('adds a term to the front', () => {
    expect(pushRecent(['a'], 'b')).toEqual(['b', 'a']);
  });

  it('ignores blank terms', () => {
    expect(pushRecent(['a'], '   ')).toEqual(['a']);
  });

  it('de-duplicates case-insensitively, moving to the front', () => {
    expect(pushRecent(['sêv', 'av'], 'AV')).toEqual(['AV', 'sêv']);
  });

  it('caps the list', () => {
    const list = Array.from({ length: 10 }, (_, i) => `w${i}`);
    const out = pushRecent(list, 'new', 10);
    expect(out).toHaveLength(10);
    expect(out[0]).toBe('new');
    expect(out).not.toContain('w9'); // oldest dropped
  });
});

describe('recentsFor', () => {
  it('reads back only the account’s own list, and nothing from an older bare list or bad text', () => {
    const raw = storedRecents('me', ['dar', 'av']);
    expect(recentsFor(raw, 'me')).toEqual(['dar', 'av']);
    expect(recentsFor(raw, 'someone-else')).toEqual([]);
    expect(recentsFor(raw, null)).toEqual([]);
    expect(recentsFor(JSON.stringify(['dar']), 'me')).toEqual([]);
    expect(recentsFor('{', 'me')).toEqual([]);
  });
});
