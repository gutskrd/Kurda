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
const check = vi.hoisted(() => ({ known: true, allows: true, asked: 0 }));
vi.mock('../legal/pictureCheck', () => ({ pictureCheckAllowed: () => check.known, allowsPictureCheck: async () => { check.asked += 1; return check.allows; } }));
/** The camera as the composer opens it: allowed, ready when a test says so, and a photo on each press. */
const camera = vi.hoisted(() => ({
  take: vi.fn(async (_options?: unknown) => ({ uri: 'file:///cache/Camera/shot.jpg', width: 1536, height: 2048 })),
  view: null as null | { onCameraReady?: () => void },
}));
vi.mock('expo-camera', async () => {
  const { useImperativeHandle } = await import('react');
  return {
    CameraView: (props: { onCameraReady?: () => void; ref?: React.Ref<unknown> }) => {
      camera.view = props;
      useImperativeHandle(props.ref, () => ({ takePictureAsync: camera.take }));
      return null;
    },
    useCameraPermissions: () => [{ granted: true, status: 'granted', canAskAgain: true }, async () => undefined, async () => undefined],
  };
});
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
import { Platform } from 'react-native';
import { AccessibilityInfo } from 'react-native';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_PAPER, PICTURE_CHECKS_PATH, READY_PAPERS, STICKERS_MAX, STICKER_SIZE, TYPED_TEXT, paperColors, postDraftStorageKey, writingFace, type LetterDecor, type PaperSticker } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { memoryStore } from '../keyboard/deviceStore';
import type { ComposerPost } from './api';
import type { ApiResult } from '../api/types';
import { ComposeScreen, type PickedPicture } from './ComposeScreen';
import type { PictureUpload } from './upload';
import { resetLastPaper } from './lastPaper';
import { onPostSaved } from './postSaved';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { pressBack, resetHardwareBack } from '../navigation/testing/hardwareBack';
import type { HapticEvent } from '../feedback/hapticPacing';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import { backOut, navigation, swipeBack } from '../play/testing/navigation';
import { watchDialogs } from '../testing/dialogs';
import { moveKeyboard } from '../testing/keyboard';

patchReactNativeWeb({ reduceMotion: true });

const DRAFTS = 'GET /me/library/drafts?limit=20';
const KEY = postDraftStorageKey('me');

function created(over: Partial<ComposerPost> = {}): ComposerPost {
  return {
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
  };
}

/** Pictures picked one after another, and uploads that finish when the test says. */
function pictures(...uris: string[]) {
  const pick = vi.fn(async (): Promise<PickedPicture[]> => uris.map((uri) => ({ uri, contentType: 'image/jpeg' })));
  const pending: Array<{ uri: string; finish: (r: PictureUpload) => void; progress: (f: number) => void }> = [];
  const upload = vi.fn(
    (_client: unknown, p: { uri: string }, _t: unknown, onProgress: (f: number) => void) =>
      new Promise<PictureUpload>((resolve) => pending.push({ uri: p.uri, finish: resolve, progress: onProgress })),
  );
  const done = (i: number, key = `images/${i}.webp`) =>
    pending[i]!.finish({ ok: true, mediaKey: key, url: null, width: 800, height: 600, review: 'clear' });
  return { pick, upload, pending, done };
}

/** Longer than the draft's save delay, so a save still waiting would have happened. */
const pastSaveDelay = () => new Promise((resolve) => setTimeout(resolve, 600));

const postButton = () => screen.getByRole('button', { name: 'Post' });
// An empty Post stays pressable to say why it is gray, so it is known by its fade as well as by being switched off.
// An off button fades its face, the button's first child.
const disabled = (el: HTMLElement) => el.getAttribute('aria-disabled') === 'true' || getComputedStyle(el.firstElementChild ?? el).opacity === '0.5';

/** What somebody who has not chosen a paper yet writes on: the typewriter's, in the size it types in. */
const TYPED = { ...READY_PAPERS[0], text: TYPED_TEXT.latin };

beforeEach(async () => {
  await resetLastPaper();
  // no Hevalo+ and no known age unless a test says so
  testAuth.user = { ...testAuth.user, id: 'me', knownAdult: undefined, premiumUntil: null };
});
afterEach(() => {
  cleanup();
  resetHardwareBack();
  vi.restoreAllMocks();
});
/** Read out loud, a picture has a button to describe it, which nobody else is shown. */
const readAloud = () => vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);

