import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEFAULT_PAPER, PAPER_RULE, PAPER_TOP, STICKERS_MAX, STICKER_SIZE, postDraftStorageKey, type LetterDecor } from '@kurda/shared';
import { ApiClient } from '../lib/api';
import type { ApiResult, FeedItem } from '../lib/types';
import { PostButton } from '../feed/PostButton';
import { ComposeProvider } from '../feed/compose';
import { FeedCard } from '../feed/FeedCard';
import { usePosted } from '../feed/posted';
import { jsonResponse, renderApp } from '../test/utils';
import { Composer } from './Composer';
import type { ComposedPost } from './types';

const ME = { id: 'me-1', username: 'rojhat', email: 'h@x.test', displayName: null, emailVerified: true };
/** jsdom has no PointerEvent: a mouse event that says which pointer it was and what kind. */
class TestPointerEvent extends MouseEvent {
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    Object.defineProperty(this, 'pointerType', { value: init.pointerType ?? 'mouse', configurable: true });
    Object.defineProperty(this, 'pointerId', { value: init.pointerId ?? 1, configurable: true });
  }
}
beforeAll(() => {
  if (!('PointerEvent' in window)) Object.defineProperty(window, 'PointerEvent', { value: TestPointerEvent, configurable: true });
});

/** Who /me says is signed in, for a test that needs an adult or a member. */
let me: Record<string, unknown> = ME;
const AHEAD = '2099-01-01T00:00:00Z';

interface Call {
  method: string;
  url: string;
  body: unknown;
}

let calls: Call[] = [];
let answers: Record<string, () => Response> = {};
let uploads: string[] = [];
let uploadAnswer: () => ApiResult<unknown> = () => ({
  ok: true,
  data: { imageMediaId: `image-post/${uploads.length}.webp`, url: `https://cdn.test/${uploads.length}.webp`, width: 1280, height: 720 },
});

function stubApi(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const path = url.replace(/^https?:\/\/[^/]+/, '');
      calls.push({ method, url: path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (path === '/me') return jsonResponse(200, { user: me });
      const key = Object.keys(answers).find((k) => `${method} ${path}`.startsWith(k));
      if (key) return answers[key]!();
      if (path.startsWith('/me/library/drafts')) return jsonResponse(200, { posts: [] });
      return jsonResponse(200, {});
    }),
  );
  vi.spyOn(ApiClient.prototype, 'uploadWithProgress').mockImplementation(async (path: string, _blob: Blob, onProgress) => {
    uploads.push(path);
    onProgress(0.5);
    return uploadAnswer() as ApiResult<never>;
  });
}

