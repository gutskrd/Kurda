import { describe, expect, it } from 'vitest';
import { DEFAULT_PAPER, PAGE_BREAK, POST_DRAFT_VERSION, STICKER_SIZE, canPost, emptyPostDraft, paperOfPost, type LetterDecor, type PaperSticker, type PostDraft } from '@kurda/shared';
import type { ComposerPost } from './api';
import {
  UPLOAD_KEEP_MS,
  captioned,
  counterFor,
  decorToSend,
  emptyComposer,
  fromPost,
  fromStoredDraft,
  hasChanges,
  isEmptyComposerDraft,
  movePicture,
  postContent,
  readStoredDecor,
  roomForPictures,
  toPostRequest,
  toStoredDraft,
  toUpdateRequest,
  withPictureStickers,
  withPictures,
  withoutEmptyPages,
  type ComposerPicture,
  type ComposerState,
} from './model';

const pic = (over: Partial<ComposerPicture> = {}): ComposerPicture => ({
  id: 'p1',
  mediaKey: 'images/a.webp',
  localUri: 'file:///a.jpg',
  altText: '',
  status: 'done',
  progress: 1,
  error: null,
  existing: false,
  ...over,
});

const post = (over: Partial<ComposerPost> = {}): ComposerPost => ({
  id: 'post-1',
  authorId: 'me',
  type: 'gotin',
  title: null,
  body: 'Dilê min li vir e',
  status: 'published',
  media: [],
  meme: false,
  sourceCredit: null,
  updatedAt: '2026-10-14T10:00:00.000Z',
  ...over,
});

describe('counterFor', () => {
  it('stays quiet until a tenth of the limit is left, counting as the server does', () => {
    expect(counterFor('a'.repeat(179), 200)).toMatchObject({ show: false });
    expect(counterFor('a'.repeat(180), 200)).toEqual({ show: true, left: 20, over: false });
    // Spaces and blank lines at either end are not counted, as on the server.
    expect(counterFor(`  ${'a'.repeat(180)}\n\n`, 200).left).toBe(20);
    expect(counterFor('a'.repeat(203), 200)).toEqual({ show: true, left: -3, over: true });
  });
});

