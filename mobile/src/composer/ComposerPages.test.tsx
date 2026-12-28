// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: true, status: 'granted', canAskAgain: true }, async () => undefined] }));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { PAGE_BREAK, POST_PAGES_MAX, postDraftStorageKey, type LetterDecor } from '@kurda/shared';
import { navigation } from '../play/testing/navigation';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { memoryStore } from '../keyboard/deviceStore';
import { resetHardwareBack } from '../navigation/testing/hardwareBack';
import { watchDialogs } from '../testing/dialogs';
import { watchNotices } from '../testing/notices';
import type { ComposerPost } from './api';
import { ComposeScreen, type PickedPicture } from './ComposeScreen';
import { resetLastPaper } from './lastPaper';
import { givePagePictures } from './pagePicture';
import type { PictureUpload } from './upload';

patchReactNativeWeb({ reduceMotion: true });

const DRAFTS = 'GET /me/library/drafts?limit=20';
const KEY = postDraftStorageKey('me');
const pages = (...words: string[]): string => words.join(PAGE_BREAK);

const created = (over: Partial<ComposerPost> = {}): ComposerPost => ({
  id: 'post-1',
  authorId: 'me',
  type: 'gotin',
  title: null,
  body: '',
  status: 'published',
  media: [],
  meme: false,
  sourceCredit: null,
  updatedAt: '2026-10-14T10:00:00.000Z',
  ...over,
});

beforeEach(async () => {
  await resetLastPaper();
  testAuth.user = { ...testAuth.user, id: 'me', knownAdult: undefined, premiumUntil: null };
});
afterEach(() => {
  cleanup();
  resetHardwareBack();
});

type Props = Omit<React.ComponentProps<typeof ComposeScreen>, 'onExit'>;

/** The composer, with a server that takes what is posted. */
async function open(props: Props = {}) {
  const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()), 'PATCH /library/posts/post-1': ok(created()) });
  testAuth.client = client;
  const onExit = vi.fn();
  await act(async () => {
    renderWithProviders(<ComposeScreen onExit={onExit} store={memoryStore()} {...props} />);
  });
  const sent = (method = 'POST') => client.calls.find((c) => c.method === method && c.path.startsWith('/library/posts'))?.body as { body?: string; decor?: LetterDecor; media?: unknown[]; poll?: unknown } | undefined;
  return { onExit, sent };
}
const words = () => screen.getByLabelText('Your post') as HTMLTextAreaElement;
const write = (value: string) => fireEvent.change(words(), { target: { value } });
const newPage = () => fireEvent.click(screen.getByTestId('composer-page-add'));
const page = (n: number) => screen.getByTestId(`composer-page-${n - 1}`);
/** The pages in the bar, by the number each shows, and the one in hand. */
const inBar = () => screen.queryAllByTestId(/^composer-page-\d+$/).map((el) => el.textContent);
const inHand = () => screen.queryAllByTestId(/^composer-page-\d+$/).findIndex((el) => el.getAttribute('aria-selected') === 'true') + 1;
const post = () => fireEvent.click(screen.getByRole('button', { name: 'Post' }));

async function drawLine(): Promise<void> {
  fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
  const sheet = screen.getByTestId('composer-paper-canvas');
  const at = (x: number, y: number) => ({ clientX: x, clientY: y });
  fireEvent.mouseDown(sheet, { ...at(40, 60), button: 0, buttons: 1 });
  for (const [x, y] of [[90, 80], [140, 120]] as const) {
    await new Promise((resolve) => setTimeout(resolve, 3));
    fireEvent.mouseMove(sheet, { ...at(x, y), buttons: 1 });
  }
  fireEvent.mouseUp(sheet, { ...at(140, 120), button: 0 });
  fireEvent.click(sheet);
}

/** Takes one of the choices of the page in hand. */
function choose(dialogs: ReturnType<typeof watchDialogs>, name: string): void {
  const before = dialogs.count();
  fireEvent.click(screen.getByTestId('composer-page-menu'));
  dialogs.press(before, name);
}