describe('writing a post', () => {
  it('is laid out as a page: Cancel over your face and name, the words, and the tools and Post at the foot', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);
    const box = await screen.findByLabelText('Your post');
    expect(screen.getByRole('heading', { name: 'New post' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    // No drafts saved by an older app, so nothing at the bar's end.
    expect(screen.queryByTestId('composer-drafts')).toBeNull();
    // Named as the post will name you: here by username, with no display name set.
    expect(screen.getByText('rojda')).toBeTruthy();
    // The tools over Post: pictures, a photo, stickers, a voice, a poll, another page and, at the end, the tags.
    const tools = within(screen.getByTestId('composer-tools'));
    expect(tools.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Add pictures', 'Take a photo', 'Add stickers', 'Record your voice', 'Add a poll', 'New page', 'Add tags']);
    // The title and the source are in the "⋯" instead.
    expect(screen.queryByRole('button', { name: 'Add a source' })).toBeNull();
    expect(screen.getByRole('button', { name: 'More options' })).toBeTruthy();
    // Who may reply starts the foot; the count and Post share its end, the count first.
    const foot = postButton().parentElement!;
    expect(within(foot).getByTestId('composer-count').textContent).toBe('0 / 3,000');
    // The keyboard is up as it opens.
    await waitFor(() => expect(document.activeElement).toBe(box));
  });

  it('keeps Post above the keyboard, with only the room for the home indicator behind it', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);
    await screen.findByLabelText('Your post');
    const raised = (): string[] => {
      const paddings: string[] = [];
      for (let el: HTMLElement | null = postButton(); el; el = el.parentElement) if (el.style.paddingBottom) paddings.push(el.style.paddingBottom);
      return paddings;
    };
    expect(raised()).not.toContain('300px');
    act(() => moveKeyboard(300));
    expect(raised()).toContain('300px');
    act(() => moveKeyboard(0));
    expect(raised()).not.toContain('300px');
  });

  it('posts words as a saying, and forgets the draft once it is up', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created({ body: 'Silav' })) });
    testAuth.client = client;
    const store = memoryStore();
    const onExit = vi.fn();
    renderWithProviders(<ComposeScreen onExit={onExit} store={store} />);

    const box = await screen.findByLabelText('Your post');
    expect(disabled(postButton())).toBe(true);
    // Pressed while empty, it says what it waits for and sends nothing.
    fireEvent.click(postButton());
    expect(await screen.findByText('Write something or add a picture first')).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
    fireEvent.change(box, { target: { value: '  Silav li we!  ' } });
    expect(disabled(postButton())).toBe(false);
    // Kept on the phone as it is written.
    await waitFor(() => expect(store.data.get(KEY)).toContain('Silav li we!'));

    fireEvent.click(postButton());
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')).toMatchObject({
      path: '/library/posts',
      body: { type: 'gotin', body: 'Silav li we!' },
    });
    expect(store.data.has(KEY)).toBe(false);
  });

  it('does not save a post that went up straight after the last letter back as a draft', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created({ body: 'Zû' })) });
    testAuth.client = client;
    const store = memoryStore();
    const onExit = vi.fn();
    renderWithProviders(<ComposeScreen onExit={onExit} store={store} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Zû' } });
    // Post at once, while the save for that last letter is still waiting.
    fireEvent.click(postButton());
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    await pastSaveDelay();
    expect(store.data.has(KEY)).toBe(false);
  });

  it('asks a story for a title before it can go up', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created({ type: 'story' })) });
    testAuth.client = client;
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);

    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Carekê hebû…' } });
    // The chip beside the name opens the title and the kind of post, and then names the kind.
    const chip = screen.getByTestId('composer-title-chip');
    expect(chip.getAttribute('aria-label')).toBe('Add a title');
    fireEvent.click(chip);
    fireEvent.click(screen.getByRole('radio', { name: 'Story' }));
    expect(chip.getAttribute('aria-label')).toBe('Story');
    expect(screen.getByRole('radio', { name: 'Story' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('A story or a poem needs a title.')).toBeTruthy();
    expect(disabled(postButton())).toBe(true);

    fireEvent.change(screen.getByLabelText('Title (stories and poems need one)'), { target: { value: 'Rovî û Gur' } });
    expect(chip.getAttribute('aria-label')).toBe('Rovî û Gur');
    expect(disabled(postButton())).toBe(false);
    fireEvent.click(postButton());
    await waitFor(() =>
      expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toEqual({ type: 'story', title: 'Rovî û Gur', body: 'Carekê hebû…', decor: { paper: TYPED, strokes: [], notes: [] } }),
    );
  });

  it('always shows the count against three thousand under the title, as the server counts, and stops at the limit', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);
    const box = await screen.findByLabelText('Your post');
    const count = () => screen.getByTestId('composer-count');
    expect(count().textContent).toBe('0 / 3,000');
    expect(screen.getByLabelText('3,000 characters left')).toBeTruthy();
    // spaces at the ends are not counted
    fireEvent.change(box, { target: { value: `  ${'a'.repeat(2_990)}` } });
    expect(count().textContent).toBe('2,990 / 3,000');
    expect(screen.getByLabelText('10 characters left')).toBeTruthy();
    expect(disabled(postButton())).toBe(false);
    fireEvent.change(box, { target: { value: `${'a'.repeat(3_002)}\n\n` } });
    expect(count().textContent).toBe('3,002 / 3,000');
    expect(screen.getByLabelText('2 over the limit')).toBeTruthy();
    expect(disabled(postButton())).toBe(true);
    // nobody here is known to be an adult, so Hevalo+ is not offered
    expect(screen.queryByTestId('composer-plus-longer')).toBeNull();
  });

  it('says why a post was refused', async () => {
    testAuth.client = fakeClient({
      [DRAFTS]: ok({ posts: [] }),
      'POST /library/posts': fail({ code: 'TRUST_VELOCITY', kind: 'rate_limited', status: 429 }),
    });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Dîsa' } });
    fireEvent.click(postButton());
    expect(await screen.findByText('You’re posting quickly. Wait a little and try again.')).toBeTruthy();
  });
});

describe('a limit on posting', () => {
  it('is said as a limit, with the way to Account standing, and keeps what was written', async () => {
    testAuth.client = fakeClient({
      [DRAFTS]: ok({ posts: [] }),
      'POST /library/posts': fail({ code: 'MUTED', status: 403, details: { scope: 'post', until: null } }),
    });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Dîsa' } });
    fireEvent.click(postButton());
    expect(await screen.findByText('You can’t post or comment right now.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See your account standing' })).toBeTruthy();
    expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Dîsa');
  });
});

describe('pictures', () => {
  it('offers a description only to somebody using a screen reader', async () => {
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const p = pictures('file:///one.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Describe picture/ })).toBeNull());
  });

  it('uploads pictures as they are added, and posts them with their descriptions as a meme', async () => {
    readAloud();
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    const p = pictures('file:///one.jpg', 'file:///two.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);

    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(2));
    expect(p.pick).toHaveBeenCalledWith(10);

    // Nothing goes up while a picture is on its way.
    p.pending[0]!.progress(0.5);
    expect(await screen.findByLabelText('Picture 1 of 2: uploading, 50%')).toBeTruthy();
    expect(disabled(postButton())).toBe(true);
    p.done(0);
    p.done(1);
    await waitFor(() => expect(disabled(postButton())).toBe(false));
    expect(screen.getByText('2/10')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Describe picture 2 of 2' }));
    fireEvent.change(screen.getByLabelText('Description (alt text)'), { target: { value: 'Pisîk li ser textê' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Meme' }));

    // A post may be only its pictures.
    fireEvent.click(postButton());
    await waitFor(() =>
      expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toEqual({
        type: 'gotin',
        body: '',
        media: [{ mediaKey: 'images/0.webp' }, { mediaKey: 'images/1.webp', altText: 'Pisîk li ser textê' }],
        meme: true,
        // Plain paper goes up as none.
        decor: null,
      }),
    );
  });

  it('shows a failed upload with a way to try again, and removes a picture', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const p = pictures('file:///one.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    p.pending[0]!.finish({ ok: false, error: 'That picture is too large. Try a smaller one.' });
    expect(await screen.findByText('That picture is too large. Try a smaller one.')).toBeTruthy();
    expect(disabled(postButton())).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(2));
    p.done(1);
    await waitFor(() => expect(disabled(postButton())).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: 'Remove picture 1 of 1' }));
    expect(screen.queryByRole('button', { name: 'Remove picture 1 of 1' })).toBeNull();
    expect(disabled(postButton())).toBe(true);
  });

  it('opens the photos at once from "Choose a picture" on Memes, and makes what is picked a meme', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    const p = pictures('file:///meme.jpg');
    renderWithProviders(
      <ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} startWithPictures asMeme />,
    );
    await waitFor(() => expect(p.pick).toHaveBeenCalledOnce());
    await waitFor(() => expect(p.upload).toHaveBeenCalledOnce());
    // Finished inside act(), so Post is enabled (and told so) before it is pressed.
    await act(async () => p.done(0));
    // The whole card is the switch, so it says its state itself.
    expect(screen.getByRole('switch', { name: 'Meme' }).getAttribute('aria-checked')).toBe('true');
    expect(disabled(postButton())).toBe(false);
    fireEvent.click(postButton());
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toMatchObject({ meme: true }));
    expect(p.pick).toHaveBeenCalledOnce();
  });

});