const posted = (over: Partial<ComposedPost> = {}): ComposedPost => ({
  id: 'post-1',
  authorId: ME.id,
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

const sent = (method: string, prefix: string) => calls.filter((c) => c.method === method && c.url.startsWith(prefix));
const aPicture = (name = 'cira.png') => new File([new Uint8Array([1, 2, 3])], name, { type: 'image/png' });

beforeEach(() => {
  calls = [];
  answers = {};
  me = ME;
  uploads = [];
  uploadAnswer = () => ({
    ok: true,
    data: { imageMediaId: `image-post/${uploads.length}.webp`, url: `https://cdn.test/${uploads.length}.webp`, width: 1280, height: 720 },
  });
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  stubApi();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** The wall's Post button inside the shell's composer, on the wall, telling `onPosted` when a post is made. */
function OnWall({ onPosted = () => undefined }: { onPosted?: () => void }): React.JSX.Element {
  usePosted(onPosted);
  return <PostButton />;
}
const wall = (onPosted?: () => void) => renderApp(<ComposeProvider><OnWall onPosted={onPosted} /></ComposeProvider>, ['/app']);

/** Opens the composer as the wall does: the "+", then Write. */
async function open(onPosted = vi.fn()): Promise<{ onPosted: typeof onPosted }> {
  wall(onPosted);
  await userEvent.click(await screen.findByRole('button', { name: 'Post something' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'Write' }));
  await screen.findByRole('dialog', { name: 'New post' });
  return { onPosted };
}

const box = () => screen.getByRole('textbox', { name: 'What you want to say' });
const postButton = () => within(screen.getByRole('dialog')).getByRole('button', { name: 'Post' });

async function addPictures(...files: File[]): Promise<void> {
  await userEvent.upload(screen.getByLabelText('Picture file'), files);
}

/** jsdom loads no pictures: this one loads at this size. */
function loadPicture(img: HTMLElement, width = 1280, height = 720): void {
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: width });
  Object.defineProperty(img, 'naturalHeight', { configurable: true, value: height });
  fireEvent.load(img);
}

/** Opens picture `n` large for its stickers, from the tool or from its details, and waits for it to load. */
async function stickersOn(n: number, from: HTMLElement): Promise<HTMLElement> {
  await userEvent.click(from);
  const editor = screen.getByRole('region', { name: `Stickers on picture ${n}` });
  loadPicture(within(editor).getByRole('img', { name: `Picture ${n}` }));
  return editor;
}

describe('the composer', () => {
  it('asks nothing first: one box, focused, and Post comes on once there are words', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted());
    const { onPosted } = await open();

    expect(box()).toHaveFocus();
    // No question about the kind of post first.
    expect(screen.queryByText(/what are you posting/i)).not.toBeInTheDocument();
    // Empty, Post stays in reach and says what it waits for.
    expect(postButton()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(postButton());
    await waitFor(() => expect(document.querySelector('.btn-why')).toHaveTextContent('Write something or add a picture first'));
    expect(box()).toHaveFocus();

    await userEvent.type(box(), '  Silav li we!  ');
    expect(postButton()).toBeEnabled();
    await userEvent.click(postButton());

    await waitFor(() => expect(onPosted).toHaveBeenCalled());
    // A gotin: no title, and the text trimmed as the server counts it.
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({ type: 'gotin', body: 'Silav li we!' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(localStorage.getItem(postDraftStorageKey(ME.id))).toBeNull();
  });

  it('makes a story of a post with a title, and a poem when you say so', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted({ type: 'poem' }));
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Add a title' }));
    await userEvent.type(screen.getByLabelText('Title'), 'Çiya');
    await userEvent.type(box(), 'Line one\nLine two');
    expect(screen.getByRole('radio', { name: 'Story' })).toBeChecked();

    await userEvent.click(screen.getByRole('radio', { name: 'Poem' }));
    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({ type: 'poem', title: 'Çiya', body: 'Line one\nLine two' });
  });

  it('says a poem needs its title, beside the button it keeps off', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Add a title' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Poem' }));
    await userEvent.type(box(), 'Words');
    expect(postButton()).toBeDisabled();
    expect(screen.getByText('A story or a poem needs a title.')).toBeInTheDocument();
  });

  it('uploads a picture as soon as it is added, and posts it with no words and its description', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted({ body: '' }));
    await open();
    await addPictures(aPicture());

    expect(uploads).toEqual(['/images/upload']);
    await userEvent.click(await screen.findByRole('button', { name: 'Describe picture 1' }));
    await userEvent.type(screen.getByLabelText('Describe this picture'), 'Snow on the Zagros');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Mark as a meme' }));

    expect(postButton()).toBeEnabled();
    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({
      type: 'gotin',
      body: '',
      media: [{ mediaKey: 'image-post/1.webp', altText: 'Snow on the Zagros' }],
      meme: true,
    });
  });

  it('takes a slideshow of up to ten pictures, counts them against ten, and says so when more are chosen', async () => {
    await open();
    await addPictures(...Array.from({ length: 12 }, (_, i) => aPicture(`${i}.png`)));
    await waitFor(() => expect(uploads).toHaveLength(10));
    // the day's checks for all ten were set aside first, in one request
    expect(sent('POST', '/images/checks').map((c) => c.body)).toEqual([{ count: 10 }]);
    expect(screen.getByText('A post can have up to 10 pictures.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Pictures: 10 of 10' })).toHaveTextContent('10 / 10');
    expect(screen.getByRole('button', { name: 'Add a picture (10 of 10)' })).toBeDisabled();

    // Any picture can be removed at any time.
    await userEvent.click(screen.getByRole('button', { name: 'Remove picture 2' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(9);
    expect(screen.getByRole('button', { name: 'Add a picture (9 of 10)' })).toBeEnabled();
  });

  it('lets someone with Hevalo+ add thirty', async () => {
    me = { ...ME, knownAdult: true, premiumUntil: AHEAD };
    await open();
    expect(await screen.findByRole('button', { name: 'Add a picture (0 of 30)' })).toBeEnabled();
    await addPictures(...Array.from({ length: 31 }, (_, i) => aPicture(`${i}.png`)));
    await waitFor(() => expect(uploads).toHaveLength(30));
    expect(screen.getByRole('img', { name: 'Pictures: 30 of 30' })).toBeInTheDocument();
    // a member is never told about Hevalo+
    expect(screen.queryByText(/Hevalo\+ members can add/)).toBeNull();
  });

  it('uploads a few at a time, and keeps Post off until every one is up', async () => {
    const waiting: Array<() => void> = [];
    vi.spyOn(ApiClient.prototype, 'uploadWithProgress').mockImplementation(
      (path: string) =>
        new Promise((resolve) => {
          uploads.push(path);
          const n = uploads.length;
          waiting.push(() => resolve({ ok: true, data: { imageMediaId: `image-post/${n}.webp`, url: null, width: 1, height: 1 } } as never));
        }),
    );
    await open();
    await userEvent.type(box(), 'Five');
    await addPictures(...Array.from({ length: 5 }, (_, i) => aPicture(`${i}.png`)));
    await waitFor(() => expect(uploads).toHaveLength(3));
    expect(postButton()).toBeDisabled();
    expect(screen.getByText('Wait for the pictures to finish uploading.')).toBeInTheDocument();
    await act(async () => waiting.shift()!());
    await waitFor(() => expect(uploads).toHaveLength(4));
    while (waiting.length > 0) await act(async () => waiting.shift()!());
    await waitFor(() => expect(uploads).toHaveLength(5));
    while (waiting.length > 0) await act(async () => waiting.shift()!());
    await waitFor(() => expect(postButton()).toBeEnabled());
  });

  it('leaves a GIF out when it is added, says why, and adds the rest', async () => {
    const gifBytes = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0]);
    await open();
    // known by its bytes, whatever it is called, and it spends none of the day's checks
    await addPictures(new File([gifBytes], 'renamed.png', { type: 'image/png' }));
    expect(await screen.findByText('GIFs can’t be added to a post.')).toBeInTheDocument();
    expect(sent('POST', '/images/checks')).toHaveLength(0);
    expect(uploads).toHaveLength(0);

    await addPictures(new File([gifBytes], 'dancing.gif', { type: 'image/gif' }), aPicture('cira.png'));
    await waitFor(() => expect(uploads).toHaveLength(1));
    expect(sent('POST', '/images/checks').map((c) => c.body)).toEqual([{ count: 1 }]);
    expect(screen.getByText('GIFs can’t be added to a post.')).toBeInTheDocument();
  });

  it('adds none of a slideshow when fewer checks are left today than it needs, and says how many are', async () => {
    answers['POST /images/checks'] = () => jsonResponse(429, { code: 'RATE_LIMITED', message: 'x', details: { left: 3, limit: 100 } });
    await open();
    await addPictures(aPicture('1.png'), aPicture('2.png'), aPicture('3.png'), aPicture('4.png'), aPicture('5.png'));
    expect(await screen.findByText('Pictures you can still add today: 3. Choose fewer, or add the rest tomorrow.')).toBeInTheDocument();
    expect(uploads).toHaveLength(0);
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);

    answers['POST /images/checks'] = () => jsonResponse(429, { code: 'RATE_LIMITED', message: 'x', details: { left: 0, limit: 100 } });
    await addPictures(aPicture());
    expect(await screen.findByText('That’s all the pictures that can be checked today. You can add more tomorrow.')).toBeInTheDocument();
    expect(uploads).toHaveLength(0);
  });

  it('tells a known adult at ten that Hevalo+ members can add thirty, with the way there', async () => {
    me = { ...ME, knownAdult: true };
    await open();
    await addPictures(...Array.from({ length: 9 }, (_, i) => aPicture(`${i}.png`)));
    await waitFor(() => expect(uploads).toHaveLength(9));
    expect(screen.queryByText(/Hevalo\+ members can add/)).toBeNull();
    await addPictures(aPicture('10.png'));
    expect(await screen.findByText(/Hevalo\+ members can add up to 30 pictures to a post\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About Hevalo+' })).toBeInTheDocument();
  });

  it('opens with the pictures chosen from the “+”, and opens nothing when the picker is closed empty', async () => {
    wall();
    const plus = await screen.findByRole('button', { name: 'Post something' });
    await userEvent.click(plus);
    expect(plus).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Write', 'Choose photos']);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(plus).toHaveFocus();

    const picker = screen.getByLabelText('Choose photos', { selector: 'input' });
    fireEvent.change(picker, { target: { files: [] } });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.upload(picker, [aPicture('a.png'), aPicture('b.png')]);
    await screen.findByRole('dialog', { name: 'New post' });
    await waitFor(() => expect(uploads).toHaveLength(2));
  });

  it('never tells someone under 18 or of unknown age about Hevalo+', async () => {
    for (const who of [{ ...ME, knownAdult: false }, ME]) {
      me = who;
      const { unmount } = wall();
      await userEvent.click(await screen.findByRole('button', { name: 'Post something' }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'Write' }));
      await addPictures(...Array.from({ length: 10 }, (_, i) => aPicture(`${i}.png`)));
      await waitFor(() => expect(screen.getByRole('img', { name: 'Pictures: 10 of 10' })).toBeInTheDocument());
      expect(screen.queryByText(/Hevalo\+/)).toBeNull();
      unmount();
      localStorage.removeItem(postDraftStorageKey(ME.id));
    }
  });

  it('reorders pictures with their arrows, says where one went, and posts them in that order', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted({ body: '' }));
    await open();
    await addPictures(aPicture('a.png'), aPicture('b.png'), aPicture('c.png'));
    await waitFor(() => expect(uploads).toHaveLength(3));
    expect(screen.getByRole('button', { name: 'Move picture 1 earlier' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Move picture 1 later' }));
    expect(screen.getByText('Picture moved to 2 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Move picture 3 earlier' }));
    await waitFor(() => expect(postButton()).toBeEnabled());
    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    const media = (sent('POST', '/library/posts')[0]!.body as { media: Array<{ mediaKey: string }> }).media;
    expect(media.map((m) => m.mediaKey)).toEqual(['image-post/2.webp', 'image-post/3.webp', 'image-post/1.webp']);
  });

  it('moves a picture dragged over another to its place', async () => {
    await open();
    await addPictures(aPicture('a.png'), aPicture('b.png'), aPicture('c.png'));
    await waitFor(() => expect(uploads).toHaveLength(3));
    const tiles = screen.getAllByRole('listitem');
    // jsdom has no layout: three tiles side by side, a hundred pixels each
    tiles.forEach((tile, i) => {
      tile.getBoundingClientRect = () => ({ left: i * 100, right: i * 100 + 99, top: 0, bottom: 99, width: 99, height: 99, x: i * 100, y: 0, toJSON: () => ({}) });
    });
    const first = tiles[0]!.querySelector('img')!;
    const pointer = (type: string, x: number) => new PointerEvent(type, { bubbles: true, button: 0, clientX: x, clientY: 50, pointerId: 1, pointerType: 'mouse' });
    act(() => {
      first.dispatchEvent(pointer('pointerdown', 50));
    });
    // each move is drawn before the next, as a browser does
    for (const [type, x] of [['pointermove', 60], ['pointermove', 250], ['pointerup', 250]] as const) {
      act(() => {
        window.dispatchEvent(pointer(type, x));
      });
    }
    const order = screen.getAllByRole('listitem').map((li) => li.querySelector('img')!.getAttribute('alt'));
    expect(order).toEqual(['Picture 1', 'Picture 2', 'Picture 3']);
    expect(screen.getAllByRole('listitem')[2]!.querySelector('img')!.getAttribute('src')).toBe(tiles[0]!.querySelector('img')!.getAttribute('src'));
    expect(screen.getByText('Picture moved to 3 of 3')).toBeInTheDocument();
  });

  it('puts stickers on the paper of a post without pictures, and posts them with it', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted());
    await open();
    await userEvent.type(box(), 'Silav');
    const tool = screen.getByRole('button', { name: 'Add stickers' });
    await userEvent.click(tool);
    expect(tool).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Kurdish' }));
    await userEvent.click(screen.getByRole('button', { name: 'Glass of tea' }));
    const tea = screen.getByRole('button', { name: 'Sticker: Glass of tea' });
    expect(tea).toHaveAttribute('aria-pressed', 'true');
    // the words are on the paper under it
    expect(screen.getByRole('group', { name: 'Stickers on your paper' }).closest('.paper-sheet')).toHaveTextContent('Silav');
    fireEvent.keyDown(tea, { key: 'ArrowDown' });
    // Escape lets the sticker go and leaves the composer open
    await userEvent.keyboard('{Escape}');
    expect(tea).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({
      type: 'gotin',
      body: 'Silav',
      decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ kind: 'tea', x: 500, y: PAPER_TOP + PAPER_RULE * 3 + 8, size: STICKER_SIZE, turn: -6 }] },
    });
  });

  it('keeps stickers on the paper off a post with pictures, and says why until they are taken off', async () => {
    await open();
    await userEvent.type(box(), 'Silav');
    await userEvent.click(screen.getByRole('button', { name: 'Add stickers' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hevalo the deer' }));
    await addPictures(aPicture());
    await waitFor(() => expect(uploads).toHaveLength(1));
    expect(screen.getByText('Stickers on the paper can’t go with pictures. Take them off, or put them on a picture instead.')).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
    // the tray is put away, and the one on the paper can still be taken off
    expect(screen.queryByRole('radio', { name: 'Kurdish' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Sticker: Hevalo the deer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Take the sticker off' }));
    await waitFor(() => expect(postButton()).toBeEnabled());
  });

  it('puts stickers on a picture opened large, which go where it goes and leave with it', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted({ body: '' }));
    await open();
    await addPictures(aPicture('a.png'), aPicture('b.png'), aPicture('c.png'));
    await waitFor(() => expect(uploads).toHaveLength(3));

    // the tool opens the first picture
    const first = await stickersOn(1, screen.getByRole('button', { name: 'Add stickers' }));
    expect(screen.getByRole('heading', { name: 'Stickers on picture 1' })).toBeInTheDocument();
    await userEvent.click(within(first).getByRole('radio', { name: 'Kurdish' }));
    await userEvent.click(within(first).getByRole('button', { name: 'Glass of tea' }));
    expect(within(first).getByRole('button', { name: 'Sticker: Glass of tea' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(first).getByRole('button', { name: 'Done' }));

    // and a picture's details open that one
    await userEvent.click(screen.getByRole('button', { name: 'Describe picture 3' }));
    const third = await stickersOn(3, screen.getByRole('button', { name: 'Stickers' }));
    await userEvent.click(within(third).getByRole('button', { name: 'Hevalo the deer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('region', { name: 'Stickers on picture 3' })).toBeNull();

    // each tile shows its own stickers, cropped as the picture is
    const tiles = screen.getAllByRole('listitem');
    tiles.forEach((tile) => loadPicture(tile.querySelector('img')!));
    expect(tiles.map((tile) => tile.querySelectorAll('.stk-over.is-cover img').length)).toEqual([1, 0, 1]);

    await userEvent.click(screen.getByRole('button', { name: 'Move picture 1 later' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove picture 3' }));
    await waitFor(() => expect(postButton()).toBeEnabled());
    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    const body = sent('POST', '/library/posts')[0]!.body as { media: Array<{ mediaKey: string }>; decor: LetterDecor };
    expect(body.media.map((m) => m.mediaKey)).toEqual(['image-post/2.webp', 'image-post/1.webp']);
    expect(body.decor).toEqual({ paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ kind: 'tea', x: 500, y: 282, size: STICKER_SIZE, turn: -6, on: 1 }] });
  });

  it('keeps the stickers in the draft on this device, on the pictures the server has', async () => {
    await open();
    await addPictures(aPicture());
    await waitFor(() => expect(uploads).toHaveLength(1));
    const editor = await stickersOn(1, screen.getByRole('button', { name: 'Add stickers' }));
    await userEvent.click(within(editor).getByRole('button', { name: 'Hevalo the deer' }));
    await waitFor(() => expect(localStorage.getItem(postDraftStorageKey(ME.id))).toContain('"kind":"hevalo"'));
    const kept = JSON.parse(localStorage.getItem(postDraftStorageKey(ME.id))!) as { decor: LetterDecor };
    expect(kept.decor.stickers).toEqual([{ kind: 'hevalo', x: 500, y: 282, size: STICKER_SIZE, turn: -6, on: 0 }]);
  });

  it('says how many stickers a post may carry when the server refuses more', async () => {
    answers['POST /library/posts'] = () => jsonResponse(422, { code: 'DECOR_TOO_MANY_STICKERS', message: 'refused' });
    await open();
    await userEvent.type(box(), 'Silav');
    await userEvent.click(postButton());
    expect(await screen.findByText(`A post can carry up to ${STICKERS_MAX} stickers.`)).toBeInTheDocument();
  });

  it('says why an upload failed, keeps Post off, and tries again on request', async () => {
    uploadAnswer = () => ({ ok: false, error: { kind: 'client', code: 'UPLOAD_TOO_LARGE', message: 'too big', status: 413 } });
    await open();
    await userEvent.type(box(), 'With a picture');
    await addPictures(aPicture());

    expect(await screen.findByText('This picture is too big. Try a smaller one.')).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
    expect(screen.getByText('A picture didn’t upload. Try it again, or remove it.')).toBeInTheDocument();

    uploadAnswer = () => ({ ok: true, data: { imageMediaId: 'image-post/ok.webp', url: 'https://cdn.test/ok.webp', width: 1, height: 1 } });
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(postButton()).toBeEnabled());
  });

  it('posts a picture the check holds for a person, saying it is checked before others see it', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted({ review: 'held' }));
    uploadAnswer = () => ({
      ok: true,
      data: { imageMediaId: 'image-post/held.webp', url: 'https://private.test/held.webp?sig=1', width: 800, height: 600, review: 'held' },
    });
    const { onPosted } = await open();
    await addPictures(aPicture());

    const note = await screen.findByText('Checked before others see it');
    // The picture still shows to its author, from the private link, and its tile is tied to the note.
    expect(screen.getByRole('img', { name: 'Picture 1' })).toHaveAttribute('src', expect.stringMatching(/^blob:|private\.test/));
    expect(screen.getByRole('listitem')).toHaveAttribute('aria-describedby', note.id);
    expect(postButton()).toBeEnabled();
    await userEvent.click(postButton());
    await waitFor(() => expect(onPosted).toHaveBeenCalled());
    expect(sent('POST', '/library/posts')[0]!.body).toMatchObject({ media: [{ mediaKey: 'image-post/held.webp' }] });
  });

  it('says nothing of a check for a picture that is clear', async () => {
    uploadAnswer = () => ({ ok: true, data: { imageMediaId: 'image-post/ok.webp', url: 'https://cdn.test/ok.webp', width: 1, height: 1, review: 'clear' } });
    await open();
    await addPictures(aPicture());
    await waitFor(() => expect(postButton()).toBeEnabled());
    expect(screen.queryByText('Checked before others see it')).not.toBeInTheDocument();
  });

  it('says why a picture was refused, offers a person to ask, and keeps Post off until it is taken out', async () => {
    uploadAnswer = () => ({
      ok: false,
      error: {
        kind: 'client',
        code: 'IMAGE_REJECTED',
        message: 'image rejected',
        status: 422,
        rejection: { code: 'IMAGE_REJECTED', message: 'image rejected', reason: 'violence', reviewId: 'rv-7' },
      },
    });
    await open();
    await userEvent.type(box(), 'Ji şer');
    await addPictures(aPicture());

    expect(await screen.findByText('This picture looks violent or gory, which isn’t allowed on Hevalo.')).toBeInTheDocument();
    expect(screen.queryByText('image rejected')).not.toBeInTheDocument();
    // Trying the same picture again cannot help, so there is no Try again; asking a person can.
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask a person to check' })).toBeInTheDocument();
    expect(postButton()).toBeDisabled();
    expect(screen.getByText('Remove the picture that can’t be shared, then post.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Remove picture 1' }));
    expect(screen.queryByText(/looks violent/)).not.toBeInTheDocument();
    expect(postButton()).toBeEnabled();
  });

  it('always shows the count against three thousand, the way the server counts, and stops at the limit', async () => {
    await open();
    const count = () => screen.getByTestId('composer-count');
    expect(count()).toHaveTextContent('0 / 3,000');
    expect(count()).toHaveTextContent('3,000 characters left');
    // spaces at the ends are not counted
    await act(async () => {
      await userEvent.click(box());
      await userEvent.paste(`  ${'a'.repeat(2_990)}`);
    });
    expect(count()).toHaveTextContent('2,990 / 3,000');
    expect(count()).toHaveTextContent('10 characters left');
    expect(postButton()).toBeEnabled();

    await userEvent.paste('b'.repeat(20));
    expect(count()).toHaveTextContent('3,010 / 3,000');
    expect(count()).toHaveTextContent('10 over the limit');
    expect(count()).toHaveClass('cmp-over');
    expect(postButton()).toBeDisabled();
    expect(screen.getByText('The text is over 3,000 characters.')).toBeInTheDocument();
    // nobody here is known to be an adult, so Hevalo+ is not offered
    expect(screen.queryByTestId('composer-plus-longer')).toBeNull();
  });

  it('tells a known adult at the limit that Hevalo+ members can write fifty thousand', async () => {
    me = { ...ME, knownAdult: true };
    await open();
    await act(async () => {
      await userEvent.click(box());
      await userEvent.paste('a'.repeat(2_999));
    });
    expect(screen.queryByTestId('composer-plus-longer')).toBeNull();
    await userEvent.paste('a');
    expect(screen.getByTestId('composer-plus-longer')).toHaveTextContent('Hevalo+ members can write up to 50,000 characters in a post.');
    expect(within(screen.getByTestId('composer-plus-longer')).getByRole('button', { name: 'About Hevalo+' })).toBeInTheDocument();
  });

  it('lets someone with Hevalo+ write fifty thousand, and never offers it to them', async () => {
    me = { ...ME, knownAdult: true, premiumUntil: AHEAD };
    await open();
    expect(screen.getByTestId('composer-count')).toHaveTextContent('0 / 50,000');
    await act(async () => {
      await userEvent.click(box());
      await userEvent.paste('a'.repeat(50_000));
    });
    expect(postButton()).toBeEnabled();
    await userEvent.paste('a');
    expect(postButton()).toBeDisabled();
    expect(screen.getByText('The text is over 50,000 characters.')).toBeInTheDocument();
    expect(screen.queryByTestId('composer-plus-longer')).toBeNull();
  });

  it('adds a source under the post, and always shows the hint about it', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted());
    await open();
    expect(screen.getByText('Post what you made. Quoting someone? Add the source.')).toBeInTheDocument();
    await userEvent.type(box(), '“Ez im, ez im, ez im Kurd.”');
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Add a source or credit' }));
    await userEvent.type(screen.getByLabelText('Source or credit'), 'Cegerxwîn');
    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    expect(sent('POST', '/library/posts')[0]!.body).toMatchObject({ sourceCredit: 'Cegerxwîn' });
  });

  it('posts with Ctrl+Enter, and shows the server’s refusal in words', async () => {
    answers['POST /library/posts'] = () => jsonResponse(429, { code: 'TRUST_VELOCITY', message: 'slow down' });
    await open();
    await userEvent.type(box(), 'Quickly');
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    expect(await screen.findByRole('alert')).toHaveTextContent('You’re posting quickly for a new account.');
    // Shown once; the polite status line does not repeat it.
    expect(screen.getAllByText(/You’re posting quickly for a new account\./)).toHaveLength(1);
    // Still open, with the words still there.
    expect(box()).toHaveValue('Quickly');
  });

  it('says a limit on posting as a limit, with the way to Account standing', async () => {
    answers['POST /library/posts'] = () => jsonResponse(403, { code: 'MUTED', message: 'muted', details: { scope: 'post', until: null } });
    await open();
    await userEvent.type(box(), 'Silav');
    await userEvent.click(postButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('You can’t post or comment right now.');
    expect(screen.getByRole('link', { name: 'See your account standing' })).toHaveAttribute('href', '/app/settings/standing');
    expect(box()).toHaveValue('Silav');
  });

  it('keeps its own words for a bare MUTED, which is a group’s mute and never a post’s', async () => {
    answers['POST /library/posts'] = () => jsonResponse(403, { code: 'MUTED', message: 'muted' });
    await open();
    await userEvent.type(box(), 'Silav');
    await userEvent.click(postButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('You can’t post right now.');
    expect(screen.queryByRole('link', { name: 'See your account standing' })).toBeNull();
  });

  it('keeps what you wrote on this device, brings it back, and asks before closing', async () => {
    await open();
    await userEvent.type(box(), 'Half a thought');
    await waitFor(() => expect(localStorage.getItem(postDraftStorageKey(ME.id))).toContain('Half a thought'));

    await userEvent.keyboard('{Escape}');
    expect(screen.getByText('Keep this post for later?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep draft' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Post something' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Write' }));
    expect(await screen.findByRole('textbox', { name: 'What you want to say' })).toHaveValue('Half a thought');
    expect(screen.getByText('Your draft is back.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
    expect(localStorage.getItem(postDraftStorageKey(ME.id))).toBeNull();
  });

  it('keeps the last words typed when Keep draft is pressed before the save timer runs', async () => {
    await open();
    await userEvent.type(box(), 'Hevalo');
    await waitFor(() => expect(localStorage.getItem(postDraftStorageKey(ME.id))).toContain('Hevalo'));
    // Typed and closed at once, before the save timer has written it.
    await userEvent.type(box(), ' bijî');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Keep draft' }));
    expect(localStorage.getItem(postDraftStorageKey(ME.id))).toContain('Hevalo bijî');
  });

  it('writes in the words’ own direction, and in the interface’s while the box is empty', async () => {
    await open();
    // Empty, so no dir of its own and the placeholder follows the page's direction.
    expect(box()).not.toHaveAttribute('dir');
    await userEvent.type(box(), 'Silav');
    expect(box()).toHaveAttribute('dir', 'auto');
  });

  it('closes at once when there is nothing to lose', async () => {
    await open();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers to finish a draft the old app saved, and publishes it when done', async () => {
    const old = posted({ id: 'draft-9', type: 'story', title: 'Rojek', body: 'Unfinished', status: 'draft', updatedAt: '2026-09-01T10:00:00Z' });
    answers['GET /me/library/drafts'] = () => jsonResponse(200, { posts: [old] });
    answers['PATCH /library/posts/draft-9'] = () => jsonResponse(200, { ...old, body: 'Finished now' });
    answers['POST /library/posts/draft-9/publish'] = () => jsonResponse(200, { ...old, status: 'published' });
    const { onPosted } = await open();

    await userEvent.click(await screen.findByRole('button', { name: 'Finish one' }));
    await userEvent.click(screen.getByRole('button', { name: /Rojek/ }));
    expect(screen.getByRole('heading', { name: 'Finish your draft' })).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Rojek');

    await userEvent.clear(box());
    await userEvent.type(box(), 'Finished now');
    await userEvent.click(postButton());
    await waitFor(() => expect(onPosted).toHaveBeenCalled());
    expect(sent('PATCH', '/library/posts/draft-9')[0]!.body).toMatchObject({ type: 'story', title: 'Rojek', body: 'Finished now', media: [] });
    expect(sent('POST', '/library/posts/draft-9/publish')).toHaveLength(1);
  });
});

describe('a poll, who may reply, and a quote', () => {
  const choice = (n: number) => screen.getByRole('textbox', { name: `Choice ${n}` });

  it('opens a poll under the words, takes up to four choices, and posts it with how long it stays open', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted());
    await open();
    await userEvent.type(box(), 'Çay an qehwe?');
    await userEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    expect(screen.getByRole('button', { name: 'Add a poll' })).toHaveAttribute('aria-pressed', 'true');
    // Words are written, so the first choice is where the writer goes next.
    await waitFor(() => expect(choice(1)).toHaveFocus());
    expect(box()).toHaveAttribute('placeholder', 'Ask a question…');
    expect(choice(1)).toHaveAttribute('maxLength', '40');
    // The first two cannot be taken away.
    expect(screen.queryByRole('button', { name: 'Remove choice 2' })).toBeNull();

    await userEvent.type(choice(1), 'Çay');
    await userEvent.type(choice(2), 'Qehwe');
    await userEvent.click(screen.getByRole('button', { name: 'Add a choice' }));
    expect(choice(3)).toHaveFocus();
    await userEvent.type(choice(3), 'Av');
    await userEvent.click(screen.getByRole('button', { name: 'Add a choice' }));
    expect(choice(4)).toHaveFocus();
    // Four is all a poll takes.
    expect(screen.queryByRole('button', { name: 'Add a choice' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Remove choice 4' }));
    expect(screen.queryByRole('textbox', { name: 'Choice 4' })).toBeNull();
    expect(choice(3)).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Add a choice' })).toBeInTheDocument();

    const length = screen.getByRole('group', { name: 'Poll length' });
    expect(within(length).getByRole('radio', { name: '1 day' })).toBeChecked();
    await userEvent.click(within(length).getByRole('radio', { name: '3 days' }));
    expect(within(length).getByRole('radio', { name: '3 days' })).toBeChecked();
    expect(within(length).getByRole('radio', { name: '1 week' })).not.toBeChecked();

    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({ type: 'gotin', body: 'Çay an qehwe?', poll: { choices: ['Çay', 'Qehwe', 'Av'], days: 3 } });
  });

  it('starts at the question when the box is empty, and asks for one before Post', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    await waitFor(() => expect(box()).toHaveFocus());
    expect(screen.getByRole('group', { name: 'Poll' })).toBeInTheDocument();
    await userEvent.type(choice(1), 'Erê');
    await userEvent.type(choice(2), 'Na');
    expect(postButton()).toBeDisabled();
    expect(screen.getByText('Write your question above the choices.')).toBeInTheDocument();
    // Pressed again, the tool takes the poll away.
    await userEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    expect(screen.queryByRole('group', { name: 'Poll' })).toBeNull();
  });

  it('keeps pictures and a poll apart, and says why when the other is pressed', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    const photos = screen.getByRole('button', { name: 'Add a picture (0 of 10)' });
    expect(photos).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(photos);
    await waitFor(() => expect(document.querySelector('.btn-why')).toHaveTextContent('Remove the poll to add pictures'));
    // Pictures given another way are turned away too.
    await addPictures(aPicture());
    expect(uploads).toHaveLength(0);

    expect(screen.getByRole('group', { name: 'Poll' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove poll' }));
    expect(screen.queryByRole('group', { name: 'Poll' })).toBeNull();
    await addPictures(aPicture());
    // The tools change in the same render as the picture's tile, which can land after the upload has started.
    await screen.findByRole('button', { name: 'Describe picture 1' });
    expect(uploads).toEqual(['/images/upload']);
    const pollTool = screen.getByRole('button', { name: 'Add a poll' });
    expect(pollTool).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(pollTool);
    await waitFor(() => expect(document.querySelector('.btn-why')).toHaveTextContent('Remove the pictures to add a poll'));
    expect(screen.queryByRole('group', { name: 'Poll' })).toBeNull();
  });

  it('brings a poll back with the draft', async () => {
    await open();
    await userEvent.type(box(), 'Kîjan?');
    await userEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    await userEvent.type(choice(1), 'Çay');
    await userEvent.type(choice(2), 'Qehwe');
    await userEvent.click(screen.getByRole('radio', { name: '1 week' }));
    await waitFor(() => expect(localStorage.getItem(postDraftStorageKey(ME.id))).toContain('Qehwe'));

    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Keep draft' }));
    await userEvent.click(screen.getByRole('button', { name: 'Post something' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Write' }));
    expect(await screen.findByRole('textbox', { name: 'Choice 1' })).toHaveValue('Çay');
    expect(choice(2)).toHaveValue('Qehwe');
    expect(screen.getByRole('radio', { name: '1 week' })).toBeChecked();
  });

  it('sends who may reply, chosen from the chip, and starts the next post there', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted());
    await open();
    await userEvent.type(box(), 'Tenê ji bo hevalan');
    await userEvent.click(screen.getByRole('button', { name: 'Anyone can reply' }));
    const sheet = screen.getByRole('dialog', { name: 'Who can reply and quote' });
    expect(within(sheet).getByRole('radio', { name: 'Anyone' })).toBeChecked();
    expect(within(sheet).getByText('You can always reply to your own post.')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('radio', { name: 'Your friends' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Who can reply and quote' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Friends can reply' })).toBeInTheDocument();

    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({ type: 'gotin', body: 'Tenê ji bo hevalan', replyRule: 'friends' });

    // The next post starts where this one did.
    await userEvent.click(screen.getByRole('button', { name: 'Post something' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Write' }));
    expect(await screen.findByRole('button', { name: 'Friends can reply' })).toBeInTheDocument();
  });

  it('opens who may reply from the ⋯ menu too, and sends nothing for anyone', async () => {
    answers['POST /library/posts'] = () => jsonResponse(201, posted());
    localStorage.setItem(`hevalo_reply_rule:${ME.id}`, 'author');
    await open();
    expect(screen.getByRole('button', { name: 'Only you can reply' })).toBeInTheDocument();
    await userEvent.type(box(), 'Silav');
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Who can reply and quote…' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Who can reply and quote' })).getByRole('radio', { name: 'Anyone' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({ type: 'gotin', body: 'Silav' });
  });

  it('adds and takes away the title from the ⋯ menu, and starts over only on a second press', async () => {
    await open();
    await userEvent.type(box(), 'Kîjan?');
    await userEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Add a title' }));
    await waitFor(() => expect(screen.getByLabelText('Title')).toHaveFocus());
    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Remove the title' }));
    expect(screen.queryByLabelText('Title')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'More options' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start over' }));
    // Asked first: one press changes nothing.
    expect(box()).toHaveValue('Kîjan?');
    await userEvent.click(screen.getByRole('menuitem', { name: /^Start over/ }));
    expect(box()).toHaveValue('');
    expect(screen.queryByRole('group', { name: 'Poll' })).toBeNull();
    expect(localStorage.getItem(postDraftStorageKey(ME.id))).toBeNull();
  });

  it('quotes a post from its repost menu: shows its card, and sends which post it quotes', async () => {
    const quotedPost = posted({ id: 'q-1', authorId: 'a1', author: { id: 'a1', username: 'dilan', avatarUrl: null }, body: 'Rojeke em derketin rê.' });
    answers['GET /library/posts/q-1'] = () => jsonResponse(200, quotedPost);
    answers['POST /library/posts'] = () => jsonResponse(201, posted());
    const card: FeedItem = {
      key: 'library:q-1',
      targetType: 'library',
      id: 'q-1',
      kind: 'gotin',
      author: { id: 'a1', username: 'dilan', avatarUrl: null },
      title: null,
      excerpt: 'Rojeke em derketin rê.',
      imageUrl: null,
      href: '/app/library/q-1',
      viewCount: 0,
      commentCount: 0,
      engagement: { likes: 0, bookmarks: 0, reposts: 0, liked: false, bookmarked: false, reposted: false },
      at: '2026-10-14T10:00:00Z',
    };
    renderApp(<ComposeProvider><FeedCard item={card} /></ComposeProvider>, ['/app']);
    await userEvent.click(await screen.findByRole('button', { name: 'Repost or quote' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Quote' }));
    const dialog = await screen.findByRole('dialog', { name: 'New post' });
    const quote = await waitFor(() => {
      const found = dialog.querySelector<HTMLElement>('.qcard:not(.is-gone)');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(within(quote).getByText('Rojeke em derketin rê.')).toBeInTheDocument();
    expect(within(quote).getByText('@dilan')).toBeInTheDocument();
    // Shown in place, not as a way off the composer.
    expect(within(dialog).queryByRole('link', { name: /dilan/ })).toBeNull();

    await userEvent.type(box(), 'Bixwînin!');
    await userEvent.click(postButton());
    await waitFor(() => expect(sent('POST', '/library/posts')).toHaveLength(1));
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({ type: 'gotin', body: 'Bixwînin!', quoteOf: 'q-1' });
  });

  it('closes at once with a quote and nothing written', async () => {
    answers['GET /library/posts/q-2'] = () => jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
    const onClose = vi.fn();
    renderApp(<Composer quoteOf="q-2" onClose={onClose} onPosted={() => undefined} />);
    expect(await screen.findByText('This post is unavailable.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lets a quote go, and shows one no longer there as gone', async () => {
    answers['GET /library/posts/q-2'] = () => jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
    answers['POST /library/posts'] = () => jsonResponse(201, posted());
    const onPosted = vi.fn();
    renderApp(<Composer quoteOf="q-2" onClose={() => undefined} onPosted={onPosted} />);
    expect(await screen.findByText('This post is unavailable.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Remove quote' }));
    expect(screen.queryByText('This post is unavailable.')).toBeNull();
    expect(box()).toHaveFocus();
    await userEvent.type(box(), 'Silav');
    await userEvent.click(postButton());
    await waitFor(() => expect(onPosted).toHaveBeenCalled());
    expect(sent('POST', '/library/posts')[0]!.body).toEqual({ type: 'gotin', body: 'Silav' });
  });
});

describe('editing a post', () => {
  it('changes the words and a picture’s description, and takes a picture off', async () => {
    const post = posted({
      id: 'p-7',
      body: 'Before',
      media: [
        { mediaKey: 'image-post/a.webp', url: 'https://cdn.test/a.webp', altText: null, width: 1, height: 1 },
        { mediaKey: 'image-post/b.webp', url: 'https://cdn.test/b.webp', altText: 'Old words', width: 1, height: 1 },
      ],
    });
    answers['PATCH /library/posts/p-7'] = () => jsonResponse(200, post);
    const onPosted = vi.fn();
    renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);

    expect(await screen.findByRole('heading', { name: 'Edit post' })).toBeInTheDocument();
    await userEvent.clear(box());
    await userEvent.type(box(), 'After');
    await userEvent.click(screen.getByRole('button', { name: 'Remove picture 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Edit the description of picture 1' }));
    await userEvent.clear(screen.getByLabelText('Describe this picture'));
    await userEvent.type(screen.getByLabelText('Describe this picture'), 'New words');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(onPosted).toHaveBeenCalled());
    expect(sent('PATCH', '/library/posts/p-7')[0]!.body).toEqual({
      type: 'gotin',
      title: null,
      body: 'After',
      media: [{ mediaKey: 'image-post/b.webp', altText: 'New words' }],
      meme: false,
      sourceCredit: null,
    });
    // No picture was uploaded for an edit that only removed one.
    expect(uploads).toHaveLength(0);
  });

  it('shows a poll as it stands, which cannot change, and saves who may reply once changed', async () => {
    const post = posted({
      id: 'p-12',
      body: 'Kîjan?',
      replyRule: 'friends',
      poll: { choices: [{ text: 'Erê', votes: 2 }, { text: 'Na', votes: 1 }], voters: 3, endsAt: AHEAD, ended: false, mine: null, canVote: false },
    });
    answers['PATCH /library/posts/p-12'] = () => jsonResponse(200, post);
    const onPosted = vi.fn();
    renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);
    const locked = await screen.findByRole('group', { name: 'Poll' });
    expect(within(locked).getByText('Erê')).toBeInTheDocument();
    expect(within(locked).queryByRole('textbox')).toBeNull();
    expect(locked).toHaveAccessibleDescription('Polls can’t be changed after posting.');
    // A poll is only added to a new post, and pictures stay off beside it.
    expect(screen.queryByRole('button', { name: 'Add a poll' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add a picture (0 of 10)' })).toHaveAttribute('aria-disabled', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Friends can reply' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Only you' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onPosted).toHaveBeenCalled());
    expect(sent('PATCH', '/library/posts/p-12')[0]!.body).toMatchObject({ body: 'Kîjan?', replyRule: 'author' });
    expect(sent('PATCH', '/library/posts/p-12')[0]!.body).not.toHaveProperty('poll');
  });

  it('keeps a long post editable at its own length after Hevalo+ ends, but no longer', async () => {
    const post = posted({ id: 'p-long', body: 'a'.repeat(4_000) });
    renderApp(<Composer editing={post} onClose={() => undefined} onPosted={() => undefined} />);
    expect(await screen.findByTestId('composer-count')).toHaveTextContent('4,000 / 4,000');
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    await userEvent.type(box(), 'b');
    expect(screen.getByTestId('composer-count')).toHaveTextContent('1 over the limit');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('sends the stickers only once they change, counted along the pictures as they now stand', async () => {
    const rose = { kind: 'rose' as const, x: 300, y: 200, size: 150, turn: 10 };
    const post = posted({
      id: 'p-9',
      body: 'Two',
      media: [
        { mediaKey: 'image-post/a.webp', url: 'https://cdn.test/a.webp', altText: null, width: 1200, height: 900 },
        { mediaKey: 'image-post/b.webp', url: 'https://cdn.test/b.webp', altText: null, width: 1200, height: 900 },
      ],
      decor: { paper: DEFAULT_PAPER, strokes: [], notes: [], stickers: [{ ...rose, on: 1 }] },
    });
    answers['PATCH /library/posts/p-9'] = () => jsonResponse(200, post);
    const onPosted = vi.fn();
    const { unmount } = renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);
    await userEvent.type(await screen.findByRole('textbox', { name: 'What you want to say' }), '!');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onPosted).toHaveBeenCalledTimes(1));
    // untouched, the server moves them with the pictures itself
    expect(sent('PATCH', '/library/posts/p-9')[0]!.body).not.toHaveProperty('decor');
    unmount();

    renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Describe picture 2' }));
    const editor = await stickersOn(2, screen.getByRole('button', { name: 'Stickers' }));
    await userEvent.click(within(editor).getByRole('button', { name: 'Sticker: Rose' }));
    fireEvent.keyDown(within(editor).getByRole('button', { name: 'Sticker: Rose' }), { key: 'ArrowLeft' });
    await userEvent.click(within(editor).getByRole('button', { name: 'Done' }));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    await userEvent.click(screen.getByRole('button', { name: 'Move picture 2 earlier' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onPosted).toHaveBeenCalledTimes(2));
    expect((sent('PATCH', '/library/posts/p-9')[1]!.body as { decor: LetterDecor }).decor).toEqual({
      paper: DEFAULT_PAPER,
      strokes: [],
      notes: [],
      stickers: [{ ...rose, x: 292, on: 0 }],
    });
  });

  it('leaves out a picture moderation took down, and marks one still being checked', async () => {
    const post = posted({
      id: 'p-8',
      body: 'Three',
      media: [
        { mediaKey: 'image-post/a.webp', url: 'https://cdn.test/a.webp', altText: null, width: 1, height: 1, state: 'clear' },
        { mediaKey: 'image-post/b.webp', url: 'https://signed.test/b.webp', altText: null, width: 1, height: 1, state: 'held' },
        { mediaKey: 'image-post/c.webp', url: null, altText: null, width: 1, height: 1, state: 'removed' },
      ],
    });
    answers['PATCH /library/posts/p-8'] = () => jsonResponse(200, post);
    const onPosted = vi.fn();
    renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);
    expect(await screen.findAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Checked before others see it')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Move picture 2 earlier' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onPosted).toHaveBeenCalled());
    expect((sent('PATCH', '/library/posts/p-8')[0]!.body as { media: unknown }).media).toEqual([
      { mediaKey: 'image-post/b.webp' },
      { mediaKey: 'image-post/a.webp' },
    ]);
  });

  it('keeps a slideshow made with Hevalo+ editable after membership ends, up to what it has', async () => {
    const media = Array.from({ length: 14 }, (_, i) => ({
      mediaKey: `image-post/${i}.webp`,
      url: `https://cdn.test/${i}.webp`,
      altText: null,
      width: 1,
      height: 1,
      state: 'clear' as const,
    }));
    renderApp(<Composer editing={posted({ id: 'p-9', media })} onClose={() => undefined} onPosted={() => undefined} />);
    expect(await screen.findByRole('img', { name: 'Pictures: 14 of 14' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a picture (14 of 14)' })).toBeDisabled();
  });

  describe('a post written on paper', () => {
    const decor: LetterDecor = {
      paper: { style: 'margin', tone: 'rose', ink: 'crimson', font: 'hand' },
      strokes: [{ tool: 'crayon', color: 'sun', width: 20, points: [100, 200, 300, 260] }],
      notes: [{ text: 'Bijî!', x: 500, y: 300, size: 'm', color: 'crimson', turn: 3 }],
    };

    it('is edited on its paper, in its face, and the save leaves its paper, face and drawing alone', async () => {
      const post = posted({ id: 'p-10', body: 'Before', decor });
      answers['PATCH /library/posts/p-10'] = () => jsonResponse(200, post);
      const onPosted = vi.fn();
      renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);
      const write = (await screen.findByRole('textbox', { name: 'What you want to say' })).closest<HTMLElement>('.cmp-write')!;
      expect(write).toHaveClass('is-written');
      expect(write.style.getPropertyValue('--sheet')).toBe('#fbeae6');
      expect(write.style.getPropertyValue('--writing-face')).toBe("'Caveat-Regular', var(--font-sans)");
      expect(screen.getByText('The drawing and notes on its paper stay as they are.')).toBeInTheDocument();
      await userEvent.clear(box());
      await userEvent.type(box(), 'After');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(onPosted).toHaveBeenCalled());
      const patch = sent('PATCH', '/library/posts/p-10')[0]!.body;
      expect(patch).toEqual({ type: 'gotin', title: null, body: 'After', media: [], meme: false, sourceCredit: null });
      expect(patch).not.toHaveProperty('decor');
    });

    it('saves a drawing posted alone, though it has no words', async () => {
      const post = posted({ id: 'p-11', body: '', decor: { ...decor, notes: [] } });
      answers['PATCH /library/posts/p-11'] = () => jsonResponse(200, post);
      const onPosted = vi.fn();
      renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);
      const save = await screen.findByRole('button', { name: 'Save' });
      expect(save).toBeEnabled();
      await userEvent.click(save);
      await waitFor(() => expect(onPosted).toHaveBeenCalled());
      expect(sent('PATCH', '/library/posts/p-11')[0]!.body).toMatchObject({ body: '', media: [] });
    });

    it('takes no pictures while there is a drawing on it, and says how to keep the drawing', async () => {
      renderApp(<Composer editing={posted({ id: 'p-12', body: 'Words', decor })} onClose={() => undefined} onPosted={() => undefined} />);
      await screen.findByRole('heading', { name: 'Edit post' });
      await addPictures(aPicture());
      expect(await screen.findByText('A drawing can’t go with pictures. Take the pictures off to keep it.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
      expect(screen.queryByText('The drawing and notes on its paper stay as they are.')).toBeNull();
    });

    it('turns between the pages the phone app wrote, and saves the others as they are', async () => {
      const pages = [{ strokes: [], notes: [{ text: 'Wer!', x: 500, y: 300, size: 'm' as const, color: 'crimson' as const, turn: 0 }] }];
      const post = posted({ id: 'p-14', body: 'First\fSecond', decor: { ...decor, strokes: [], notes: [], pages } });
      answers['PATCH /library/posts/p-14'] = () => jsonResponse(200, post);
      const onPosted = vi.fn();
      renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);
      const second = within(await screen.findByRole('group', { name: 'Pages' })).getByRole('button', { name: 'Page 2 of 2' });
      expect(box()).toHaveValue('First');
      await userEvent.click(second);
      expect(second).toHaveAttribute('aria-current', 'page');
      expect(box()).toHaveValue('Second');
      await userEvent.type(box(), ' one');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(onPosted).toHaveBeenCalled());
      const patch = sent('PATCH', '/library/posts/p-14')[0]!.body;
      expect(patch).toMatchObject({ body: 'First\fSecond one' });
      expect(patch).not.toHaveProperty('decor');
    });

    it('lets a page go that was emptied, and its paper with it', async () => {
      const paper = { ...decor, strokes: [], notes: [] };
      const drawnPage = { strokes: decor.strokes, notes: [] };
      const post = posted({ id: 'p-15', body: 'First\fSecond\fThird', decor: { ...paper, pages: [{ strokes: [], notes: [] }, drawnPage] } });
      answers['PATCH /library/posts/p-15'] = () => jsonResponse(200, post);
      const onPosted = vi.fn();
      renderApp(<Composer editing={post} onClose={() => undefined} onPosted={onPosted} />);
      await userEvent.click(await screen.findByRole('button', { name: 'Page 2 of 3' }));
      await userEvent.clear(box());
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      await waitFor(() => expect(onPosted).toHaveBeenCalled());
      expect(sent('PATCH', '/library/posts/p-15')[0]!.body).toMatchObject({ body: 'First\fThird', decor: { ...paper, pages: [drawnPage] } });
    });

    it('lets a post whose paper is only a face take pictures', async () => {
      const post = posted({ id: 'p-13', body: 'Words', decor: { paper: { style: 'lined', tone: 'cream', ink: 'navy', font: 'book' }, strokes: [], notes: [] } });
      renderApp(<Composer editing={post} onClose={() => undefined} onPosted={() => undefined} />);
      await screen.findByRole('heading', { name: 'Edit post' });
      expect(screen.queryByText('The drawing and notes on its paper stay as they are.')).toBeNull();
      await addPictures(aPicture());
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    });
  });

  it('asks before throwing changes away', async () => {
    const onClose = vi.fn();
    renderApp(<Composer editing={posted({ body: 'Same' })} onClose={onClose} onPosted={() => undefined} />);
    await userEvent.type(await screen.findByRole('textbox', { name: 'What you want to say' }), ' and more');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Throw away your changes?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep writing' }));
    expect(onClose).not.toHaveBeenCalled();
    expect(box()).toHaveValue('Same and more');
  });
});
