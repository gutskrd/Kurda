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
import { PAGE_BREAK, POST_PAGES_MAX, READY_PAPERS, TYPED_TEXT, postDraftStorageKey } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { memoryStore } from '../keyboard/deviceStore';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { resetHardwareBack } from '../navigation/testing/hardwareBack';
import { watchNotices } from '../testing/notices';
import type { ComposerPost } from './api';
import { ComposeScreen, type PickedPicture } from './ComposeScreen';
import type { PictureUpload } from './upload';

patchReactNativeWeb({ reduceMotion: true });

const DRAFTS = 'GET /me/library/drafts?limit=20';
const KEY = postDraftStorageKey('me');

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

/** A picture picked from the library and uploaded at once. */
function onePicture() {
  const pick = vi.fn(async (): Promise<PickedPicture[]> => [{ uri: 'file:///one.jpg', contentType: 'image/jpeg' }]);
  const upload = vi.fn(async (): Promise<PictureUpload> => ({ ok: true, mediaKey: 'images/one.webp', url: null, width: 800, height: 600, review: 'clear' }));
  return { pick, upload };
}

const felt: HapticEvent[] = [];
let stopFelt: () => void = () => undefined;
beforeEach(() => {
  testAuth.user = { ...testAuth.user, id: 'me', knownAdult: undefined, premiumUntil: null };
  felt.length = 0;
  resetHaptics();
  stopFelt = onHaptic((e) => felt.push(e));
});
afterEach(() => {
  cleanup();
  stopFelt();
  resetHardwareBack();
});

const postButton = () => screen.getByRole('button', { name: 'Post' });
const choice = (n: number) => screen.getByLabelText(`Choice ${n}`) as HTMLInputElement;
const length = (name: string) => within(screen.getByTestId('composer-poll')).getByRole('radio', { name });
const write = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });

async function openComposer(props: Partial<Parameters<typeof ComposeScreen>[0]> & { store?: ReturnType<typeof memoryStore> } = {}, routes: Parameters<typeof fakeClient>[0] = {}) {
  const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), ...routes });
  testAuth.client = client;
  const store = props.store ?? memoryStore();
  renderWithProviders(<ComposeScreen onExit={() => undefined} store={store} {...props} />);
  await screen.findByLabelText('Your post');
  return { client, store };
}