describe('drafts kept on the phone', () => {
  it('keeps a picture’s key only once its upload has finished', () => {
    const state = {
      draft: { ...emptyPostDraft(1), body: 'Silav' },
      pictures: [pic(), pic({ id: 'p2', mediaKey: null, status: 'uploading', progress: 0.4, localUri: 'file:///b.jpg' })],
    };
    const stored = toStoredDraft(state, 5);
    expect(stored.savedAt).toBe(5);
    expect(stored.pictures.map((p) => p.mediaKey)).toEqual(['images/a.webp', null]);
    expect(stored.pictures[1]!.localUri).toBe('file:///b.jpg');
  });

  it('forgets a meme with no picture', () => {
    expect(toStoredDraft({ draft: { ...emptyPostDraft(1), body: 'x', meme: true }, pictures: [] }).meme).toBe(false);
  });

  it('brings a draft back with its uploads, and sends again what was not finished', () => {
    const draft: PostDraft = {
      version: POST_DRAFT_VERSION,
      type: 'poem',
      title: 'Bihar',
      body: 'Gul vebûn',
      pictures: [
        { mediaKey: 'images/a.webp', localUri: 'file:///a.jpg', altText: 'gul' },
        { mediaKey: null, localUri: 'file:///b.jpg', altText: '' },
      ],
      meme: false,
      sourceCredit: '',
      savedAt: 1_000,
    };
    const state = fromStoredDraft(draft, 2_000);
    expect(state.draft.title).toBe('Bihar');
    expect(state.pictures.map((p) => [p.status, p.mediaKey])).toEqual([
      ['done', 'images/a.webp'],
      ['uploading', null],
    ]);
  });

  it('uploads again a picture whose upload the server may already have cleared away, and drops one with no file', () => {
    const draft: PostDraft = {
      ...emptyPostDraft(0),
      pictures: [
        { mediaKey: 'images/a.webp', localUri: 'file:///a.jpg', altText: '' },
        { mediaKey: 'images/b.webp', localUri: null, altText: '' },
      ],
    };
    const state = fromStoredDraft(draft, UPLOAD_KEEP_MS + 1);
    expect(state.pictures).toHaveLength(1);
    expect(state.pictures[0]).toMatchObject({ mediaKey: null, status: 'uploading', localUri: 'file:///a.jpg' });
  });

  it('has room for this person’s own number of pictures', () => {
    expect(roomForPictures(emptyComposer(), 10)).toBe(10);
    expect(roomForPictures({ ...emptyComposer(), pictures: [pic(), pic(), pic()] }, 10)).toBe(7);
    expect(roomForPictures({ ...emptyComposer(), pictures: [pic(), pic(), pic()] }, 30)).toBe(27);
    expect(roomForPictures({ ...emptyComposer(), pictures: Array.from({ length: 12 }, () => pic()) }, 10)).toBe(0);
  });

  it('moves a picture to another place, the rest keeping their order', () => {
    const state = { ...emptyComposer(), pictures: ['a', 'b', 'c', 'd'].map((id) => pic({ id })) };
    expect(movePicture(state, 0, 2).pictures.map((p) => p.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(movePicture(state, 3, 0).pictures.map((p) => p.id)).toEqual(['d', 'a', 'b', 'c']);
    expect(movePicture(state, 1, 9)).toBe(state);
  });
});

describe('editing a post', () => {
  it('opens a post with its pictures already up', () => {
    const state = fromPost(
      post({
        type: 'story',
        title: 'Çîrok',
        media: [{ mediaKey: 'images/a.webp', url: 'https://cdn/a.webp', altText: 'çiya', width: 800, height: 600 }],
        sourceCredit: 'Bavê min',
      }),
    );
    expect(state.draft).toMatchObject({ type: 'story', title: 'Çîrok', sourceCredit: 'Bavê min' });
    expect(state.pictures[0]).toMatchObject({ mediaKey: 'images/a.webp', localUri: 'https://cdn/a.webp', altText: 'çiya', existing: true, status: 'done' });
  });

  it('leaves out a picture moderation took down, which stays with the post, and marks one still being checked', () => {
    const before = post({
      media: [
        { mediaKey: 'k1', url: 'u1', altText: null, width: null, height: null, state: 'clear' },
        { mediaKey: 'k2', url: 'u2', altText: null, width: null, height: null, state: 'held' },
        { mediaKey: 'k3', url: null, altText: null, width: null, height: null, state: 'removed' },
      ],
    });
    const state = fromPost(before);
    expect(state.pictures.map((p) => [p.mediaKey, p.review])).toEqual([
      ['k1', undefined],
      ['k2', 'held'],
    ]);
    // nothing changed, so nothing is sent, though the post has a picture the composer does not show
    expect(toUpdateRequest(before, state)).toEqual({});
    expect(toUpdateRequest(before, movePicture(state, 1, 0))).toEqual({ media: [{ mediaKey: 'k2' }, { mediaKey: 'k1' }] });
  });

  it('sends only what changed', () => {
    const before = post();
    const state = fromPost(before);
    expect(toUpdateRequest(before, state)).toEqual({});
    expect(hasChanges(toUpdateRequest(before, state))).toBe(false);
    state.draft.body = 'Dilê min li wir e';
    expect(toUpdateRequest(before, state)).toEqual({ body: 'Dilê min li wir e' });
  });

  it('turns a gotin into a çîrok when it is given a title, and clears a source', () => {
    const before = post({ sourceCredit: 'Pêşiyan' });
    const state = fromPost(before);
    state.draft.title = 'Navê wê';
    state.draft.sourceCredit = '  ';
    expect(toUpdateRequest(before, state)).toEqual({ type: 'story', title: 'Navê wê', sourceCredit: null });
  });

  it('sends the whole list of pictures when one is added, removed or described', () => {
    const before = post({ media: [{ mediaKey: 'k1', url: 'u1', altText: null, width: null, height: null }] });
    const state = fromPost(before);
    state.pictures[0]!.altText = 'bajar';
    expect(toUpdateRequest(before, state)).toEqual({ media: [{ mediaKey: 'k1', altText: 'bajar' }] });
    state.pictures.push(pic({ id: 'p9', mediaKey: 'k2' }));
    expect(toUpdateRequest(before, state)?.media).toEqual([{ mediaKey: 'k1', altText: 'bajar' }, { mediaKey: 'k2' }]);
    state.pictures = [];
    expect(toUpdateRequest(before, state)).toEqual({ media: [] });
  });

  it('waits while a new picture is still uploading', () => {
    const before = post();
    const state = fromPost(before);
    state.pictures.push(pic({ status: 'uploading', mediaKey: null }));
    expect(toUpdateRequest(before, state)).toBeNull();
    expect(hasChanges(null)).toBe(true);
  });
});

describe('the paper a post is written on', () => {
  const said = { title: '', body: 'Roj baş' };
  const stroke = { tool: 'crayon' as const, color: 'sun' as const, width: 14, points: [120, 300, 300, 340] };
  const note = { text: 'Ha!', x: 400, y: 500, size: 'm' as const, color: 'sea' as const, turn: 3 };
  const drawn: LetterDecor = { paper: { style: 'grid', tone: 'sky', ink: 'teal', font: 'hand' }, strokes: [stroke], notes: [note] };

  it('goes up with its words, however plain, and over pictures as its colour and face only', () => {
    const plain: LetterDecor = { paper: { ...DEFAULT_PAPER, text: 104 }, strokes: [], notes: [] };
    expect(decorToSend({ ...said, decor: null, pictures: [] })).toBeNull();
    expect(decorToSend({ ...said, decor: plain, pictures: [] })).toEqual(plain);
    expect(decorToSend({ ...said, decor: plain, pictures: [pic()] })).toBeNull();
    expect(decorToSend({ ...said, decor: drawn, pictures: [] })).toEqual(drawn);
    expect(decorToSend({ ...said, decor: drawn, pictures: [pic()] })).toEqual({ paper: drawn.paper, strokes: [], notes: [] });
  });

  it('keeps two sides with the draft, and sends them only while there is a picture and something said', () => {
    const sides = { front: 'words' as const };
    const decor: LetterDecor = { paper: DEFAULT_PAPER, strokes: [], notes: [], sides };
    expect(readStoredDecor(decor)).toEqual(decor);
    expect(readStoredDecor({ ...decor, sides: { front: 'both' } })?.sides).toBeUndefined();
    expect(decorToSend({ ...said, decor, pictures: [pic()] })).toEqual(decor);
    expect(decorToSend({ title: 'Çem', body: '', decor, pictures: [pic()] })).toEqual(decor);
    expect(decorToSend({ title: ' ', body: ' ', decor, pictures: [pic()] })).toBeNull();
    expect(decorToSend({ ...said, decor, pictures: [] })).toBeNull();
  });

  it('sends the paper of an edit that only turned the two sides', () => {
    const decor: LetterDecor = { paper: DEFAULT_PAPER, strokes: [], notes: [], sides: { front: 'words' } };
    const before = post({ decor, media: [{ mediaKey: 'k1', url: 'u1', altText: null, width: null, height: null }] });
    const opened = fromPost(before);
    expect(toUpdateRequest(before, opened)).toEqual({});
    const turned: LetterDecor = { ...decor, sides: { front: 'picture' } };
    expect(toUpdateRequest(before, { ...opened, draft: { ...opened.draft, decor: turned } })).toEqual({ decor: turned });
  });

  it('makes a drawing alone a post, but never notes alone or a drawing under pictures', () => {
    const draft: PostDraft = { ...emptyPostDraft(1), decor: drawn };
    expect(canPost(postContent(draft)).ok).toBe(true);
    expect(canPost(postContent({ ...draft, decor: { ...drawn, strokes: [] } })).ok).toBe(false);
    expect(postContent({ ...draft, pictures: [{ mediaKey: 'images/a.webp', localUri: null, altText: '' }] }).drawn).toBe(false);
    expect(toPostRequest(draft)).toEqual({ type: 'gotin', body: '', decor: drawn });
  });

  it('leaves the paper out of an edit that did not touch it, and sends it once it changes', () => {
    const before = post({ decor: drawn });
    const opened = fromPost(before);
    expect(toUpdateRequest(before, { ...opened, draft: { ...opened.draft, body: 'Niha' } })).toEqual({ body: 'Niha' });
    const typed = { ...drawn, paper: { ...drawn.paper, font: 'typewriter' as const } };
    expect(toUpdateRequest(before, { ...opened, draft: { ...opened.draft, decor: typed } })).toEqual({ decor: typed });
    // Its words growing, and so written smaller, are no change of paper.
    const smaller = { ...drawn, paper: { ...drawn.paper, text: 60 } };
    expect(toUpdateRequest(before, { ...opened, draft: { ...opened.draft, decor: smaller } })).toEqual({});
    // A post without a paper opens on the ready-made one it is shown on, and sends one only when another is chosen.
    const bare = post({ decor: null });
    const shown = fromPost(bare);
    expect(shown.draft.decor?.paper).toEqual(paperOfPost({ id: bare.id }));
    expect(toUpdateRequest(bare, shown)).toEqual({});
    expect(toUpdateRequest(bare, { ...shown, draft: { ...shown.draft, decor: typed } })).toEqual({ decor: typed });
  });

  it('reads a kept paper back leniently, leaving out what is not a line or a note', () => {
    expect(readStoredDecor(null)).toBeNull();
    expect(readStoredDecor({ paper: { style: 'wavy', tone: 'cream', ink: 'navy' } })).toBeNull();
    const back = readStoredDecor({ ...drawn, strokes: [stroke, { tool: 'laser', color: 'sun', width: 3, points: [1, 2] }, { ...stroke, points: [1, 2, 3] }], notes: [note, { text: 7 }] });
    expect(back).toEqual(drawn);
    expect(readStoredDecor({ paper: { ...DEFAULT_PAPER, font: 'clean' } })).toEqual({ paper: DEFAULT_PAPER, strokes: [], notes: [] });
  });
});

describe('a text over several pages', () => {
  const line = { tool: 'pen' as const, color: 'navy' as const, width: 4, points: [100, 900, 300, 950] };
  const sticker: PaperSticker = { kind: 'rose', x: 500, y: 700, size: STICKER_SIZE, turn: 0 };
  const second = { strokes: [line], notes: [], stickers: [sticker] };
  const decor: LetterDecor = { paper: DEFAULT_PAPER, strokes: [], notes: [], pages: [second] };
  const body = `Yek${PAGE_BREAK}Du`;
  const draft: PostDraft = { ...emptyPostDraft(1), body, decor };

  it('goes up with what is on each page, and as one caption without it under pictures', () => {
    expect(toPostRequest(draft)).toMatchObject({ body, decor });
    expect(decorToSend({ ...draft, pictures: [pic()] })).toBeNull();
    const state = captioned({ draft, pictures: [pic()] });
    expect(state.draft.body).toBe('Yek\n\nDu');
    expect(captioned({ draft, pictures: [] }).draft.body).toBe(body);
  });

  it('is kept in the draft on the phone and read back whole', () => {
    expect(readStoredDecor(decor)).toEqual(decor);
    expect(fromStoredDraft(draft).draft).toMatchObject({ body, decor });
    // A page with only a drawing has a place among the words too.
    expect(fromStoredDraft({ ...draft, body: 'Yek' }).draft.body).toBe(`Yek${PAGE_BREAK}`);
  });

  it('is posted without its empty pages, and what is drawn stays with its words', () => {
    const gap: PostDraft = { ...draft, body: `Yek${PAGE_BREAK}${PAGE_BREAK}Sê`, decor: { ...decor, pages: [{ strokes: [], notes: [] }, second] } };
    expect(withoutEmptyPages(gap)).toMatchObject({ body: `Yek${PAGE_BREAK}Sê`, decor: { pages: [second] } });
    expect(withoutEmptyPages({ ...draft, body: 'Yek', decor: { ...decor, pages: undefined } }).body).toBe('Yek');
  });

  it('is a post by a drawing or a sticker on any page', () => {
    const wordless = { ...draft, body: PAGE_BREAK };
    expect(canPost(postContent(wordless)).ok).toBe(true);
    expect(postContent({ ...wordless, decor: { ...decor, pages: [{ strokes: [], notes: [], stickers: [sticker] }] } }).stuck).toBe(true);
  });

  it('is edited page by page, sending its paper only when something on a page changed', () => {
    const before = post({ body, decor });
    const opened = fromPost(before);
    expect(opened.draft.body).toBe(body);
    expect(toUpdateRequest(before, opened)).toEqual({});
    const bare: LetterDecor = { ...decor, pages: [{ ...second, strokes: [] }] };
    expect(toUpdateRequest(before, { ...opened, draft: { ...opened.draft, decor: bare } })).toEqual({ decor: bare });
  });
});

describe('stickers on a post', () => {
  const said = { title: '', body: 'Roj baş' };
  const tea: PaperSticker = { kind: 'tea', x: 500, y: 600, size: 170, turn: -6 };
  const moon: PaperSticker = { kind: 'moon', x: 300, y: 200, size: 220, turn: 12 };
  const rose: PaperSticker = { kind: 'rose', x: 700, y: 900, size: 150, turn: 0 };
  const plain = (stickers: PaperSticker[]): LetterDecor => ({ paper: DEFAULT_PAPER, strokes: [], notes: [], stickers });
  /** A post of three pictures, the first and last with a sticker each, and a sticker left on the paper from before them. */
  const three = (): ComposerState => ({
    draft: { ...emptyPostDraft(1), decor: plain([tea]) },
    pictures: [pic({ id: 'a', mediaKey: 'k/a', stickers: [moon] }), pic({ id: 'b', mediaKey: 'k/b' }), pic({ id: 'c', mediaKey: 'k/c', stickers: [rose] })],
  });
  const sent = (state: ComposerState) => toPostRequest(withPictures(withPictureStickers(state)))?.decor?.stickers;

  it('sends the stickers on the paper of a post without pictures, and over pictures only those on the pictures', () => {
    expect(decorToSend({ ...said, decor: plain([tea, { ...moon, on: 0 }]), pictures: [] })).toEqual(plain([tea]));
    expect(decorToSend({ ...said, decor: plain([tea, { ...moon, on: 0 }, { ...rose, on: 3 }]), pictures: [pic()] })).toEqual(plain([{ ...moon, on: 0 }]));
    // Stickers on the paper alone add nothing under pictures, so the paper goes up as none.
    expect(decorToSend({ ...said, decor: plain([tea]), pictures: [pic()] })).toBeNull();
    // A sheet with only a sticker on it is a post, as a drawing is; under pictures, stickers on the paper make nothing.
    expect(canPost(postContent({ ...emptyPostDraft(1), decor: plain([tea]) })).ok).toBe(true);
    expect(postContent({ ...emptyPostDraft(1), decor: plain([tea]), pictures: [{ mediaKey: 'k/a', localUri: null, altText: '' }] }).stuck).toBe(false);
  });

  it('numbers each picture’s stickers by its place as the post goes up, so they follow it when it moves or is taken out', () => {
    expect(sent(three())).toEqual([
      { ...moon, on: 0 },
      { ...rose, on: 2 },
    ]);
    expect(sent(movePicture(three(), 2, 0))).toEqual([
      { ...rose, on: 0 },
      { ...moon, on: 1 },
    ]);
    expect(sent({ ...three(), pictures: three().pictures.filter((p) => p.id !== 'a') })).toEqual([{ ...rose, on: 1 }]);
    // With every picture taken out, the stickers on the paper are back.
    expect(sent({ ...three(), pictures: [] })).toEqual([tea]);
  });

  it('keeps each picture’s stickers in its draft, and brings them back on it, the paper keeping its own', () => {
    const kept = toStoredDraft(withPictureStickers(three()), 5);
    expect(kept.decor?.stickers).toEqual([tea, { ...moon, on: 0 }, { ...rose, on: 2 }]);
    const back = fromStoredDraft(kept, 10);
    expect(back.pictures.map((p) => p.stickers)).toEqual([[moon], undefined, [rose]]);
    expect(back.draft.decor?.stickers).toEqual([tea]);
    // A picture that could not come back takes its stickers with it, and the rest are numbered afresh.
    const lost = fromStoredDraft({ ...kept, pictures: kept.pictures.map((p, i) => (i === 0 ? { ...p, mediaKey: null, localUri: null } : p)) }, 10);
    expect(withPictureStickers(lost).draft.decor?.stickers).toEqual([tea, { ...rose, on: 1 }]);
  });

  it('opens an edited post with each picture’s stickers on it, and sends its paper only once they change', () => {
    const before = post({
      media: [
        { mediaKey: 'k1', url: 'u1', altText: null, width: 800, height: 600 },
        { mediaKey: 'k2', url: 'u2', altText: null, width: 600, height: 800 },
      ],
      decor: plain([{ ...moon, on: 1 }]),
    });
    const opened = fromPost(before);
    expect(opened.pictures.map((p) => [p.stickers, p.aspect])).toEqual([
      [undefined, 800 / 600],
      [[moon], 600 / 800],
    ]);
    expect(opened.draft.decor?.stickers).toBeUndefined();
    expect(toUpdateRequest(before, withPictureStickers(opened))).toEqual({});
    // A sticker moved on its picture sends the paper again, and the pictures stay as they are.
    const moved = { ...opened, pictures: opened.pictures.map((p, i) => (i === 1 ? { ...p, stickers: [{ ...moon, x: 320 }] } : p)) };
    expect(toUpdateRequest(before, withPictureStickers(moved))).toEqual({ decor: plain([{ ...moon, x: 320, on: 1 }]) });
  });

  it('reads kept stickers back leniently, and keeps a draft that holds only stickers', () => {
    const odd = [{ ...rose, kind: 'unknown' }, { ...rose, on: -1 }, { ...rose, on: 1.5 }, { ...rose, x: 'far' }, 'rose'];
    expect(readStoredDecor({ ...plain([tea, { ...moon, on: 1 }]), stickers: [tea, { ...moon, on: 1 }, ...odd] })).toEqual(plain([tea, { ...moon, on: 1 }]));
    expect(readStoredDecor({ paper: DEFAULT_PAPER, strokes: [], notes: [] })).toEqual({ paper: DEFAULT_PAPER, strokes: [], notes: [] });
    expect(isEmptyComposerDraft({ ...emptyPostDraft(1), decor: plain([tea]) })).toBe(false);
    expect(isEmptyComposerDraft({ ...emptyPostDraft(1), decor: { paper: DEFAULT_PAPER, strokes: [], notes: [] } })).toBe(true);
  });
});

describe('a poll, and who may reply', () => {
  const written = (over: Partial<PostDraft> = {}): PostDraft => ({ ...emptyPostDraft(0), body: 'Kîjan çêtir e?', ...over });

  it('sends the poll with its length, letting an unused third choice go', () => {
    const draft = written({ poll: { choices: [' Çay ', 'Qehwe', ''], days: 3 } });
    expect(toPostRequest(draft)).toEqual({ type: 'gotin', body: 'Kîjan çêtir e?', poll: { choices: ['Çay', 'Qehwe'], days: 3 }, decor: null });
    // The checks read the poll as it will go, so the empty third box does not hold Post back.
    expect(canPost(postContent(draft))).toEqual({ ok: true, type: 'gotin' });
  });

  it('holds a poll back for a missing question or an empty choice, as the server would', () => {
    expect(canPost(postContent(written({ body: '', poll: { choices: ['Çay', 'Qehwe'], days: 1 } })))).toEqual({ ok: false, problem: { code: 'POLL_NEEDS_QUESTION' } });
    expect(canPost(postContent(written({ poll: { choices: ['Çay', ''], days: 1 } })))).toEqual({ ok: false, problem: { code: 'POLL_INVALID', problem: 'empty' } });
    expect(canPost(postContent(written({ poll: { choices: ['Çay', 'çay'], days: 1 } })))).toMatchObject({ ok: false, problem: { code: 'POLL_INVALID' } });
  });

  it('sends who may reply only when it is not everyone', () => {
    expect(toPostRequest(written({ replyRule: 'anyone' }))).toEqual({ type: 'gotin', body: 'Kîjan çêtir e?', decor: null });
    expect(toPostRequest(written({ replyRule: 'friends' }))).toEqual({ type: 'gotin', body: 'Kîjan çêtir e?', replyRule: 'friends', decor: null });
  });

  it('keeps the poll and the rule in the draft on the phone', () => {
    const state: ComposerState = { draft: written({ poll: { choices: ['Çay', ''], days: 7 }, replyRule: 'author' }), pictures: [] };
    const back = fromStoredDraft(toStoredDraft(state, 5), 5);
    expect(back.draft).toMatchObject({ poll: { choices: ['Çay', ''], days: 7 }, replyRule: 'author' });
    // A poll alone, without a word written in it, is nothing to keep.
    expect(isEmptyComposerDraft({ ...emptyPostDraft(0), poll: { choices: ['', ''], days: 1 } })).toBe(true);
  });

  it('changes who may reply on an edit, and only when it changed', () => {
    const before = post({ body: 'Silav', replyRule: 'friends' });
    const opened = fromPost(before);
    expect(opened.draft.replyRule).toBe('friends');
    expect(toUpdateRequest(before, opened)).toEqual({});
    expect(toUpdateRequest(before, { ...opened, draft: { ...opened.draft, replyRule: 'author' } })).toEqual({ replyRule: 'author' });
    // A post from before the rule was is open to anyone.
    const older = post({ body: 'Silav' });
    expect(fromPost(older).draft.replyRule).toBe('anyone');
    expect(toUpdateRequest(older, fromPost(older))).toEqual({});
  });
});
