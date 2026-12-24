import { describe, expect, it } from 'vitest';
import {
  POST_ALT_MAX,
  POST_BODY_MAX,
  POST_BODY_MAX_PLUS,
  POST_DRAFT_VERSION,
  SLIDESHOW_MAX_PICTURES,
  checksLeftOf,
  SLIDESHOW_MAX_PICTURES_PLUS,
  slideshowMaxPictures,
  postBodyMax,
  POST_SOURCE_MAX,
  POST_TITLE_MAX,
  canPost,
  checkPostDecor,
  cleanPostText,
  derivePostType,
  emptyPostDraft,
  isEmptyDraft,
  moveStickers,
  paperStickers,
  parsePostDraft,
  pictureUploadPath,
  postDraftStorageKey,
  postProblems,
  postSides,
  postTextLength,
  readPostSides,
  titleRequiredFor,
  toCreatePostRequest,
  type PostDraft,
} from './post-composer.js';
import { DEFAULT_PAPER, checkLetterDecor, isPlainDecor, type LetterDecor, type PaperSticker } from './letter-paper.js';

const picture = (altText = '') => ({ altText });

describe('counting characters the way the server does', () => {
  it('ignores spaces and blank lines at either end', () => {
    expect(postTextLength('  \n Silav \n\n ')).toBe(5);
    expect(postTextLength('')).toBe(0);
    expect(postTextLength(null)).toBe(0);
    expect(postTextLength(undefined)).toBe(0);
  });

  it('keeps the lines inside a poem and drops control characters', () => {
    expect(cleanPostText('Rojek\nbaran\u0007 dibare')).toBe('Rojek\nbaran dibare');
    expect(postTextLength('a\u0000b')).toBe(2);
  });

  it('counts an emoji as two, as `.length` on the server does', () => {
    expect(postTextLength('🌞')).toBe(2);
  });

  it('counts Kurdish letters, composed or not, by code unit', () => {
    expect(postTextLength('ê')).toBe(1);
    expect(postTextLength('ê')).toBe(2);
  });
});

describe('what kind of post it is', () => {
  it('is a gotin without a title and a story with one', () => {
    expect(derivePostType({})).toBe('gotin');
    expect(derivePostType({ title: '   ' })).toBe('gotin');
    expect(derivePostType({ title: 'Bavê min' })).toBe('story');
  });

  it('is a poem only when chosen, and a chosen kind wins', () => {
    expect(derivePostType({ title: 'Helbest', type: 'poem' })).toBe('poem');
    expect(derivePostType({ type: 'story' })).toBe('story');
    expect(derivePostType({ title: 'Navek', type: 'gotin' })).toBe('gotin');
    expect(derivePostType({ title: 'x', type: null })).toBe('story');
  });

  it('asks only a story and a poem for a title', () => {
    expect(titleRequiredFor('gotin')).toBe(false);
    expect(titleRequiredFor('story')).toBe(true);
    expect(titleRequiredFor('poem')).toBe(true);
  });
});

