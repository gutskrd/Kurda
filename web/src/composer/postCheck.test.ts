import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { translator } from '../i18n/I18nProvider';
import type { ComposerPicture } from './PictureTiles';
import { draftOf, editChanged, editRequest, postCheck, quoteViewOf, type Written } from './postCheck';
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
    expect(postCheck(written(), limits, t, 'en')).toEqual({ ready: true, empty: false, blocker: null });
    expect(postCheck(written({ body: '' }), limits, t, 'en')).toMatchObject({ ready: false, empty: true, blocker: null });
  });

  it('waits for uploads, and says why', () => {
    expect(postCheck(written({ pictures: [picture({ status: 'uploading' })] }), limits, t, 'en')).toEqual({
      ready: false,
      empty: false,
      blocker: t('composer.waitUploads'),
    });
  });

  it('turns away a drawing or stickers on the paper once there are pictures', () => {
    const withPicture = written({ pictures: [picture()] });
    expect(postCheck(withPicture, { ...limits, drawn: true }, t, 'en')).toMatchObject({ ready: false, blocker: t('composer.drawingNoPictures') });
    expect(postCheck(withPicture, { ...limits, stuckOnPaper: true }, t, 'en')).toMatchObject({ ready: false, blocker: t('composer.stickersNoPictures') });
  });
});

describe('a poll', () => {
  const poll = (choices: string[], days: 1 | 3 | 7 = 1) => ({ choices, days });

  it('goes with words and two different choices, and lets an unused third box go', () => {
    expect(postCheck(written({ body: 'Çay an qehwe?', poll: poll(['Çay', 'Qehwe', '']) }), limits, t, 'en')).toEqual({ ready: true, empty: false, blocker: null });
  });

  it('asks for its question rather than calling the post empty', () => {
    expect(postCheck(written({ body: '', poll: poll(['', '']) }), limits, t, 'en')).toEqual({
      ready: false,
      empty: false,
      blocker: 'Write your question above the choices.',
    });
  });

  it('says why its choices are not ready yet', () => {
    const blocker = (choices: string[]) => postCheck(written({ body: 'Kîjan?', poll: poll(choices) }), limits, t, 'en').blocker;
    expect(blocker(['Erê', ''])).toBe('Fill in every choice or remove it.');
    expect(blocker(['Erê', ' erê '])).toBe('Each choice needs to be different.');
  });

  it('is told apart from pictures, as is a poll an edit keeps', () => {
    expect(postCheck(written({ body: 'Kîjan?', pictures: [picture()], keptPoll: ['Erê', 'Na'] }), limits, t, 'en').blocker).toBe(
      'A post can have pictures or a poll, not both.',
    );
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

  it('keeps the poll, who may reply and the quoted post, and no poll beside pictures', () => {
    const poll = { choices: ['Erê', ''], days: 3 as const };
    const draft = draftOf(written({ poll, replyRule: 'friends', quoteOf: 'post-9' }), { paper: [], on: {} });
    expect(draft).toMatchObject({ poll, replyRule: 'friends', quoteOf: 'post-9' });
    expect(draftOf(written({ poll, pictures: [picture()] }), { paper: [], on: {} })).not.toHaveProperty('poll');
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

  it('sends who may reply only once it has changed', () => {
    const before = post({ replyRule: 'friends' });
    const same = written({ pictures: [picture()], replyRule: 'friends' });
    expect(editChanged(before, same, false)).toBe(false);
    expect(editRequest(before, same, null)).not.toHaveProperty('replyRule');
    const changed = written({ pictures: [picture()], replyRule: 'anyone' });
    expect(editChanged(before, changed, false)).toBe(true);
    expect(editRequest(before, changed, null).replyRule).toBe('anyone');
  });
});

describe('the card of a post being quoted', () => {
  const author = { id: 'a1', username: 'dilan', avatarUrl: null };

  it('shows a published post with its first picture, and how many there are', () => {
    const view = quoteViewOf(post({ id: 'q1', author, body: 'Silav', poll: undefined }));
    expect(view).toMatchObject({ gone: false, id: 'q1', author: { username: 'dilan', displayName: null }, excerpt: 'Silav', pictures: 1, poll: false });
    expect(view.gone === false && view.image?.url).toBe('https://cdn.test/a');
  });

  it('is the gone card for a post not published or with no author', () => {
    expect(quoteViewOf(post({ id: 'q2', author, status: 'draft' }))).toEqual({ gone: true, id: 'q2' });
    expect(quoteViewOf(post({ id: 'q3' }))).toEqual({ gone: true, id: 'q3' });
  });
});
