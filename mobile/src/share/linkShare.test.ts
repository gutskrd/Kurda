import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
import { linkShare } from './linkShare';

describe('linkShare', () => {
  it('gives iOS the link once, beside the line', () => {
    expect(linkShare('https://hevalo.app/p/1', 'Look', 'ios')).toEqual({ message: 'Look', url: 'https://hevalo.app/p/1' });
    expect(linkShare('https://hevalo.app/p/1', null, 'ios')).toEqual({ url: 'https://hevalo.app/p/1' });
  });

  it('puts the link in Android’s text, which is all it passes on', () => {
    expect(linkShare('https://hevalo.app/p/1', 'Look', 'android')).toEqual({ message: 'Look\nhttps://hevalo.app/p/1' });
    expect(linkShare('https://hevalo.app/p/1', '', 'android')).toEqual({ message: 'https://hevalo.app/p/1' });
  });
});