describe('whether a post can be posted', () => {
  it('needs words or a picture', () => {
    expect(canPost({ body: '   ' })).toEqual({ ok: false, problem: { code: 'EMPTY_POST' } });
    expect(canPost({ body: 'Silav!' })).toEqual({ ok: true, type: 'gotin' });
    // pictures alone are a post: the text may be empty when there is one
    expect(canPost({ body: '', pictures: [picture()] })).toEqual({ ok: true, type: 'gotin' });
  });

  it('takes a drawing or a sticker on the paper for something to post, as words are', () => {
    expect(canPost({ body: '', drawn: true })).toEqual({ ok: true, type: 'gotin' });
    expect(canPost({ body: '', stuck: true })).toEqual({ ok: true, type: 'gotin' });
    expect(canPost({ body: ' ', drawn: false, stuck: false })).toEqual({ ok: false, problem: { code: 'EMPTY_POST' } });
  });

  it('refuses a chosen story or poem without a name', () => {
    expect(canPost({ type: 'poem', body: 'rêz' })).toEqual({ ok: false, problem: { code: 'TITLE_REQUIRED' } });
    expect(canPost({ type: 'story', title: '  ', body: 'rêz' })).toEqual({ ok: false, problem: { code: 'TITLE_REQUIRED' } });
    expect(canPost({ type: 'poem', title: 'Nav', body: 'rêz' })).toEqual({ ok: true, type: 'poem' });
  });

  it('allows a slideshow of ten pictures, or thirty for someone with Hevalo+', () => {
    expect([SLIDESHOW_MAX_PICTURES, SLIDESHOW_MAX_PICTURES_PLUS]).toEqual([10, 30]);
    expect([slideshowMaxPictures(false), slideshowMaxPictures(true)]).toEqual([10, 30]);
    const ten = Array.from({ length: 10 }, () => picture());
    expect(canPost({ pictures: ten }).ok).toBe(true);
    expect(canPost({ pictures: [...ten, picture()] })).toEqual({ ok: false, problem: { code: 'TOO_MANY_PICTURES', max: 10 } });
    const thirty = Array.from({ length: 30 }, () => picture());
    expect(canPost({ pictures: thirty }, { maxPictures: slideshowMaxPictures(true) }).ok).toBe(true);
    expect(canPost({ pictures: [...thirty, picture()] }, { maxPictures: 30 })).toEqual({
      ok: false,
      problem: { code: 'TOO_MANY_PICTURES', max: 30 },
    });
  });

  it('allows three thousand characters, or fifty thousand for someone with Hevalo+', () => {
    expect([POST_BODY_MAX, POST_BODY_MAX_PLUS]).toEqual([3_000, 50_000]);
    expect([postBodyMax(false), postBodyMax(true)]).toEqual([3_000, 50_000]);
    expect(canPost({ body: 'x'.repeat(3_001) })).toEqual({ ok: false, problem: { code: 'TOO_LONG', field: 'body', max: 3_000 } });
    expect(canPost({ body: 'x'.repeat(50_000) }, { maxBody: postBodyMax(true) }).ok).toBe(true);
    expect(canPost({ body: 'x'.repeat(50_001) }, { maxBody: 50_000 })).toEqual({
      ok: false,
      problem: { code: 'TOO_LONG', field: 'body', max: 50_000 },
    });
    // the text's own limit leaves the other fields at theirs
    expect(postProblems({ body: 'b', title: 'x'.repeat(POST_TITLE_MAX + 1) }, { maxBody: 50_000 })).toEqual([
      { code: 'TOO_LONG', field: 'title', max: POST_TITLE_MAX },
    ]);
  });

  it('reads how many checks are left from a refused reservation, and nothing else', () => {
    expect(checksLeftOf({ left: 3, limit: 100 })).toBe(3);
    expect(checksLeftOf({ left: 0, limit: 100 })).toBe(0);
    for (const other of [undefined, null, {}, { left: -1 }, { left: '3' }, { left: 1.5 }]) expect(checksLeftOf(other)).toBeNull();
  });

  it('makes only a post with pictures a meme', () => {
    expect(canPost({ body: 'ha ha', meme: true })).toEqual({ ok: false, problem: { code: 'MEME_NEEDS_PICTURE' } });
    expect(canPost({ body: 'ha ha', meme: true, pictures: [picture()] }).ok).toBe(true);
  });

  it('holds every field to its limit, counted trimmed', () => {
    expect(canPost({ body: 'x'.repeat(POST_BODY_MAX) }).ok).toBe(true);
    // padding at the ends is not counted, so it does not push a post over
    expect(canPost({ body: `  ${'x'.repeat(POST_BODY_MAX)}\n\n` }).ok).toBe(true);
    expect(canPost({ body: 'x'.repeat(POST_BODY_MAX + 1) })).toEqual({
      ok: false,
      problem: { code: 'TOO_LONG', field: 'body', max: POST_BODY_MAX },
    });
    expect(postProblems({ title: 'x'.repeat(POST_TITLE_MAX + 1), body: 'b' })).toEqual([
      { code: 'TOO_LONG', field: 'title', max: POST_TITLE_MAX },
    ]);
    expect(postProblems({ body: 'b', sourceCredit: 'x'.repeat(POST_SOURCE_MAX + 1) })).toEqual([
      { code: 'TOO_LONG', field: 'sourceCredit', max: POST_SOURCE_MAX },
    ]);
  });

  it('reports long alt text once, however many pictures have it', () => {
    const long = 'x'.repeat(POST_ALT_MAX + 1);
    expect(postProblems({ pictures: [picture(long), picture(long), picture('ok')] })).toEqual([
      { code: 'TOO_LONG', field: 'altText', max: POST_ALT_MAX },
    ]);
    expect(canPost({ pictures: [picture('x'.repeat(POST_ALT_MAX))] }).ok).toBe(true);
  });

  it('lists every problem, the most fundamental first', () => {
    expect(postProblems({ type: 'story', meme: true }).map((p) => p.code)).toEqual([
      'EMPTY_POST',
      'TITLE_REQUIRED',
      'MEME_NEEDS_PICTURE',
    ]);
  });
});

describe('uploading a picture', () => {
  it('asks for a larger one for a Roj', () => {
    expect(pictureUploadPath()).toBe('/images/upload');
    expect(pictureUploadPath('roj')).toBe('/images/upload?use=roj');
  });
});

