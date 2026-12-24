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
import { DEFAULT_PAPER, postDraftStorageKey } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { memoryStore } from '../keyboard/deviceStore';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { resetHardwareBack } from '../navigation/testing/hardwareBack';
import { watchDialogs } from '../testing/dialogs';
import type { LibraryPost } from '../library/types';
import type { ComposerPost } from './api';
import { ComposeScreen } from './ComposeScreen';

patchReactNativeWeb({ reduceMotion: true });

const DRAFTS = 'GET /me/library/drafts?limit=20';
const KEY = postDraftStorageKey('me');
const RULE_KEY = 'composer.replyRule:me';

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

/** The post being quoted, as its page reads it. */
const QUOTED: LibraryPost = {
  id: 'q1',
  authorId: 'u-azad',
  author: { id: 'u-azad', username: 'azad', avatarUrl: null },
  authorRole: 'user',
  type: 'gotin',
  title: null,
  body: 'Dar bi rehan e.',
  audioMediaId: null,
  audioUrl: null,
  language: 'ku',
  status: 'published',
  viewCount: 0,
  commentCount: 0,
  createdAt: '2026-10-14T10:00:00.000Z',
  updatedAt: '2026-10-14T10:00:00.000Z',
  publishedAt: '2026-10-14T10:00:00.000Z',
  media: [],
};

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
const write = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } });
const ruleSheet = async () => within(await screen.findByTestId('reply-rule-sheet'));

async function openComposer(props: Partial<Parameters<typeof ComposeScreen>[0]> & { store?: ReturnType<typeof memoryStore> } = {}, routes: Parameters<typeof fakeClient>[0] = {}) {
  const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), ...routes });
  testAuth.client = client;
  const store = props.store ?? memoryStore();
  await act(async () => {
    renderWithProviders(<ComposeScreen onExit={() => undefined} store={store} {...props} />);
  });
  await screen.findByLabelText('Your post');
  return { client, store };
}