/** Ready, and the shutter pressed. */
async function takePhoto(): Promise<void> {
  act(() => {
    camera.view?.onCameraReady?.();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Take a photo' }));
}

describe('the ways in from the “+”', () => {
  beforeEach(() => {
    camera.take.mockClear();
    camera.view = null;
  });

  it('opens the camera over the words, and a photo taken goes through the day’s checks, up, and into the post with room for a caption', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    const p = pictures();
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Take a photo' }));
    expect(screen.getByTestId('post-camera')).toBeTruthy();

    await takePhoto();
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    expect(p.pending[0]!.uri).toBe('file:///cache/Camera/shot.jpg');
    expect(client.calls.find((c) => c.method === 'POST' && c.path === PICTURE_CHECKS_PATH)?.body).toEqual({ count: 1 });
    expect(p.pick).not.toHaveBeenCalled();

    // The print slides into the post, and the cursor waits under it for words, which are not needed.
    await waitFor(() => expect(screen.queryByTestId('post-camera')).toBeNull(), { timeout: 2000 });
    const box = screen.getByLabelText('Your post');
    expect(box.getAttribute('placeholder')).toBe('Add a caption, if you like');
    await waitFor(() => expect(document.activeElement).toBe(box));
    await act(async () => p.done(0));
    expect(disabled(postButton())).toBe(false);
    fireEvent.click(postButton());
    await waitFor(() =>
      expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toMatchObject({ media: [{ mediaKey: 'images/0.webp' }] }),
    );
  });

  it('shows a chosen picture at once, says what Post waits for, and takes the picture off again when today’s checks are used up', async () => {
    let answer: (value: unknown) => void = () => undefined;
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), [`POST ${PICTURE_CHECKS_PATH}`]: () => new Promise((resolve) => (answer = resolve)) as never });
    testAuth.client = client;
    const p = pictures('file:///one.jpg', 'file:///two.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    // Both stand in the post while the server is still being asked.
    expect(await screen.findByTestId('composer-print-1')).toBeTruthy();
    expect(p.upload).not.toHaveBeenCalled();
    fireEvent.click(postButton());
    expect(await screen.findByText('2 pictures are still on their way')).toBeTruthy();
    await act(async () => answer(fail({ kind: 'client', status: 429, code: 'RATE_LIMITED', details: { left: 0, limit: 100 } })));
    expect(screen.queryByTestId('composer-print-0')).toBeNull();
    expect(p.upload).not.toHaveBeenCalled();
    expect(screen.getByText(/all the pictures that can be checked today/)).toBeTruthy();
  });

  it('opens the camera from beside "Add pictures", and back closes only the camera', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const onExit = vi.fn();
    const p = pictures();
    renderWithProviders(<ComposeScreen onExit={onExit} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    expect(screen.queryByTestId('post-camera')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Take a photo' }));
    expect(screen.getByTestId('post-camera')).toBeTruthy();
    // The composer under the camera is out of a screen reader’s way.
    expect(screen.queryByRole('button', { name: 'Add pictures' })).toBeNull();
    act(() => {
      expect(pressBack()).toBe(true);
    });
    expect(screen.queryByTestId('post-camera')).toBeNull();
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Add pictures' })).toBeTruthy();
  });

  it('goes from the camera to the photos already on the phone', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const p = pictures('file:///one.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Take a photo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Choose from photos' }));
    await waitFor(() => expect(p.pick).toHaveBeenCalledWith(10));
    expect(screen.queryByTestId('post-camera')).toBeNull();
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
  });

  it('opens with the words ready to type from “Write”', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} start="write" />);
    const box = await screen.findByLabelText('Your post');
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(box.getAttribute('placeholder')).toBe('What’s new?');
    expect(screen.queryByTestId('post-camera')).toBeNull();
  });

  it('starts nothing for a held account, which is told why instead', async () => {
    testAuth.user = { ...testAuth.user, accountHold: { reason: 'possible_return', since: '2026-11-19T10:00:00.000Z' } };
    try {
      testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
      renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} start="poll" />);
      expect(await screen.findByText(/^Your account is being checked before you can post/)).toBeTruthy();
      expect(screen.queryByLabelText('Your post')).toBeNull();
    } finally {
      testAuth.user = { ...testAuth.user, accountHold: null };
    }
  });
});

describe('a post made on the “+” screen', () => {
  const PHOTO: PickedPicture = { uri: 'file:///cache/Camera/shot.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };
  function over(props: Partial<React.ComponentProps<typeof ComposeScreen>> = {}, store = memoryStore()) {
    const p = pictures();
    const ways = { onExit: vi.fn(), onDone: vi.fn(), onDay: vi.fn() };
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    renderWithProviders(<ComposeScreen store={store} pick={p.pick} upload={p.upload} {...ways} {...props} />);
    return { ...ways, p, client, store };
  }
  const caption = (text: string) => fireEvent.change(screen.getByLabelText('Your post'), { target: { value: text } });

  it('closes without a question while it holds only the photo from there, and keeps no draft of it', async () => {
    const { onExit, onDone, store } = over({ pictures: [PHOTO] });
    await screen.findByTestId('composer-print-0');
    await act(pastSaveDelay);
    expect(await store.get(KEY)).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    cleanup();
    await waitFor(async () => expect(await store.get(KEY)).toBeNull());
  });

  it('asks once words are written: a kept draft closes that screen too, a deleted one goes back to it', async () => {
    const { onExit, onDone } = over({ pictures: [PHOTO] });
    await screen.findByTestId('composer-print-0');
    caption('Çiya');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete draft' }));
    await waitFor(() => expect(onExit).toHaveBeenCalledTimes(1));
    expect(onDone).not.toHaveBeenCalled();

    cleanup();
    const again = over({ words: 'Silav hevalno' });
    await waitFor(() => expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Silav hevalno'));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Keep draft' }));
    await waitFor(() => expect(again.onDone).toHaveBeenCalledTimes(1));
    expect(again.onExit).not.toHaveBeenCalled();
  });

  it('closes that screen with it once the post is up', async () => {
    const { onExit, onDone, p } = over({ pictures: [PHOTO] });
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    await act(async () => p.done(0));
    fireEvent.click(postButton());
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onExit).not.toHaveBeenCalled();
  });

  it('gives a few plain words to the day, in the face they were written in, and keeps no draft of them', async () => {
    const { onDay, store } = over({ start: 'write' });
    await screen.findByLabelText('Your post');
    // Nothing to give yet: a press says so.
    fireEvent.click(screen.getByRole('button', { name: 'My day' }));
    expect(await screen.findByText('Write something first.')).toBeTruthy();
    caption('  Roj baş! ');
    await act(pastSaveDelay);
    fireEvent.click(screen.getByRole('button', { name: 'My day' }));
    await waitFor(() => expect(onDay).toHaveBeenCalledWith({ text: 'Roj baş!', font: 'typewriter' }));
    expect(await store.get(KEY)).toBeNull();
  });

  it('says when words are too many for a day, and offers it nothing a day cannot carry', async () => {
    const { onDay } = over({ start: 'write' });
    await screen.findByLabelText('Your post');
    caption('a'.repeat(201));
    fireEvent.click(screen.getByRole('button', { name: 'My day' }));
    expect(await screen.findByText('My day has room for 200 letters.')).toBeTruthy();
    expect(onDay).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    expect(screen.queryByRole('button', { name: 'My day' })).toBeNull();
  });

  it('opens as a poll, which alone is nothing to ask about', async () => {
    const { onExit } = over({ start: 'poll' });
    expect(await screen.findByTestId('composer-poll')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('is offered to no day from anywhere else', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} start="write" />);
    await screen.findByLabelText('Your post');
    expect(screen.queryByRole('button', { name: 'My day' })).toBeNull();
  });
});