describe('drafts on the device', () => {
  const draft = (over: Partial<PostDraft> = {}): PostDraft => ({ ...emptyPostDraft(1000), ...over });

  it('keeps one draft per person', () => {
    expect(postDraftStorageKey('u1')).toBe('composer.draft.v1:u1');
    expect(postDraftStorageKey('u1')).not.toBe(postDraftStorageKey('u2'));
  });

  it('knows an untouched draft from one worth keeping', () => {
    expect(isEmptyDraft(draft())).toBe(true);
    expect(isEmptyDraft(draft({ body: '  ' }))).toBe(true);
    expect(isEmptyDraft(draft({ quoteOf: 'q1' }))).toBe(true);
    expect(isEmptyDraft(draft({ quoteOf: 'q1', body: 'Rast e' }))).toBe(false);
    expect(isEmptyDraft(draft({ title: 'Nav' }))).toBe(false);
    expect(isEmptyDraft(draft({ pictures: [{ mediaKey: null, localUri: 'file:///a.jpg', altText: '' }] }))).toBe(false);
  });

  it('keeps a draft with only a sticker on its paper', () => {
    const decor = { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ kind: 'heart' as const, x: 500, y: 400, size: 170, turn: 0 }] };
    expect(isEmptyDraft(draft({ decor }))).toBe(false);
    expect(isEmptyDraft(draft({ decor: { ...decor, stickers: [] } }))).toBe(true);
  });

  it('reads back what it wrote, from text or a parsed value', () => {
    const d = draft({ type: 'poem', title: 'Nav', body: 'rêz', meme: false, sourceCredit: 'Cegerxwîn' });
    expect(parsePostDraft(JSON.stringify(d))).toEqual(d);
    expect(parsePostDraft(d)).toEqual(d);
  });

  it('answers null for what is not a draft, instead of throwing', () => {
    expect(parsePostDraft('{not json')).toBeNull();
    expect(parsePostDraft(null)).toBeNull();
    expect(parsePostDraft(42)).toBeNull();
    expect(parsePostDraft({ version: POST_DRAFT_VERSION + 1, body: 'x' })).toBeNull();
  });

  it('keeps what it recognises and repairs the rest', () => {
    const parsed = parsePostDraft({
      version: POST_DRAFT_VERSION,
      type: 'essay',
      title: 7,
      body: 'rêz',
      meme: true,
      pictures: [
        { mediaKey: 'image-post/a.webp', altText: 'a' },
        { localUri: 'file:///b.jpg' },
        { altText: 'nothing to show' },
        'junk',
        { mediaKey: 'image-post/c.webp' },
      ],
    });
    expect(parsed).toMatchObject({ type: null, title: '', body: 'rêz', meme: true, sourceCredit: '', savedAt: 0 });
    expect(parsed!.pictures).toEqual([
      { mediaKey: 'image-post/a.webp', localUri: null, altText: 'a' },
      { mediaKey: null, localUri: 'file:///b.jpg', altText: '' },
      { mediaKey: 'image-post/c.webp', localUri: null, altText: '' },
    ]);
  });

  it('keeps no more pictures than anyone may post', () => {
    const pictures = Array.from({ length: 34 }, (_, i) => ({ mediaKey: `image-post/${i}.webp` }));
    const parsed = parsePostDraft({ version: POST_DRAFT_VERSION, body: '', pictures });
    expect(parsed!.pictures).toHaveLength(SLIDESHOW_MAX_PICTURES_PLUS);
    expect(parsed!.pictures[29]!.mediaKey).toBe('image-post/29.webp');
  });

  it('does not keep a meme mark with no picture left to carry it', () => {
    expect(parsePostDraft({ version: POST_DRAFT_VERSION, body: 'x', meme: true })!.meme).toBe(false);
  });
});

describe('the request for a finished draft', () => {
  const base = emptyPostDraft(0);

  it('waits while a picture is still uploading', () => {
    expect(
      toCreatePostRequest({ ...base, pictures: [{ mediaKey: null, localUri: 'file:///a.jpg', altText: '' }] }),
    ).toBeNull();
  });

  it('sends what the counter counted, and leaves empty fields out', () => {
    expect(toCreatePostRequest({ ...base, body: '  Silav  ', title: ' ', sourceCredit: '' })).toEqual({
      type: 'gotin',
      body: 'Silav',
    });
  });

  it('carries the kind, the title, the pictures in order, the meme mark and the credit', () => {
    expect(
      toCreatePostRequest({
        ...base,
        title: ' Çiya ',
        pictures: [
          { mediaKey: 'image-post/1.webp', localUri: null, altText: ' A mountain at dawn ' },
          { mediaKey: 'image-post/2.webp', localUri: null, altText: '' },
        ],
        meme: true,
        sourceCredit: 'Wêne: Rojda',
      }),
    ).toEqual({
      type: 'story',
      title: 'Çiya',
      body: '',
      media: [{ mediaKey: 'image-post/1.webp', altText: 'A mountain at dawn' }, { mediaKey: 'image-post/2.webp' }],
      meme: true,
      sourceCredit: 'Wêne: Rojda',
    });
  });
});

