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
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { PAGE_BREAK, POST_PAGES_MAX, postDraftStorageKey, type LetterDecor } from '@kurda/shared';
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
  const sent = (method = 'POST') => client.calls.find((c) => c.method === method && c.path.startsWith('/library/posts'))?.body as { body?: string; decor?: LetterDecor } | undefined;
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

  it('says why a post with a poll has no second page', async () => {
    const said = watchNotices();
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    newPage();
    expect(inBar()).toEqual([]);
    expect(said).toHaveBeenCalledWith(expect.stringMatching(/poll/));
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

  it('makes one caption of its pages when pictures are added', async () => {
    const pick = vi.fn(async (): Promise<PickedPicture[]> => [{ uri: 'file:///one.jpg', contentType: 'image/jpeg' }]);
    const upload = vi.fn(async (): Promise<PictureUpload> => ({ ok: true, mediaKey: 'images/one.webp', url: null, width: 800, height: 600, review: 'clear' }));
    const kept = { version: 1, type: null, title: '', body: pages('Yek', 'Du'), pictures: [], meme: false, sourceCredit: '', savedAt: Date.now() };
    const { onExit, sent } = await open({ store: memoryStore({ [KEY]: JSON.stringify(kept) }), pick, upload, startWithPictures: true });
    await waitFor(() => expect(upload).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByTestId('composer-pages')).toBeNull());
    await act(async () => undefined);
    post();
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(sent()?.body).toBe('Yek\n\nDu');
  });
});