describe('a post over several pages', () => {
  it('holds the tools while there is one page, and the pages to turn to once there are two', async () => {
    const { onExit, sent } = await open();
    write('Yek');
    expect(inBar()).toEqual([]);
    newPage();
    expect(words().value).toBe('');
    expect(screen.queryByTestId('composer-tools')).toBeNull();
    expect(inBar()).toEqual(['1', '2']);
    expect(inHand()).toBe(2);
    expect(page(2).getAttribute('aria-label')).toBe('Page 2 of 2');
    write('Du');
    fireEvent.click(page(1));
    expect(words().value).toBe('Yek');
    expect(inHand()).toBe(1);
    // Every page counts against what the post may hold, and a page itself takes nothing.
    expect(screen.getByTestId('composer-count').textContent).toBe('5 / 3,000');
    post();
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(sent()?.body).toBe(pages('Yek', 'Du'));
  });

  it('sends what is drawn on a later page with that page', async () => {
    const { onExit, sent } = await open();
    write('Yek');
    newPage();
    await drawLine();
    fireEvent.click(page(1));
    expect(screen.getByTestId('letter-paper-strokes').querySelectorAll('path')).toHaveLength(0);
    post();
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(sent()?.body).toBe('Yek');
    expect(sent()?.decor?.strokes).toEqual([]);
    expect(sent()?.decor?.pages).toHaveLength(1);
    expect(sent()?.decor?.pages?.[0]?.strokes).toHaveLength(1);
  });

  it('leaves empty pages out, and never makes a second empty one', async () => {
    const { onExit, sent } = await open();
    write('Yek');
    newPage();
    newPage();
    expect(inBar()).toEqual(['1', '2']);
    write(' ');
    newPage();
    expect(inBar()).toEqual(['1', '2']);
    write('Du');
    newPage();
    write('Sê');
    fireEvent.click(page(2));
    write('');
    post();
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(sent()?.body).toBe(pages('Yek', 'Sê'));
  });

  it('moves the page in hand, and asks before a page with something on it is deleted', async () => {
    const dialogs = watchDialogs();
    await open();
    write('Yek');
    newPage();
    write('Du');
    newPage();
    write('Sê');
    choose(dialogs, 'Move earlier');
    expect(inHand()).toBe(2);
    expect(words().value).toBe('Sê');
    fireEvent.click(page(3));
    expect(words().value).toBe('Du');
    fireEvent.click(page(1));
    choose(dialogs, 'Move later');
    expect(words().value).toBe('Yek');
    expect(inHand()).toBe(2);

    choose(dialogs, 'Delete page');
    const asked = dialogs.count() - 1;
    expect(dialogs.title(asked)).toBe('Delete page 2?');
    expect(inBar()).toHaveLength(3);
    dialogs.press(asked, 'Delete');
    expect(inBar()).toEqual(['1', '2']);
    expect(words().value).toBe('Du');
    // An empty page goes without a question, and one page alone brings the tools back.
    write('');
    choose(dialogs, 'Delete page');
    expect(dialogs.count()).toBe(asked + 2);
    expect(screen.getByTestId('composer-tools')).toBeTruthy();
    expect(words().value).toBe('Sê');
  });

  it('stops at the most a post may have, and says so', async () => {
    const said = watchNotices();
    await open();
    for (let n = 1; n < POST_PAGES_MAX; n++) {
      write(`${n}`);
      newPage();
    }
    write('Dawî');
    expect(inBar()).toHaveLength(POST_PAGES_MAX);
    newPage();
    expect(inBar()).toHaveLength(POST_PAGES_MAX);
    expect(said).toHaveBeenCalledWith('A post can have up to 10 pages.');
  });

  it('keeps its pages in the draft, and brings each back with what is on it', async () => {
    const store = memoryStore();
    await open({ store });
    write('Yek');
    newPage();
    write('Du');
    await drawLine();
    await waitFor(() => expect(JSON.parse(store.data.get(KEY)!).decor.pages?.[0]?.strokes).toHaveLength(1));
    cleanup();

    const { onExit, sent } = await open({ store });
    expect(words().value).toBe('Yek');
    fireEvent.click(page(2));
    expect(words().value).toBe('Du');
    expect(screen.getByTestId('letter-paper-strokes').querySelectorAll('path').length).toBeGreaterThan(0);
    post();
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(sent()?.body).toBe(pages('Yek', 'Du'));
    expect(sent()?.decor?.pages?.[0]?.strokes).toHaveLength(1);
  });

  it('gives pictures added to it a page of their own', async () => {
    const kept = { version: 1, type: null, title: '', body: pages('Yek', 'Du'), pictures: [], meme: false, sourceCredit: '', savedAt: Date.now() };
    const p = taken('one', 'two');
    const { onExit, sent } = await open({ store: memoryStore({ [KEY]: JSON.stringify(kept) }), ...p, startWithPictures: true });
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(2));
    await act(async () => undefined);
    expect(inHand()).toBe(2);
    post();
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(sent()?.body).toBe(pages('Yek', '', '', 'Du'));
    expect(sent()?.media).toEqual([{ mediaKey: 'images/one.webp' }, { mediaKey: 'images/two.webp' }]);
    expect(sent()?.decor?.pages?.map((page) => page.picture)).toEqual([0, 1]);
  });
});