describe('writing a poll', () => {
  it('opens under the words with two choices and a day, the words then asking its question', async () => {
    await openComposer();
    expect(screen.queryByTestId('composer-poll')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    expect(felt).toContain('tap');
    expect(screen.getByTestId('composer-poll')).toBeTruthy();
    expect(choice(1).value).toBe('');
    expect(choice(2).value).toBe('');
    expect(choice(1).getAttribute('placeholder')).toBe('Choice 1');
    expect(screen.queryByLabelText('Choice 3')).toBeNull();
    expect(screen.getByLabelText('Your post').getAttribute('placeholder')).toBe('Ask a question…');
    // The length: one day to start with.
    expect(length('1 day').getAttribute('aria-checked')).toBe('true');
    expect(length('3 days').getAttribute('aria-checked')).toBe('false');
    expect(length('1 week').getAttribute('aria-checked')).toBe('false');
    fireEvent.click(length('1 week'));
    expect(length('1 week').getAttribute('aria-checked')).toBe('true');
    expect(length('1 day').getAttribute('aria-checked')).toBe('false');
  });

  it('adds choices up to four, each new one taking the cursor, and only the third and fourth can go', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    expect(screen.queryByRole('button', { name: /Remove choice/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Add a choice' }));
    await waitFor(() => expect(document.activeElement).toBe(choice(3)));
    fireEvent.click(screen.getByRole('button', { name: 'Add a choice' }));
    await waitFor(() => expect(document.activeElement).toBe(choice(4)));
    // Four is the most.
    expect(screen.queryByRole('button', { name: 'Add a choice' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Remove choice/ }).map((b) => b.getAttribute('aria-label'))).toEqual(['Remove choice 3', 'Remove choice 4']);

    write(choice(3), 'Av');
    write(choice(4), 'Dew');
    fireEvent.click(screen.getByRole('button', { name: 'Remove choice 3' }));
    expect(screen.queryByLabelText('Choice 4')).toBeNull();
    expect(choice(3).value).toBe('Dew');
    expect(screen.getByRole('button', { name: 'Add a choice' })).toBeTruthy();
  });

  it('goes on to the next choice with the keyboard’s key, which closes the keyboard at the last', async () => {
    await openComposer();
    write(screen.getByLabelText('Your post'), 'Çay an qehwe?');
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    act(() => choice(1).focus());
    expect(choice(1).getAttribute('enterkeyhint')).toBe('next');
    fireEvent.keyDown(choice(1), { key: 'Enter' });
    expect(document.activeElement).toBe(choice(2));
    expect(choice(2).getAttribute('enterkeyhint')).toBe('done');
    fireEvent.keyDown(choice(2), { key: 'Enter' });
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('leaves the cursor in a choice that was gone to before the words had it', async () => {
    await openComposer();
    write(screen.getByLabelText('Your post'), 'Çay an qehwe?');
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    act(() => choice(1).focus());
    await act(() => new Promise((done) => setTimeout(done, 450)));
    expect(document.activeElement).toBe(choice(1));
  });

  it('holds a choice to forty characters, counting down over the last ten', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    expect(choice(1).getAttribute('maxlength')).toBe('40');
    write(choice(1), 'a'.repeat(29));
    expect(screen.queryByText('11 left')).toBeNull();
    write(choice(1), 'a'.repeat(30));
    expect(screen.getByText('10 left')).toBeTruthy();
  });

  it('says over Post what the poll still needs', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    fireEvent.click(postButton());
    expect(await screen.findByText('Write your question above the choices.')).toBeTruthy();
    write(screen.getByLabelText('Your post'), 'Kîjan çêtir e?');
    fireEvent.click(postButton());
    expect(await screen.findByText('Fill in every choice or remove it.')).toBeTruthy();
    write(choice(1), 'Çay');
    write(choice(2), 'çay');
    fireEvent.click(postButton());
    expect(await screen.findByText('Each choice needs to be different.')).toBeTruthy();
  });

  it('posts the poll with its length under the words that ask it, an unused third choice let go', async () => {
    const onExit = vi.fn();
    const { client } = await openComposer({ onExit }, { 'POST /library/posts': ok(created({ body: 'Kîjan çêtir e?' })) });
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    write(screen.getByLabelText('Your post'), 'Kîjan çêtir e?');
    write(choice(1), 'Çay');
    write(choice(2), 'Qehwe');
    fireEvent.click(screen.getByRole('button', { name: 'Add a choice' }));
    fireEvent.click(length('3 days'));
    fireEvent.click(postButton());
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toEqual({
      type: 'gotin',
      body: 'Kîjan çêtir e?',
      poll: { choices: ['Çay', 'Qehwe'], days: 3 },
      decor: { paper: { ...READY_PAPERS[0], text: TYPED_TEXT.latin }, strokes: [], notes: [] },
    });
  });

  it('is taken off with its ✕', async () => {
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove poll' }));
    expect(screen.queryByTestId('composer-poll')).toBeNull();
    expect(screen.getByLabelText('Your post').getAttribute('placeholder')).not.toBe('Ask a question…');
  });
});

describe('a poll and pictures', () => {
  it('puts a picture added to a poll on the page after it', async () => {
    const p = onePicture();
    await openComposer({ pick: p.pick, upload: p.upload });
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    write(screen.getByLabelText('Your post'), 'Kîjan?');
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalled());
    expect(screen.getByTestId('composer-page-1').getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByTestId('composer-poll')).toBeNull();
    fireEvent.click(screen.getByTestId('composer-page-0'));
    expect(screen.getByTestId('composer-poll')).toBeTruthy();
    expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Kîjan?');
  });

  it('puts a poll added to pictures on a page of its own, each picture on one too', async () => {
    const p = onePicture();
    await openComposer({ pick: p.pick, upload: p.upload });
    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    expect(screen.getByTestId('composer-poll')).toBeTruthy();
    expect(screen.getByTestId('composer-page-1').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByTestId('composer-page-0'));
    expect(screen.queryByTestId('composer-poll')).toBeNull();
    expect(screen.getAllByTestId(/^composer-page-\d+$/)).toHaveLength(2);
  });
});

describe('a poll in a draft', () => {
  describe('begun on the “+” screen while a draft waits', () => {
    const waiting = (...words: string[]) =>
      memoryStore({ [KEY]: JSON.stringify({ version: 1, type: null, title: '', body: words.join(PAGE_BREAK), pictures: [], meme: false, sourceCredit: '', savedAt: Date.now() }) });

    it('asks the words of a single page', async () => {
      await openComposer({ start: 'poll', store: waiting('Çay an qehwe?') });
      expect(await screen.findByTestId('composer-poll')).toBeTruthy();
      expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Çay an qehwe?');
      expect(screen.queryByTestId('composer-page-1')).toBeNull();
    });

    it('opens on a page of its own behind several, so it is never out of sight', async () => {
      await openComposer({ start: 'poll', store: waiting('Em hatin.', 'Em li vir in.') });
      expect(await screen.findByTestId('composer-poll')).toBeTruthy();
      expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('');
      expect(screen.getByTestId('composer-page-2')).toBeTruthy();
      expect(screen.queryByTestId('composer-page-3')).toBeNull();
      fireEvent.click(screen.getByTestId('composer-page-0'));
      expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Em hatin.');
      expect(screen.queryByTestId('composer-poll')).toBeNull();
    });

    it('takes the last page where that is still empty', async () => {
      await openComposer({ start: 'poll', store: waiting('Em hatin.', '') });
      expect(await screen.findByTestId('composer-poll')).toBeTruthy();
      expect(screen.getByTestId('composer-page-1')).toBeTruthy();
      expect(screen.queryByTestId('composer-page-2')).toBeNull();
    });

    it('says so when the draft has no page left for it', async () => {
      const notices = watchNotices();
      await openComposer({ start: 'poll', store: waiting(...Array.from({ length: POST_PAGES_MAX }, (_, i) => `Rûpel ${i + 1}`)) });
      await waitFor(() => expect(notices).toHaveBeenCalledWith(`A post can have up to ${POST_PAGES_MAX} pages.`));
      expect(screen.queryByTestId('composer-poll')).toBeNull();
      expect(postButton().getAttribute('aria-disabled')).not.toBe('true');
    });
  });

  it('is kept on the phone as it is written, and comes back with it', async () => {
    const { store } = await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    write(screen.getByLabelText('Your post'), 'Kîjan?');
    write(choice(1), 'Çay');
    fireEvent.click(screen.getByRole('button', { name: 'Add a choice' }));
    fireEvent.click(length('1 week'));
    await waitFor(() => expect(JSON.parse(store.data.get(KEY) ?? '{}').poll).toEqual({ choices: ['Çay', '', ''], days: 7 }));
    cleanup();

    await act(async () => {
      renderWithProviders(<ComposeScreen onExit={() => undefined} store={store} />);
    });
    await waitFor(() => expect(choice(1).value).toBe('Çay'));
    expect(choice(3).value).toBe('');
    expect(length('1 week').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByLabelText('Your post').getAttribute('placeholder')).toBe('Ask a question…');
  });
});

describe('a posted poll', () => {
  it('shows in an edit as it went up, and cannot be changed or added', async () => {
    const poll = { choices: [{ text: 'Çay', votes: 3 }, { text: 'Qehwe', votes: 1 }], voters: 4, endsAt: '2099-01-01T00:00:00Z', ended: false, mine: null, canVote: false };
    testAuth.client = fakeClient({ 'GET /library/posts/post-1': ok(created({ body: 'Kîjan?', poll })) });
    renderWithProviders(<ComposeScreen postId="post-1" onExit={() => undefined} />);
    const locked = await screen.findByTestId('composer-poll-locked');
    expect(locked.textContent).toContain('Çay');
    expect(locked.textContent).toContain('Qehwe');
    expect(screen.getByText('Polls can’t be changed after posting.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a poll' })).toBeNull();
    expect(screen.queryByLabelText('Choice 1')).toBeNull();
  });
});

describe('stickers', () => {
  it('has one way to them on the paper, its own tab, and one on a picture', async () => {
    const p = onePicture();
    await openComposer({ pick: p.pick, upload: p.upload });
    expect(screen.getByRole('tab', { name: 'Stickers' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.queryByRole('button', { name: 'Add stickers' })).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Stickers' }));
    expect(screen.getByRole('tab', { name: 'Stickers' }).getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Add pictures' }));
    await waitFor(() => expect(p.upload).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole('button', { name: /^Add stickers to picture/ }));
    expect(await screen.findByTestId('picture-stickers')).toBeTruthy();
  });
});