/** The composer where the checkout may sell (a known adult's phone), or not. */
function withCheckout(ui: React.ReactElement, open = true): React.ReactElement {
  const api = {
    buy: vi.fn(),
    restore: vi.fn(),
    manage: vi.fn(),
    dismiss: vi.fn(),
    refreshMembership: vi.fn(),
    retry: vi.fn(),
    redeemCode: vi.fn(),
    wake: vi.fn(),
    state: { ...CLOSED, availability: open ? ('open' as const) : ('age' as const) },
  } as unknown as CheckoutApi;
  return <CheckoutContextProvider value={api}>{ui}</CheckoutContextProvider>;
}

const AHEAD = '2099-01-01T00:00:00.000Z';
const many = (n: number) => Array.from({ length: n }, (_, i) => `file:///p${i}.jpg`);

describe('a slideshow', () => {
  it('takes ten pictures, or thirty with Hevalo+, and counts them against that', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /images/checks': ok({ left: 90, limit: 100 }) });
    const p = pictures(...many(12));
    const { unmount } = renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    expect(p.pick).toHaveBeenCalledWith(10);
    await waitFor(() => expect(screen.getByLabelText('Pictures: 10 of 10')).toBeTruthy());
    expect(screen.getByText('10/10')).toBeTruthy();
    // the day's checks for all ten were set aside first, in one request
    expect((testAuth.client as ReturnType<typeof fakeClient>).calls.filter((c) => c.path === '/images/checks').map((c) => c.body)).toEqual([{ count: 10 }]);
    unmount();

    testAuth.user = { ...testAuth.user, knownAdult: true, premiumUntil: AHEAD };
    const q = pictures(...many(31));
    renderWithProviders(withCheckout(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={q.pick} upload={q.upload} />));
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    expect(q.pick).toHaveBeenCalledWith(30);
    await waitFor(() => expect(screen.getByLabelText('Pictures: 30 of 30')).toBeTruthy());
    // a member is never told about Hevalo+
    expect(screen.queryByTestId('composer-plus-more')).toBeNull();
  });

  it('uploads three at a time, and keeps Post off until every one is up', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const p = pictures(...many(5));
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Pênc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(3));
    await act(async () => p.done(0));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(4));
    expect(disabled(postButton())).toBe(true);
    await act(async () => {
      p.done(1);
      p.done(2);
    });
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(5));
    await act(async () => {
      p.done(3);
      p.done(4);
    });
    await waitFor(() => expect(disabled(postButton())).toBe(false));
  });

  it('adds none of them when fewer checks are left today than they need, and says how many are', async () => {
    const refused = (left: number) => fail({ kind: 'rate_limited', status: 429, code: 'RATE_LIMITED', details: { left, limit: 100 } });
    let answer = refused(3);
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /images/checks': () => Promise.resolve(answer) });
    const p = pictures(...many(5));
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    expect(await screen.findByText('Pictures you can still add today: 3. Choose fewer, or add the rest tomorrow.')).toBeTruthy();
    expect(p.upload).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/^Pictures: /)).toBeNull();

    answer = refused(0);
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    expect(await screen.findByText('That’s all the pictures that can be checked today. You can add more tomorrow.')).toBeTruthy();
    expect(p.upload).not.toHaveBeenCalled();
  });

  it('leaves a GIF out when it is picked, says why, and adds the rest', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const p = pictures();
    p.pick.mockResolvedValueOnce([
      { uri: 'file:///dancing.gif', contentType: 'image/gif' },
      { uri: 'file:///cira.jpg', contentType: 'image/jpeg' },
    ]);
    // a picker that names no type is read from the file name
    p.pick.mockResolvedValueOnce([{ uri: 'file:///loop.GIF', contentType: 'application/octet-stream' }]);
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    expect(await screen.findByText('GIFs can’t be added to a post.')).toBeTruthy();
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    expect(p.upload.mock.calls[0]![1]).toMatchObject({ uri: expect.stringContaining('cira.jpg') });
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    expect(await screen.findByText('GIFs can’t be added to a post.')).toBeTruthy();
    expect(p.upload).toHaveBeenCalledTimes(1);
  });

  it('tells a known adult the checkout lets buy, at ten, that Hevalo+ members can add thirty', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: true, premiumUntil: null };
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const p = pictures(...many(10));
    renderWithProviders(withCheckout(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />));
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    expect(await screen.findByText('Hevalo+ members can add up to 30 pictures to a post.')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'About Hevalo+' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'composer' });
  });

  it('tells a known adult the checkout lets buy, at the end of the text, that Hevalo+ members can write fifty thousand', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: true, premiumUntil: null };
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    renderWithProviders(withCheckout(<ComposeScreen onExit={() => undefined} store={memoryStore()} />));
    const box = await screen.findByLabelText('Your post');
    fireEvent.change(box, { target: { value: 'a'.repeat(2_999) } });
    expect(screen.queryByTestId('composer-plus-longer')).toBeNull();
    fireEvent.change(box, { target: { value: 'a'.repeat(3_000) } });
    expect(screen.getByText('Hevalo+ members can write up to 50,000 characters in a post.')).toBeTruthy();
    fireEvent.click(within(screen.getByTestId('composer-plus-longer')).getByRole('link', { name: 'About Hevalo+' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'composer' });
  });

  it('lets someone with Hevalo+ write fifty thousand, and never offers it to them', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: true, premiumUntil: AHEAD };
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    renderWithProviders(withCheckout(<ComposeScreen onExit={() => undefined} store={memoryStore()} />));
    const box = await screen.findByLabelText('Your post');
    expect(screen.getByTestId('composer-count').textContent).toBe('0 / 50,000');
    fireEvent.change(box, { target: { value: 'a'.repeat(50_000) } });
    expect(disabled(postButton())).toBe(false);
    fireEvent.change(box, { target: { value: 'a'.repeat(50_001) } });
    expect(disabled(postButton())).toBe(true);
    expect(screen.queryByTestId('composer-plus-longer')).toBeNull();
  });

  it('never tells someone under 18, of unknown age, or whose phone sells nothing about Hevalo+', async () => {
    for (const [user, open] of [
      [{ knownAdult: false }, true],
      [{ knownAdult: undefined }, true],
      [{ knownAdult: true }, false],
    ] as const) {
      testAuth.user = { ...testAuth.user, ...user, premiumUntil: null };
      testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
      const p = pictures(...many(10));
      const { unmount } = renderWithProviders(withCheckout(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />, open));
      await screen.findByLabelText('Your post');
      fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
      await waitFor(() => expect(screen.getByLabelText('Pictures: 10 of 10')).toBeTruthy());
      expect(screen.queryByText(/Hevalo\+/)).toBeNull();
      unmount();
    }
  });

  it('moves a picture from its details, and posts them in that order', async () => {
    readAloud();
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    const p = pictures('file:///a.jpg', 'file:///b.jpg', 'file:///c.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(3));
    await act(async () => [0, 1, 2].forEach((i) => p.done(i)));
    expect(screen.getByText('Hold a picture and drag it to change the order')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Describe picture 1 of 3' }));
    expect(disabled(screen.getByRole('button', { name: 'Move picture 1 earlier' }))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 1 later' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(disabled(postButton())).toBe(false));
    fireEvent.click(postButton());
    await waitFor(() =>
      expect(client.calls.find((c) => c.path === '/library/posts')?.body).toMatchObject({
        media: [{ mediaKey: 'images/1.webp' }, { mediaKey: 'images/0.webp' }, { mediaKey: 'images/2.webp' }],
      }),
    );
  });
});

describe('pictures being checked', () => {
  it('shows a held picture as checked before others see it, and still posts it', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    const p = pictures('file:///one.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    await act(async () =>
      p.pending[0]!.finish({ ok: true, mediaKey: 'images/held.webp', url: 'https://media.test/private/held.webp', width: 800, height: 600, review: 'held' }),
    );
    expect(screen.getByText('Checked before others see it')).toBeTruthy();
    expect(screen.getByLabelText('Picture 1 of 1: Checked before others see it')).toBeTruthy();
    expect(disabled(postButton())).toBe(false);
    fireEvent.click(postButton());
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toMatchObject({ media: [{ mediaKey: 'images/held.webp' }] }));
  });

  it('says why a picture was refused, offers a person to look, and posts once it is removed', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /me/picture-reviews/rv7': ok({ ok: true }) });
    const p = pictures('file:///one.jpg', 'file:///two.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Newroz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(2));
    const why = 'This picture looks violent or gory, which isn’t allowed on Hevalo.';
    await act(async () => {
      p.done(0);
      p.pending[1]!.finish({
        ok: false,
        error: why,
        rejection: { code: 'IMAGE_REJECTED', message: 'rejected', reason: 'violence', reviewId: 'rv7' },
      });
    });
    // Said once, under the pictures, naming which; the same picture again would be refused, so there is no retry.
    expect(screen.getByText(why)).toBeTruthy();
    expect(screen.getByText('Picture 2 of 2')).toBeTruthy();
    expect(screen.getByTestId('composer-tile-refused')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(disabled(postButton())).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Ask a person to check' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Thanks. A person will look at it and let you know.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Remove picture 2 of 2' }));
    expect(screen.queryByText(why)).toBeNull();
    expect(disabled(postButton())).toBe(false);
  });
});

