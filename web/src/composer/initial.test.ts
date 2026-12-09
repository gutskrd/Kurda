import { describe, expect, it } from 'vitest';
import { POST_DRAFT_VERSION, type PostDraft } from '@kurda/shared';
import { initialPictures, initialType, stickerIds } from './initial';
import type { ComposedPost } from './types';

const post = (over: Partial<ComposedPost> = {}): ComposedPost => ({
  id: 'post-1',
  authorId: 'me',
  type: 'gotin',
  title: null,
  body: 'Silav',
  media: [],
  meme: false,
  sourceCredit: null,
  status: 'published',
  viewCount: 0,
  commentCount: 0,
  createdAt: '2026-10-14T10:00:00Z',
  publishedAt: '2026-10-14T10:00:00Z',
  ...over,
});

const picture = (key: string, state?: 'held' | 'removed') => ({ mediaKey: key, url: `https://cdn.test/${key}`, altText: null, width: 1, height: 1, state });

describe('what the composer starts from', () => {
  it('keeps only a helbest as a chosen kind, since a title makes a çîrok by itself', () => {
    expect(initialType(post({ type: 'poem' }))).toBe('poem');
    expect(initialType(post({ type: 'story' }))).toBeNull();
    expect(initialType(null)).toBeNull();
  });

  it('opens a post’s pictures as uploaded, leaving out one taken down and marking one still held', () => {
    const pictures = initialPictures(post({ media: [picture('a'), picture('b', 'removed'), picture('c', 'held')] }), undefined);
    expect(pictures.map((p) => p.mediaKey)).toEqual(['a', 'c']);
    expect(pictures.every((p) => p.existing && p.status === 'ready' && p.file === null)).toBe(true);
    expect(pictures.map((p) => p.review)).toEqual([null, 'held']);
    expect(new Set(pictures.map((p) => p.id)).size).toBe(2);
  });

  it('opens a kept draft’s pictures as new ones, with their descriptions and signature choice', () => {
    const draft: PostDraft = {
      version: POST_DRAFT_VERSION,
      type: null,
      title: '',
      body: '',
      pictures: [{ mediaKey: 'k', localUri: 'https://cdn.test/k', altText: 'Snow', ownWork: false }],
      meme: false,
      sourceCredit: '',
      decor: null,
      savedAt: 0,
    };
    expect(initialPictures(null, draft)).toMatchObject([{ mediaKey: 'k', previewUrl: 'https://cdn.test/k', altText: 'Snow', ownWork: false, existing: false }]);
    expect(initialPictures(null, undefined)).toEqual([]);
  });

  it('counts sticker places along every picture of a post, a removed one included, and along a draft’s as they are', () => {
    const edited = post({ media: [picture('a'), picture('b', 'removed'), picture('c')] });
    const pictures = initialPictures(edited, undefined);
    expect(stickerIds(edited, pictures)).toEqual([pictures[0]!.id, null, pictures[1]!.id]);
    expect(stickerIds(null, pictures)).toEqual(pictures.map((p) => p.id));
  });
});