describe('who may reply to a new post', () => {
  it('is said at the start of the foot and chosen in a sheet, each pick felt, and sent with the post', async () => {
    const onExit = vi.fn();
    const { client } = await openComposer({ onExit }, { 'POST /library/posts': ok(created()) });
    const chip = screen.getByTestId('composer-reply-rule');
    // Who, in a word, beside the count; the whole rule is what a screen reader says.
    expect(chip.textContent).toBe('Anyone');
    expect(chip.getAttribute('aria-label')).toBe('Anyone can reply');
    // It starts the foot, before the count and Post.
    expect(chip.parentElement).toBe(postButton().parentElement);

    fireEvent.click(chip);
    const sheet = await ruleSheet();
    expect(sheet.getByText('You can always reply to your own post.')).toBeTruthy();
    expect(sheet.getAllByRole('radio').map((r) => [r.getAttribute('aria-label') ?? r.textContent, r.getAttribute('aria-checked')])).toEqual([
      ['Anyone', 'true'],
      ['Your friends', 'false'],
      ['Only you', 'false'],
    ]);
    felt.length = 0;
    fireEvent.click(sheet.getByRole('radio', { name: 'Your friends' }));
    expect(felt).toContain('select');
    expect(sheet.getByRole('radio', { name: 'Your friends' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sheet.getByRole('button', { name: 'Done' }));
    expect(screen.getByTestId('composer-reply-rule').getAttribute('aria-label')).toBe('Friends can reply');

    write(screen.getByLabelText('Your post'), 'Tenê ji bo hevalan');
    fireEvent.click(postButton());
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toEqual({
      type: 'gotin',
      body: 'Tenê ji bo hevalan',
      replyRule: 'friends',
      decor: { paper: { ...DEFAULT_PAPER, text: 104 }, strokes: [], notes: [] },
    });
  });

  it('starts the next post with the writer’s last choice', async () => {
    const store = memoryStore();
    await openComposer({ store });
    fireEvent.click(screen.getByTestId('composer-reply-rule'));
    fireEvent.click((await ruleSheet()).getByRole('radio', { name: 'Only you' }));
    await waitFor(() => expect(store.data.get(RULE_KEY)).toBe('author'));
    cleanup();

    await openComposer({ store: memoryStore({ [RULE_KEY]: 'author' }) });
    expect(screen.getByTestId('composer-reply-rule').getAttribute('aria-label')).toBe('Only you can reply');
  });

  it('is also in the “⋯”, with the title, the source and starting over', async () => {
    const dialogs = watchDialogs();
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    expect(dialogs.choices(0)).toEqual(['Who can reply and quote…', 'Add a title', 'Add a source', 'Start over', 'Cancel']);
    dialogs.press(0, 'Who can reply and quote…');
    expect(await screen.findByTestId('reply-rule-sheet')).toBeTruthy();
  });
});

describe('the “⋯” in the composer', () => {
  it('adds and removes the title and the source', async () => {
    const dialogs = watchDialogs();
    await openComposer();
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    dialogs.press(0, 'Add a title');
    write(screen.getByLabelText('Title (stories and poems need one)'), 'Şev');
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    dialogs.press(1, 'Add a source');
    expect(screen.getByLabelText('Source or credit')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    expect(dialogs.choices(2)).toEqual(['Who can reply and quote…', 'Remove the title', 'Remove the source', 'Start over', 'Cancel']);
    dialogs.press(2, 'Remove the title');
    expect(screen.queryByLabelText('Title (stories and poems need one)')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    dialogs.press(3, 'Remove the source');
    expect(screen.queryByLabelText('Source or credit')).toBeNull();
  });

  it('starts over only once asked, clearing the words, the poll, the quote and the kept draft', async () => {
    const dialogs = watchDialogs();
    const { store } = await openComposer({ quoteOf: 'q1' }, { 'GET /library/posts/q1': ok(QUOTED) });
    expect(await screen.findByTestId('quote-card')).toBeTruthy();
    write(screen.getByLabelText('Your post'), 'Kîjan?');
    fireEvent.click(screen.getByRole('button', { name: 'Add a poll' }));
    await waitFor(() => expect(store.data.get(KEY)).toContain('Kîjan?'));

    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    dialogs.press(0, 'Start over');
    expect(dialogs.title(1)).toBe('Start over?');
    expect(dialogs.message(1)).toBe('Everything written in this post will be cleared.');
    expect(dialogs.choices(1)).toEqual(['Cancel', 'Start over']);
    // Nothing goes until it is confirmed.
    expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('Kîjan?');

    dialogs.press(1, 'Start over');
    expect((screen.getByLabelText('Your post') as HTMLTextAreaElement).value).toBe('');
    expect(screen.queryByTestId('composer-poll')).toBeNull();
    expect(screen.queryByTestId('quote-card')).toBeNull();
    await waitFor(() => expect(store.data.has(KEY)).toBe(false));
  });
});

describe('who may reply to a post being edited', () => {
  it('is changed and saved with the edit, and the “⋯” has no starting over', async () => {
    const dialogs = watchDialogs();
    const before = created({ body: 'Silav', replyRule: 'anyone' });
    const client = fakeClient({ 'GET /library/posts/post-1': ok(before), 'PATCH /library/posts/post-1': ok({ ...before, replyRule: 'author' }) });
    testAuth.client = client;
    const onExit = vi.fn();
    renderWithProviders(<ComposeScreen postId="post-1" onExit={onExit} />);
    fireEvent.click(await screen.findByTestId('composer-reply-rule'));
    fireEvent.click((await ruleSheet()).getByRole('radio', { name: 'Only you' }));
    fireEvent.click((await ruleSheet()).getByRole('button', { name: 'Done' }));
    fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    expect(dialogs.choices(0)).not.toContain('Start over');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ replyRule: 'author' });
  });
});

describe('quoting a post', () => {
  it('shows the quoted post under the words, keeps it in the draft and sends it', async () => {
    const onExit = vi.fn();
    const { client, store } = await openComposer({ onExit, quoteOf: 'q1' }, { 'GET /library/posts/q1': ok(QUOTED), 'POST /library/posts': ok(created()) });
    const card = await screen.findByTestId('quote-card');
    expect(card.getAttribute('aria-label')).toBe('Quoted post by azad: Dar bi rehan e.');
    // Not opened from the composer, where a tap would lose the place.
    expect(screen.queryByRole('link')).toBeNull();
    write(screen.getByLabelText('Your post'), 'Rast e');
    await waitFor(() => expect(JSON.parse(store.data.get(KEY) ?? '{}').quoteOf).toBe('q1'));
    fireEvent.click(postButton());
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toEqual({ type: 'gotin', body: 'Rast e', quoteOf: 'q1', decor: { paper: { ...DEFAULT_PAPER, text: 104 }, strokes: [], notes: [] } });
  });

  it('closes at once while nothing is written, and keeps no draft', async () => {
    const onExit = vi.fn();
    const { store } = await openComposer({ onExit, quoteOf: 'q1' }, { 'GET /library/posts/q1': ok(QUOTED) });
    expect(await screen.findByTestId('quote-card')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Keep this draft?')).toBeNull();
    expect(store.data.has(KEY)).toBe(false);
  });

  it('is taken off with its ✕, and the post goes without it', async () => {
    const onExit = vi.fn();
    const { client } = await openComposer({ onExit, quoteOf: 'q1' }, { 'GET /library/posts/q1': ok(QUOTED), 'POST /library/posts': ok(created()) });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove quote' }));
    expect(screen.queryByTestId('quote-card')).toBeNull();
    write(screen.getByLabelText('Your post'), 'Rast e');
    fireEvent.click(postButton());
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(client.calls.find((c) => c.method === 'POST' && c.path === '/library/posts')?.body).toEqual({ type: 'gotin', body: 'Rast e', decor: { paper: { ...DEFAULT_PAPER, text: 104 }, strokes: [], notes: [] } });
  });

  it('shows a post no longer there as gone', async () => {
    await openComposer({ quoteOf: 'q1' }, { 'GET /library/posts/q1': fail({ status: 404, code: 'NOT_FOUND' }) });
    expect((await screen.findByTestId('quote-card')).textContent).toBe('This post is unavailable.');
    expect(screen.getByRole('button', { name: 'Remove quote' })).toBeTruthy();
  });

  it('says why when the server will not let it be quoted', async () => {
    await openComposer({ quoteOf: 'q1' }, { 'GET /library/posts/q1': ok(QUOTED), 'POST /library/posts': fail({ status: 403, code: 'QUOTE_NOT_ALLOWED' }) });
    await screen.findByTestId('quote-card');
    write(screen.getByLabelText('Your post'), 'Rast e');
    fireEvent.click(postButton());
    expect(await screen.findByText('Its author has limited who can quote it.')).toBeTruthy();
  });
});