describe('stickers on a post’s pictures', () => {
  const at = (on: number | undefined, kind: PaperSticker['kind'] = 'star'): PaperSticker => ({ kind, x: 300, y: 200, size: 150, turn: 5, ...(on === undefined ? {} : { on }) });
  const decor = (stickers: PaperSticker[]): LetterDecor => ({ paper: DEFAULT_PAPER, strokes: [], notes: [], stickers });

  it('follows each picture to its new place, and comes off with a picture taken away', () => {
    const moved = moveStickers(decor([at(0, 'tea'), at(1, 'heart'), at(2, 'moon')]), ['a', 'b', 'c'], ['c', 'a']);
    expect(moved.stickers).toEqual([at(1, 'tea'), at(0, 'moon')]);
  });

  it('leaves the stickers on the paper where they are, and leaves out a list that empties', () => {
    expect(moveStickers(decor([at(undefined, 'rose'), at(0)]), ['a'], []).stickers).toEqual([at(undefined, 'rose')]);
    const bare = moveStickers(decor([at(0)]), ['a'], ['b']);
    expect(bare).toEqual({ paper: DEFAULT_PAPER, strokes: [], notes: [] });
    expect('stickers' in bare).toBe(false);
    // nothing on a picture, nothing to move
    const still = decor([at(undefined)]);
    expect(moveStickers(still, ['a'], [])).toBe(still);
  });

  it('tells the stickers on the paper from those on pictures', () => {
    expect(paperStickers(decor([at(undefined, 'rose'), at(1)]))).toEqual([at(undefined, 'rose')]);
    expect(paperStickers(null)).toEqual([]);
  });
});

describe('a post with two sides', () => {
  const sides = { front: 'words', ground: 'night' } as const;
  const plain: LetterDecor = { paper: DEFAULT_PAPER, strokes: [], notes: [] };

  it('keeps which side is large and what the words stand on, only with pictures', () => {
    const kept = checkPostDecor({ ...plain, sides }, { pictures: 1 });
    expect(kept.ok && kept.value.sides).toEqual(sides);
    expect(kept.ok && isPlainDecor(kept.value)).toBe(false);
    const written = checkPostDecor({ ...plain, sides }, { pictures: 0 });
    expect(written.ok && 'sides' in written.value).toBe(false);
    // A letter has one side.
    const letter = checkLetterDecor({ ...plain, sides }, { strokes: true });
    expect(letter.ok && 'sides' in letter.value).toBe(false);
  });

  it('refuses sides it does not know, and reads them as none', () => {
    for (const wrong of [{ front: 'both', ground: 'night' }, { front: 'words', ground: 'space' }, { front: 'words' }, 'words', 7]) {
      expect(checkPostDecor({ ...plain, sides: wrong }, { pictures: 1 })).toEqual({ ok: false, problem: 'shape' });
      expect(readPostSides(wrong)).toBeNull();
    }
    expect(checkPostDecor({ ...plain, sides: null }, { pictures: 1 })).toMatchObject({ ok: true });
  });

  it('shows them only when there is something on both', () => {
    const decor = { ...plain, sides };
    expect(postSides({ decor, pictures: 2, words: 'Silav' })).toEqual(sides);
    expect(postSides({ decor, pictures: 0, words: 'Silav' })).toBeNull();
    expect(postSides({ decor, pictures: 2, words: ' \n ' })).toBeNull();
    expect(postSides({ decor: plain, pictures: 2, words: 'Silav' })).toBeNull();
    expect(postSides({ decor: null, pictures: 2, words: 'Silav' })).toBeNull();
  });

  it('keeps them as its pictures move', () => {
    const sticker: PaperSticker = { kind: 'tea', x: 500, y: 700, size: 240, turn: 0, on: 1 };
    expect(moveStickers({ ...plain, sides, stickers: [sticker] }, ['a', 'b'], ['b', 'a'])).toEqual({ ...plain, sides, stickers: [{ ...sticker, on: 0 }] });
    expect(moveStickers({ ...plain, sides, stickers: [sticker] }, ['a', 'b'], ['a'])).toEqual({ ...plain, sides });
  });
});