/** Pictures chosen from the phone, each uploaded at once. */
function taken(...names: string[]) {
  return {
    pick: vi.fn(async (): Promise<PickedPicture[]> => names.map((name) => ({ uri: `file:///${name}.jpg`, contentType: 'image/jpeg' }))),
    upload: vi.fn(
      async (_client: unknown, { uri }: { uri: string }): Promise<PictureUpload> => ({ ok: true, mediaKey: `images/${uri.slice(8, -4)}.webp`, url: null, width: 800, height: 600, review: 'clear' }),
    ),
  };
}
const kind = (name: 'photo' | 'words' | 'poll') => screen.getByTestId(`composer-kind-${name}`);
const picked = () => within(screen.getByTestId('composer-kinds')).getAllByRole('radio').find((el) => el.getAttribute('aria-checked') === 'true')?.textContent;
const choice = (n: number) => screen.getByTestId(`composer-poll-choice-${n - 1}`);

describe('pages of several kinds', () => {
  it('starts a page as what the last one is, until another kind is chosen', async () => {
    const p = taken('one');
    await open(p);
    write('Yek');
    newPage();
    expect(picked()).toBe('Write');
    fireEvent.click(kind('photo'));
    expect(screen.queryByLabelText('Your post')).toBeNull();
    fireEvent.click(screen.getByTestId('composer-page-library'));
    await waitFor(() => expect(p.upload).toHaveBeenCalled());
    // Nothing is left to choose once something is on the page.
    expect(screen.queryByTestId('composer-kinds')).toBeNull();
    newPage();
    expect(inHand()).toBe(3);
    expect(picked()).toBe('Photo');
    expect(screen.getByTestId('composer-empty-print')).toBeTruthy();
    fireEvent.click(kind('words'));
    write('Sê');
    expect(screen.queryByTestId('composer-kinds')).toBeNull();
  });

  it('takes a photo of both cameras, made on a page of its own, onto the page in hand', async () => {
    navigation.navigate.mockReset();
    const p = taken();
    await open(p);
    write('Yek');
    newPage();
    fireEvent.click(kind('photo'));
    fireEvent.click(screen.getByTestId('composer-page-rubiru'));
    expect(navigation.navigate).toHaveBeenCalledWith('RojMake', { page: true });
    act(() => givePagePictures([{ uri: 'file:///both.jpg', contentType: 'image/jpeg' }]));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    expect(page(2).getAttribute('aria-label')).toBe('Page 2 of 2, Photo');
    expect(screen.queryByTestId('composer-empty-print')).toBeNull();
  });

  it('sends writing, a photo with its caption and a poll, each on its page', async () => {
    const { onExit, sent } = await open(taken('one'));
    write('Yek');
    newPage();
    fireEvent.click(kind('photo'));
    fireEvent.click(screen.getByTestId('composer-page-library'));
    fireEvent.change(await screen.findByPlaceholderText('Add a caption, if you like'), { target: { value: 'Pira me' } });
    newPage();
    fireEvent.click(kind('poll'));
    write('Kîjan?');
    fireEvent.change(choice(1), { target: { value: 'Çay' } });
    fireEvent.change(choice(2), { target: { value: 'Qehwe' } });
    // One poll a post: the next page cannot be another.
    newPage();
    expect(screen.queryByTestId('composer-kind-poll')).toBeNull();
    post();
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(sent()?.body).toBe(pages('Yek', 'Pira me', 'Kîjan?'));
    expect(sent()?.poll).toMatchObject({ choices: ['Çay', 'Qehwe'] });
    expect(sent()?.decor?.pages).toMatchObject([{ picture: 0 }, { poll: true }]);
  });

  it('takes the picture or the poll away with its page, and is one caption again once only pictures are left', async () => {
    const dialogs = watchDialogs();
    const { onExit, sent } = await open(taken('one', 'two'));
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await screen.findByTestId('composer-picture-count');
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    expect(screen.getAllByTestId(/^composer-page-\d+$/)).toHaveLength(3);
    write('Kîjan?');
    const before = dialogs.count();
    fireEvent.click(screen.getByTestId('composer-page-menu'));
    dialogs.press(before, 'Delete page');
    dialogs.press(before + 1, 'Delete');
    expect(screen.queryByTestId('composer-poll')).toBeNull();
    post();
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(sent()?.poll).toBeUndefined();
    expect(sent()?.media).toHaveLength(2);
    expect(sent()?.decor?.pages).toBeUndefined();
  });

  it('comes back from the draft with each page as it was', async () => {
    const store = memoryStore();
    await open({ store, ...taken('one') });
    write('Yek');
    newPage();
    fireEvent.click(kind('photo'));
    fireEvent.click(screen.getByTestId('composer-page-library'));
    await waitFor(() => expect(JSON.parse(store.data.get(KEY) ?? '{}').decor?.pages?.[0]?.picture).toBe(0));
    cleanup();
    await open({ store });
    expect(await screen.findAllByTestId(/^composer-page-\d+$/)).toHaveLength(2);
    expect(page(2).getAttribute('aria-label')).toBe('Page 2 of 2, Photo');
  });
});