describe('source and credit', () => {
  it('asks for the source of what someone did not make, and sends it', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);
    expect(await screen.findByText('Post what you made. Quoting someone? Add the source.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Your post'), { target: { value: 'Dar bi rehan e.' } });
    const dialogs = watchDialogs();
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    dialogs.press(0, 'Add a source');
    fireEvent.change(screen.getByLabelText('Source or credit'), { target: { value: 'Gotina pêşiyan' } });
    fireEvent.click(postButton());
    await waitFor(() =>
      expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toEqual({ type: 'gotin', body: 'Dar bi rehan e.', sourceCredit: 'Gotina pêşiyan', decor: { paper: TYPED, strokes: [], notes: [] } }),
    );
  });
});

describe('drafts', () => {
  it('brings back what was being written, and asks before leaving with it', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const store = memoryStore({
      [KEY]: JSON.stringify({ version: 1, type: 'poem', title: 'Şev', body: 'Stêrk', pictures: [], meme: false, sourceCredit: '', savedAt: Date.now() }),
    });
    const onExit = vi.fn();
    // Opened inside act(), so the draft has been read back and Cancel knows there is one before it is pressed.
    await act(async () => {
      renderWithProviders(<ComposeScreen onExit={onExit} store={store} />);
    });
    expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Stêrk');
    expect((screen.getByLabelText('Title (stories and poems need one)') as HTMLInputElement).value).toBe('Şev');
    expect(screen.getByRole('radio', { name: 'Poem' }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Keep this draft?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(onExit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }));
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    // The save that was waiting when Delete was tapped does not bring it back.
    await pastSaveDelay();
    expect(store.data.has(KEY)).toBe(false);
  });

  it('asks before Android’s back drops what was written, and closes at once when nothing was', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const store = memoryStore({
      [KEY]: JSON.stringify({ version: 1, type: 'gotin', title: '', body: 'Stêrk', pictures: [], meme: false, sourceCredit: '', savedAt: Date.now() }),
    });
    const onExit = vi.fn();
    await act(async () => {
      renderWithProviders(<ComposeScreen onExit={onExit} store={store} />);
    });
    await act(async () => {
      expect(pressBack()).toBe(true);
    });
    expect(screen.getByText('Keep this draft?')).toBeTruthy();
    expect(onExit).not.toHaveBeenCalled();
    cleanup();

    renderWithProviders(<ComposeScreen onExit={onExit} store={memoryStore()} />);
    await screen.findByLabelText('Your post');
    await act(async () => {
      expect(pressBack()).toBe(true);
    });
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('is pulled away on an iPhone, asks if something is written, and stays put under the pen', async () => {
    const { OS } = Platform;
    Object.assign(Platform, { OS: 'ios' });
    try {
      testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
      renderWithProviders(<ComposeScreen onExit={vi.fn()} store={memoryStore()} />);
      fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Silav' } });
      expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: true });

      fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
      expect(navigation.setOptions).toHaveBeenLastCalledWith({ gestureEnabled: false });
      act(swipeBack);
      expect(screen.queryByText('Keep this draft?')).toBeNull();

      fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
      act(swipeBack);
      expect(screen.getByText('Keep this draft?')).toBeTruthy();
    } finally {
      Object.assign(Platform, { OS });
    }
  });

  it('closes at once when nothing was written', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }) });
    const onExit = vi.fn();
    renderWithProviders(<ComposeScreen onExit={onExit} store={memoryStore()} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onExit).toHaveBeenCalled();
  });

  it('finds a draft an older app saved on the server, and publishes it', async () => {
    const old = created({ id: 'd1', type: 'story', title: 'Bajarê kevn', body: 'Rojek ji rojan', status: 'draft' });
    const client = fakeClient({
      [DRAFTS]: ok({ posts: [old] }),
      'POST /library/posts/d1/publish': ok({ ...old, status: 'published' }),
    });
    testAuth.client = client;
    const onExit = vi.fn();
    renderWithProviders(<ComposeScreen onExit={onExit} store={memoryStore()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Saved drafts to finish: 1' }));
    fireEvent.click(screen.getByRole('button', { name: /Bajarê kevn/ }));
    expect(screen.getByText('Finish your draft')).toBeTruthy();
    expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Rojek ji rojan');
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    // Nothing was changed, so nothing is patched: it only goes up.
    expect(client.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`)).toEqual(['POST /library/posts/d1/publish']);
  });
});

describe('editing', () => {
  it('opens your post and saves only what changed', async () => {
    const before = created({
      body: 'Berê',
      media: [{ mediaKey: 'images/a.webp', url: 'https://cdn.test/a.webp', altText: null, width: 10, height: 10 }],
    });
    const client = fakeClient({ 'GET /library/posts/post-1': ok(before), 'PATCH /library/posts/post-1': ok(before) });
    testAuth.client = client;
    const onExit = vi.fn();
    renderWithProviders(<ComposeScreen postId="post-1" onExit={onExit} />);
    expect(await screen.findByText('Edit post')).toBeTruthy();
    const save = screen.getByRole('button', { name: 'Save' });
    expect(disabled(save)).toBe(true);

    const saved = vi.fn();
    const stop = onPostSaved(saved);
    fireEvent.change(screen.getByLabelText('Your post'), { target: { value: 'Niha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    stop();
    expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ body: 'Niha' });
    // The post's own page hears of it, and reloads then rather than on every return.
    expect(saved).toHaveBeenCalledWith(expect.objectContaining({ id: 'post-1' }));
  });

  it('keeps a long post editable at its own length after Hevalo+ ends, but no longer', async () => {
    testAuth.client = fakeClient({ 'GET /library/posts/post-1': ok(created({ body: 'a'.repeat(4_000) })) });
    renderWithProviders(<ComposeScreen postId="post-1" onExit={() => undefined} />);
    expect(await screen.findByText('Edit post')).toBeTruthy();
    expect(screen.getByTestId('composer-count').textContent).toBe('4,000 / 4,000');
    fireEvent.change(screen.getByLabelText('Your post'), { target: { value: 'b'.repeat(4_000) } });
    expect(disabled(screen.getByRole('button', { name: 'Save' }))).toBe(false);
    fireEvent.change(screen.getByLabelText('Your post'), { target: { value: 'b'.repeat(4_001) } });
    expect(disabled(screen.getByRole('button', { name: 'Save' }))).toBe(true);
  });

  it('asks before throwing an edit away', async () => {
    testAuth.client = fakeClient({ 'GET /library/posts/post-1': ok(created({ body: 'Berê' })) });
    const onExit = vi.fn();
    renderWithProviders(<ComposeScreen postId="post-1" onExit={onExit} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Niha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Throw away changes' }));
    expect(onExit).toHaveBeenCalled();
  });

  it('asks before a link or a notification closes an edit, then goes where it was headed', async () => {
    testAuth.client = fakeClient({ 'GET /library/posts/post-1': ok(created({ body: 'Berê' })) });
    navigation.dispatch.mockClear();
    const onExit = vi.fn();
    renderWithProviders(<ComposeScreen postId="post-1" onExit={onExit} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Niha' } });

    act(() => backOut());
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(navigation.dispatch).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Niha');

    act(() => backOut());
    fireEvent.click(screen.getByRole('button', { name: 'Throw away changes' }));
    expect(navigation.dispatch).toHaveBeenCalledWith({ type: 'GO_BACK' });
    expect(onExit).not.toHaveBeenCalled();
  });
});

describe('a post going up', () => {
  it('is felt as a light tap, and one that is refused as an error', async () => {
    const felt: HapticEvent[] = [];
    resetHaptics();
    // The typewriter's keys are felt too, whenever its desk is ready: they are not what this is about.
    const stop = onHaptic((e) => void (e !== 'strike' && felt.push(e)));
    try {
      /*
       * The refusal is answered inside act(), so the screen has redrawn and re-enabled Post before the second press;
       * Post is re-enabled in an effect after that draw, and on a busy machine a press in between was dropped.
       */
      let answer: (result: ApiResult<ComposerPost>) => void = () => undefined;
      let refused = false;
      testAuth.client = fakeClient({
        [DRAFTS]: ok({ posts: [] }),
        'POST /library/posts': () => (refused ? ok(created({ body: 'Dîsa' })) : new Promise<ApiResult<ComposerPost>>((resolve) => (answer = resolve))),
      });
      const onExit = vi.fn();
      renderWithProviders(<ComposeScreen onExit={onExit} store={memoryStore()} />);
      fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Dîsa' } });
      fireEvent.click(postButton());
      await act(async () => {
        refused = true;
        answer(fail({ code: 'TRUST_VELOCITY', kind: 'rate_limited', status: 429 }));
      });
      expect(screen.getByText('You’re posting quickly. Wait a little and try again.')).toBeTruthy();
      expect(disabled(postButton())).toBe(false);
      // The press is felt as every button's is, and the answer as itself once it comes.
      expect(felt).toEqual(['press', 'error']);

      resetHaptics();
      fireEvent.click(postButton());
      await waitFor(() => expect(onExit).toHaveBeenCalled());
      expect(felt).toEqual(['press', 'error', 'press', 'tap']);
    } finally {
      stop();
    }
  });
});

/** A finger drawn across a sheet. */
async function drag(target: HTMLElement, path: [number, number][]): Promise<void> {
  const [first, ...rest] = path;
  fireEvent.mouseDown(target, { clientX: first![0], clientY: first![1], button: 0, buttons: 1 });
  for (const [x, y] of rest) {
    await new Promise((resolve) => setTimeout(resolve, 3));
    fireEvent.mouseMove(target, { clientX: x, clientY: y, buttons: 1 });
  }
  fireEvent.mouseUp(target, { clientX: path[path.length - 1]![0], clientY: path[path.length - 1]![1], button: 0 });
  // As a browser does after every press; the gesture takes it.
  fireEvent.click(target);
}

/** A colour as the browser reports it back. */
function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

const posted = (client: ReturnType<typeof fakeClient>) => client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body;
const linesDrawn = () => screen.getByTestId('letter-paper-strokes').querySelectorAll('path').length;

/** A sheet of sky-blue squared paper with a crayon line on it, as a draft keeps it. */
const DRAWN: LetterDecor = {
  paper: { style: 'grid', tone: 'sky', ink: 'navy' },
  strokes: [{ tool: 'crayon', color: 'sun', width: 14, points: [120, 300, 300, 340, 500, 320] }],
  notes: [],
};
const drawnDraft = () =>
  memoryStore({ [KEY]: JSON.stringify({ version: 1, type: null, title: '', body: '', pictures: [], meme: false, sourceCredit: '', decor: DRAWN, savedAt: Date.now() }) });

describe('writing on paper', () => {
  it('writes on a sheet in the face chosen, keeps it in the draft, and sends the paper with the post', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created({ body: 'Silav' })) });
    testAuth.client = client;
    const store = memoryStore();
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={store} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Silav' } });
    expect(screen.getByTestId('composer-paper-sheet')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Font' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Handwriting' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Write' }));
    expect(screen.getByLabelText('Your post').style.fontFamily).toContain(writingFace('hand', 'Silav')!.family);
    await waitFor(() => expect(JSON.parse(store.data.get(KEY)!).decor.paper.font).toBe('hand'));

    fireEvent.click(postButton());
    await waitFor(() =>
      expect(posted(client)).toEqual({ type: 'gotin', body: 'Silav', decor: { paper: { ...READY_PAPERS[0], font: 'hand', text: 104 }, strokes: [], notes: [] } }),
    );
  });

  it('takes a drawing alone as a post, and sends its line', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);
    await screen.findByLabelText('Your post');
    expect(disabled(postButton())).toBe(true);
    fireEvent.click(screen.getByRole('tab', { name: 'Draw' }));
    await drag(screen.getByTestId('composer-paper-canvas'), [[40, 60], [90, 80], [140, 120]]);
    await waitFor(() => expect(disabled(postButton())).toBe(false));

    fireEvent.click(postButton());
    await waitFor(() => expect(posted(client)).toMatchObject({ body: '', decor: { paper: READY_PAPERS[0], notes: [] } }));
    expect((posted(client) as { decor: LetterDecor }).decor.strokes).toHaveLength(1);
  });

  it('brings a drawing back with its draft, ready to post as it was', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={drawnDraft()} />);
    await screen.findByLabelText('Your post');
    await waitFor(() => expect(linesDrawn()).toBeGreaterThan(0));
    await waitFor(() => expect(disabled(postButton())).toBe(false));
    fireEvent.click(postButton());
    await waitFor(() => expect(posted(client)).toEqual({ type: 'gotin', body: '', decor: DRAWN }));
  });

  it('posts a drawing only once the person agrees to its being checked', async () => {
    Object.assign(check, { known: false, allows: false, asked: 0 });
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={drawnDraft()} />);
    await screen.findByLabelText('Your post');
    await waitFor(() => expect(disabled(postButton())).toBe(false));
    fireEvent.click(postButton());
    await waitFor(() => expect(check.asked).toBe(1));
    await act(async () => {});
    expect(posted(client)).toBeUndefined();
    check.allows = true;
    fireEvent.click(postButton());
    await waitFor(() => expect(posted(client)).toBeTruthy());
    check.known = true;
  });

  it('says a refused drawing under the sheet, with the way to ask a person', async () => {
    const rejection = { code: 'IMAGE_REJECTED' as const, message: 'rejected', reason: 'violence' as const, reviewId: 'rv9' };
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': fail({ code: 'IMAGE_REJECTED', status: 422, rejection }) });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={drawnDraft()} />);
    await screen.findByLabelText('Your post');
    await waitFor(() => expect(disabled(postButton())).toBe(false));
    fireEvent.click(postButton());
    expect(await screen.findByTestId('composer-drawing-refused')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ask a person to check' })).toBeTruthy();
  });

  it('says when the day’s drawing checks have run out', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': fail({ code: 'RATE_LIMITED', kind: 'rate_limited', status: 429 }) });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={drawnDraft()} />);
    await screen.findByLabelText('Your post');
    await waitFor(() => expect(disabled(postButton())).toBe(false));
    fireEvent.click(postButton());
    expect(await screen.findByText('That’s all the drawings that can be checked today. Post it without the drawing, or try again tomorrow.')).toBeTruthy();
  });

  it('opens a post on its own paper, and leaves the paper alone when only the words change', async () => {
    const decor: LetterDecor = { ...DRAWN, notes: [{ text: 'Ha!', x: 400, y: 500, size: 'm', color: 'sea', turn: 3 }] };
    const client = fakeClient({ 'GET /library/posts/post-1': ok(created({ body: 'Berê', decor })), 'PATCH /library/posts/post-1': ok(created({ body: 'Niha', decor })) });
    testAuth.client = client;
    renderWithProviders(<ComposeScreen postId="post-1" onExit={() => undefined} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Niha' } });
    expect(linesDrawn()).toBeGreaterThan(0);
    expect(screen.getByText('Ha!')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ body: 'Niha' }));
  });

  it('sends an edited post’s paper once it changes', async () => {
    const client = fakeClient({ 'GET /library/posts/post-1': ok(created({ body: 'Berê', decor: DRAWN })), 'PATCH /library/posts/post-1': ok(created({ body: 'Berê' })) });
    testAuth.client = client;
    renderWithProviders(<ComposeScreen postId="post-1" onExit={() => undefined} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('tab', { name: 'Paper' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Font' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Book' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ decor: { ...DRAWN, paper: { ...DRAWN.paper, font: 'book' } } }));
  });
});

describe('pictures as prints', () => {
  it('writes the caption on a strip of the chosen paper under the prints, in the face chosen', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    const p = pictures('file:///one.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    await act(async () => p.done(0));
    // No drawing over pictures: the desk gives way to the prints and a caption.
    expect(screen.queryByTestId('composer-paper-sheet')).toBeNull();
    expect(screen.getByTestId('composer-prints')).toBeTruthy();
    expect(screen.getByLabelText('Your post').getAttribute('placeholder')).toBe('Add a caption, if you like');

    fireEvent.click(screen.getByRole('radio', { name: 'Handwriting' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Rose' }));
    fireEvent.change(screen.getByLabelText('Your post'), { target: { value: 'Li gund' } });
    expect(getComputedStyle(screen.getByTestId('composer-caption')).backgroundColor).toBe(rgb(paperColors({ ...DEFAULT_PAPER, tone: 'rose' }).sheet));
    expect(screen.getByLabelText('Your post').style.fontFamily).toContain(writingFace('hand', 'Li gund')!.family);

    fireEvent.click(postButton());
    await waitFor(() =>
      expect(posted(client)).toEqual({
        type: 'gotin',
        body: 'Li gund',
        media: [{ mediaKey: 'images/0.webp' }],
        decor: { paper: { ...DEFAULT_PAPER, tone: 'rose', font: 'hand' }, strokes: [], notes: [] },
      }),
    );
  });

  it('asks before pictures go over a drawing, keeps it when asked to, and lets it go only when told', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    testAuth.client = client;
    const p = pictures('file:///one.jpg');
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={drawnDraft()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    await waitFor(() => expect(linesDrawn()).toBeGreaterThan(0));

    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    expect(screen.getByText('Pictures, or your drawing?')).toBeTruthy();
    expect(p.pick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Keep my drawing' }));
    await waitFor(() => expect(screen.queryByText('Pictures, or your drawing?')).toBeNull());
    expect(p.pick).not.toHaveBeenCalled();
    expect(linesDrawn()).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    fireEvent.click(screen.getByRole('button', { name: 'Let the drawing go' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(1));
    await act(async () => p.done(0));
    fireEvent.click(postButton());
    // The paper's colour stays for the caption; the drawing went, as asked.
    await waitFor(() =>
      expect(posted(client)).toEqual({ type: 'gotin', body: '', media: [{ mediaKey: 'images/0.webp' }], decor: { paper: DRAWN.paper, strokes: [], notes: [] } }),
    );
  });
});

describe('stickers on a post', () => {
  /** Pictures added and uploaded, 800 by 600 each as the upload says. */
  async function withPictures(client: ReturnType<typeof fakeClient>, ...uris: string[]) {
    testAuth.client = client;
    const p = pictures(...uris);
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} pick={p.pick} upload={p.upload} />);
    await screen.findByLabelText('Your post');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalledTimes(uris.length));
    await act(async () => uris.forEach((_, i) => p.done(i)));
    await waitFor(() => expect(disabled(postButton())).toBe(false));
    return p;
  }
  /** Opens a picture large, sticks on the stickers named, and puts it back with Done. */
  function stickOn(picture: string, ...names: string[]): void {
    fireEvent.click(screen.getByRole('button', { name: `Add stickers to ${picture}` }));
    expect(screen.getByTestId('picture-stickers')).toBeTruthy();
    for (const name of names) fireEvent.click(screen.getByRole('button', { name }));
    fireEvent.click(screen.getByTestId('picture-stickers-done'));
    expect(screen.queryByTestId('picture-stickers')).toBeNull();
  }
  /** The middle of a picture 800 by 600, in its own units. */
  const MIDDLE = { x: 500, y: 375 };
  const drawnOn = (testID: string) => screen.getByTestId(testID).querySelectorAll('img[src*="/stickers/"]').length;

  it('sticks stickers on a picture opened from its print, shows them on it, and posts them with it without sending the picture again', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    const p = await withPictures(client, 'file:///one.jpg', 'file:///two.jpg');
    // A tap on the picture itself opens it too.
    fireEvent.click(screen.getByTestId('composer-print-0'));
    expect(screen.getByText('Add stickers')).toBeTruthy();
    // The picture large, named as on its print.
    expect(screen.getByTestId('picture-stickers').querySelector('[role="img"][aria-label="Picture 1 of 2"]')).toBeTruthy();
    fireEvent.click(screen.getByTestId('picture-stickers-done'));

    stickOn('picture 2 of 2', 'Hevalo the deer', 'Gift');
    expect(drawnOn('composer-print-1-stickers')).toBe(2);
    expect(screen.queryByTestId('composer-print-0-stickers')).toBeNull();
    // The print's sticker button says how many it carries.
    expect(screen.getByTestId('composer-print-1-add-stickers').textContent).toBe('2');

    fireEvent.click(postButton());
    await waitFor(() =>
      expect(posted(client)).toEqual({
        type: 'gotin',
        body: '',
        media: [{ mediaKey: 'images/0.webp' }, { mediaKey: 'images/1.webp' }],
        decor: {
          paper: DEFAULT_PAPER,
          strokes: [],
          notes: [],
          stickers: [
            { kind: 'hevalo', x: MIDDLE.x, y: MIDDLE.y, size: STICKER_SIZE, turn: -6, on: 1 },
            { kind: 'gift', x: 356, y: 507, size: STICKER_SIZE, turn: 5, on: 1 },
          ],
        },
      }),
    );
    expect(p.upload).toHaveBeenCalledTimes(2);
  });

  it('moves a picture’s stickers with it when the pictures are reordered, and lets them go with a picture taken out', async () => {
    readAloud();
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    await withPictures(client, 'file:///a.jpg', 'file:///b.jpg', 'file:///c.jpg');
    stickOn('picture 1 of 3', 'Trophy');
    stickOn('picture 3 of 3', 'Open book');
    // The first picture moves after the second, and the last is taken out.
    fireEvent.click(screen.getByRole('button', { name: 'Describe picture 1 of 3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move picture 1 later' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove picture 3 of 3' }));
    expect(drawnOn('composer-print-1-stickers')).toBe(1);

    fireEvent.click(postButton());
    await waitFor(() =>
      expect(posted(client)).toMatchObject({
        media: [{ mediaKey: 'images/1.webp' }, { mediaKey: 'images/0.webp' }],
        decor: { stickers: [{ kind: 'trophy', on: 1 }] },
      }),
    );
  });

  it('counts the stickers on the post’s other pictures against what it can hold, and says so', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created()) });
    await withPictures(client, 'file:///a.jpg', 'file:///b.jpg');
    stickOn('picture 1 of 2', ...Array.from({ length: STICKERS_MAX - 1 }, () => 'Hevalo the deer'));
    fireEvent.click(screen.getByRole('button', { name: 'Add stickers to picture 2 of 2' }));
    const tile = () => screen.getByRole('button', { name: 'Gift' });
    expect(tile().getAttribute('aria-disabled')).not.toBe('true');
    fireEvent.click(tile());
    expect(tile().getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByTestId('picture-stickers-tray-hint').textContent).toBe(`A post can hold ${STICKERS_MAX} stickers. Remove one to add another.`);
    fireEvent.click(tile());
    fireEvent.click(screen.getByTestId('picture-stickers-done'));
    fireEvent.click(postButton());
    await waitFor(() => expect((posted(client) as { decor: LetterDecor }).decor.stickers).toHaveLength(STICKERS_MAX));
  });

  it('sticks stickers on a post’s paper, keeps them in its draft, and brings them back with it', async () => {
    const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': ok(created({ body: 'Silav' })) });
    testAuth.client = client;
    const store = memoryStore();
    const { unmount } = renderWithProviders(<ComposeScreen onExit={() => undefined} store={store} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Silav' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Kurdish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pomegranate' }));
    await waitFor(() => expect(screen.getByTestId('composer-paper-sticker-0')).toBeTruthy());
    await waitFor(() => expect(JSON.parse(store.data.get(KEY)!).decor.stickers).toHaveLength(1));
    const stuck = JSON.parse(store.data.get(KEY)!).decor.stickers[0] as PaperSticker;
    expect(stuck).toMatchObject({ kind: 'pomegranate', size: STICKER_SIZE });
    unmount();

    renderWithProviders(<ComposeScreen onExit={() => undefined} store={store} />);
    await screen.findByLabelText('Your post');
    await waitFor(() => expect(screen.getByTestId('composer-paper-sticker-0')).toBeTruthy());
    fireEvent.click(postButton());
    await waitFor(() => expect(posted(client)).toEqual({ type: 'gotin', body: 'Silav', decor: { paper: TYPED, strokes: [], notes: [], stickers: [stuck] } }));
  });

  it('says a post refused for too many stickers in the stickers’ own number', async () => {
    testAuth.client = fakeClient({ [DRAFTS]: ok({ posts: [] }), 'POST /library/posts': fail({ code: 'DECOR_TOO_MANY_STICKERS', status: 422 }) });
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} />);
    fireEvent.change(await screen.findByLabelText('Your post'), { target: { value: 'Silav' } });
    fireEvent.click(postButton());
    expect(await screen.findByText(`A post can hold ${STICKERS_MAX} stickers. Remove one to add another.`)).toBeTruthy();
  });
});
