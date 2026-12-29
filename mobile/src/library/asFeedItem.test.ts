import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PAPER, PAGE_BREAK, type LetterDecor } from '@kurda/shared';
vi.mock('react-native', () => import('react-native-web'));
import { asFeedItem } from './asFeedItem';

type Known = Parameters<typeof asFeedItem>[0];
const media = (name: string, over: object = {}) => ({ url: `https://cdn.test/${name}.webp`, altText: null, width: 800, height: 600, state: 'clear', ...over });
const post = (over: Partial<Known>): Known => ({ id: 'p1', authorId: 'u1', type: 'gotin', title: null, body: '', ...over }) as Known;
const sheet = { strokes: [], notes: [] };

describe('a written post as the lists draw it', () => {
  it('opens on the words of its first page and says how many pages there are', () => {
    const item = asFeedItem(post({ body: `Yek${PAGE_BREAK}Du`, decor: { paper: DEFAULT_PAPER, ...sheet } }));
    expect(item).toMatchObject({ excerpt: 'Yek', pages: 2, images: [] });
  });

  it('counts the pictures of its pages along those others can see, a page left with nothing going', () => {
    const decor: LetterDecor = { paper: DEFAULT_PAPER, ...sheet, picture: 0, pages: [{ ...sheet, picture: 1 }, { ...sheet, poll: true }] };
    const item = asFeedItem(post({ body: [`Pir`, '', 'Kîjan?'].join(PAGE_BREAK), decor, media: [media('a'), media('b', { state: 'removed' })] } as Partial<Known>));
    expect(item).toMatchObject({ excerpt: 'Pir', pages: 2 });
    expect(item.images).toHaveLength(1);
    expect(item.decor).toMatchObject({ picture: 0, pages: [{ poll: true }] });
  });

  it('keeps the tags it was given', () => {
    expect(asFeedItem(post({ tags: ['nature', 'travel'] })).tags).toEqual(['nature', 'travel']);
    expect(asFeedItem(post({ tags: [] })).tags).toBeUndefined();
  });

  it('is words alone once its only picture is gone', () => {
    const decor: LetterDecor = { paper: DEFAULT_PAPER, ...sheet, pages: [{ ...sheet, picture: 0 }] };
    const item = asFeedItem(post({ body: `Yek${PAGE_BREAK}`, decor, media: [media('a', { state: 'removed' })] } as Partial<Known>));
    expect(item).toMatchObject({ excerpt: 'Yek', images: [] });
    expect(item.pages).toBeUndefined();
    expect(item.decor?.pages).toBeUndefined();
  });
});
