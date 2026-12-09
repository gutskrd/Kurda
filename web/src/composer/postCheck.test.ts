import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { translator } from '../i18n/I18nProvider';
import type { ComposerPicture } from './PictureTiles';
import { draftOf, editChanged, editRequest, postCheck, type Written } from './postCheck';
import type { ComposedPost } from './types';

const t = translator(en);
const limits = { drawn: false, stuckOnPaper: false, maxPictures: 10, maxBody: 500 };

const picture = (over: Partial<ComposerPicture> = {}): ComposerPicture => ({
  id: 'p1',
  file: null,
  previewUrl: 'https://cdn.test/a',
  mediaKey: 'a',
  serverUrl: 'https://cdn.test/a',
  altText: '',
  ownWork: true,
  status: 'ready',
  progress: 1,
  error: null,
  review: 'clear',
  rejection: null,
  existing: false,
  ...over,
});

const written = (over: Partial<Written> = {}): Written => ({
  type: null,
  title: '',
  body: 'Silav',
  source: '',
  meme: false,
  showTitle: false,
  showSource: false,
  pictures: [],
  ...over,
});

const post = (over: Partial<ComposedPost> = {}): ComposedPost => ({
  id: 'post-1',
  authorId: 'me',
  type: 'gotin',
  title: null,
  body: 'Silav',
  media: [{ mediaKey: 'a', url: 'https://cdn.test/a', altText: null, width: 1, height: 1 }],
  meme: false,
  sourceCredit: null,
  status: 'published',
  viewCount: 0,
  commentCount: 0,
  createdAt: '2026-10-14T10:00:00Z',
  publishedAt: '2026-10-14T10:00:00Z',
  ...over,
});

describe('whether a post can go', () => {
  it('lets words go, and says nothing about an empty box beyond marking it empty', () => {
    expect(postCheck(written(), limits, t)).toEqual({ ready: true, empty: false, blocker: null });
    expect(postCheck(written({ body: '' }), limits, t)).toMatchObject({ ready: false, empty: true, blocker: null });
  });

  it('waits for uploads, and says why', () => {
    expect(postCheck(written({ pictures: [picture({ status: 'uploading' })] }), limits, t)).toEqual({
      ready: false,
      empty: false,
      blocker: t('composer.waitUploads'),
    });
  });

  it('turns away a drawing or stickers on the paper once there are pictures', () => {
    const withPicture = written({ pictures: [picture()] });
    expect(postCheck(withPicture, { ...limits, drawn: true }, t)).toMatchObject({ ready: false, blocker: t('composer.drawingNoPictures') });
    expect(postCheck(withPicture, { ...limits, stuckOnPaper: true }, t)).toMatchObject({ ready: false, blocker: t('composer.stickersNoPictures') });
  });
});

describe('the draft kept on this device', () => {
  it('keeps only pictures the server has, and leaves out a hidden title and source', () => {
    const draft = draftOf(
      written({ title: 'Rojek', source: 'Me', pictures: [picture(), picture({ id: 'p2', mediaKey: null, serverUrl: null, status: 'uploading' })] }),
      { paper: [], on: {} },
    );
    expect(draft).toMatchObject({ title: '', sourceCredit: '', pictures: [{ mediaKey: 'a', localUri: 'https://cdn.test/a' }] });
  });
});

describe('an edit', () => {
  it('has changed once its words, pictures or stickers have', () => {
    const before = post();
    expect(editChanged(before, written({ pictures: [picture()] }), false)).toBe(false);
    expect(editChanged(before, written({ body: 'Silav!', pictures: [picture()] }), false)).toBe(true);
    expect(editChanged(before, written(), false)).toBe(true);
    expect(editChanged(before, written({ pictures: [picture()] }), true)).toBe(true);
  });

  it('sends its stickers only once they have changed', () => {
    const w = written({ title: 'Rojek', showTitle: true, pictures: [picture({ altText: ' Snow ' })] });
    const patch = editRequest(post(), w, null);
    expect(patch).toEqual({ type: 'story', title: 'Rojek', body: 'Silav', media: [{ mediaKey: 'a', altText: 'Snow' }], meme: false, sourceCredit: null });
    expect('decor' in patch).toBe(false);
    expect(editRequest(post(), w, []).decor).toBeDefined();
  });
});
