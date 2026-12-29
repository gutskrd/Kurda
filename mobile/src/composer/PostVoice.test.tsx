// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../navigation/hardwareBack', () => import('../navigation/testing/hardwareBack'));
vi.mock('expo-image-picker', () => ({}));
vi.mock('expo-camera', () => ({ CameraView: () => null, useCameraPermissions: () => [{ granted: true, status: 'granted', canAskAgain: true }, async () => undefined] }));
vi.mock('expo-file-system/legacy', () => import('../recording/testing/fakeMic'));
vi.mock('../library/voiceUpload', () => ({ uploadVoiceNote: vi.fn() }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import { postDraftStorageKey } from '@kurda/shared';
import { memoryStore } from '../keyboard/deviceStore';
import { uploadVoiceNote } from '../library/voiceUpload';
import { resetHardwareBack } from '../navigation/testing/hardwareBack';
import { DENIED, mic } from '../recording/testing/fakeMic';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { watchNotices } from '../testing/notices';
import type { ComposerPost } from './api';
import { ComposeScreen } from './ComposeScreen';

patchReactNativeWeb({ reduceMotion: true });

const DRAFTS = 'GET /me/library/drafts?limit=20';
const KEY = postDraftStorageKey('me');
const LOUD = '9'.repeat(40);
const TAKE = 'file:///cache/Audio/take-1.m4a';
const upload = vi.mocked(uploadVoiceNote);

const post = (over: Partial<ComposerPost> = {}): ComposerPost => ({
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

beforeEach(() => {
  testAuth.user = { ...testAuth.user, id: 'me', knownAdult: undefined, premiumUntil: null };
  mic.reset();
  upload.mockReset();
  upload.mockResolvedValue({ ok: true, audioMediaId: 'voice-note/new', url: 'https://cdn.test/new' });
});
afterEach(() => {
  cleanup();
  resetHardwareBack();
  vi.restoreAllMocks();
});

const settle = (): Promise<void> => act(async () => undefined);
const button = (name: string): HTMLElement => screen.getByRole('button', { name });

async function open(props: Partial<Parameters<typeof ComposeScreen>[0]> = {}, routes: Parameters<typeof fakeClient>[0] = {}) {
  const client = fakeClient({ [DRAFTS]: ok({ posts: [] }), ...routes });
  testAuth.client = client;
  const store = props.store ?? memoryStore();
  const onExit = vi.fn();
  renderWithProviders(<ComposeScreen onExit={onExit} store={store} {...props} />);
  await screen.findByLabelText('Your post');
  return { client, store, onExit };
}

async function record(ms: number, db: number | undefined = -9): Promise<void> {
  fireEvent.click(button('Record your voice'));
  await settle();
  act(() => mic.recorder!.run(ms, db));
  fireEvent.click(button('Stop recording'));
  await settle();
}

describe('a voice on a post', () => {
  it('is recorded in the place of the tools, then stands over them as its readers will see it', async () => {
    await open();
    fireEvent.click(button('Record your voice'));
    await settle();
    expect(screen.queryByTestId('composer-tools')).toBeNull();
    act(() => mic.recorder!.run(7000, -9));
    expect(screen.getByTestId('composer-recording-time').textContent).toBe('0:07');
    // Not while the microphone runs.
    fireEvent.click(button('Post'));
    expect(await screen.findByText('Stop the recording first')).toBeTruthy();

    fireEvent.click(button('Stop recording'));
    await settle();
    expect(screen.getByTestId('composer-tools')).toBeTruthy();
    expect(button('Listen to the voice, 0:07')).toBeTruthy();
    expect(button('Record your voice').getAttribute('aria-selected')).toBe('true');
  });

  it('is a post without a word, and goes up as the post does', async () => {
    const { client, onExit } = await open({}, { 'POST /library/posts': ok(post()) });
    await record(7000);
    expect(upload).not.toHaveBeenCalled();
    fireEvent.click(button('Post'));
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(upload.mock.calls[0]![1]).toEqual({ uri: TAKE, bars: LOUD });
    expect(client.calls.find((c) => c.path === '/library/posts')?.body).toMatchObject({ body: '', audioMediaId: 'voice-note/new' });
  });

  it('is not sent a second time when only the post was refused', async () => {
    let tries = 0;
    const { onExit } = await open({}, { 'POST /library/posts': () => (++tries === 1 ? fail({ code: 'INTERNAL' }) : ok(post())) });
    await record(7000);
    fireEvent.click(button('Post'));
    await waitFor(() => expect(tries).toBe(1));
    await settle();
    fireEvent.click(button('Post'));
    await waitFor(() => expect(onExit).toHaveBeenCalled());
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it('that could not go up says why and stays, with nothing posted', async () => {
    upload.mockResolvedValue({ ok: false, error: 'That’s enough recordings for today.' });
    const { client } = await open();
    await record(7000);
    fireEvent.click(button('Post'));
    expect(await screen.findByText('That’s enough recordings for today.')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/library/posts')).toBe(false);
    expect(button('Listen to the voice, 0:07')).toBeTruthy();
  });

  it('is kept with the draft, and gone from it once taken off', async () => {
    const { store } = await open();
    await record(7000);
    await waitFor(async () => expect(JSON.parse((await store.get(KEY)) ?? '{}').voice).toEqual({ localUri: TAKE, mediaKey: null, ms: 7000, bars: LOUD }));
    cleanup();
    await open({ store });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove recording' }));
    expect(screen.queryByTestId('composer-voice')).toBeNull();
    // Nothing else was on the draft.
    await waitFor(async () => expect(await store.get(KEY)).toBeNull());
  });

  it('is not kept for a slip of the finger or a silence, and the one before stays', async () => {
    const notices = watchNotices();
    await open();
    await record(7000);
    await record(400);
    expect(notices.mock.lastCall?.[0]).toBe('Too short. Record a little longer.');
    await record(5000, -160);
    expect(notices.mock.lastCall?.[0]).toBe('We couldn’t hear anything. Try again.');
    expect(button('Listen to the voice, 0:07')).toBeTruthy();
    expect(mic.deleted).toEqual(['file:///cache/Audio/take-2.m4a', 'file:///cache/Audio/take-3.m4a']);
  });

  it('stops by itself after five minutes', async () => {
    await open();
    fireEvent.click(button('Record your voice'));
    await settle();
    act(() => mic.recorder!.run(300_040, -9));
    await settle();
    expect(button('Listen to the voice, 5:00')).toBeTruthy();
  });

  it('says where to turn a refused microphone on', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    mic.answer = DENIED;
    await open();
    fireEvent.click(button('Record your voice'));
    await settle();
    expect(alert.mock.calls[0]!.slice(0, 2)).toEqual(['Microphone needed', 'The microphone is off for Hevalo. You can turn it on in your phone’s settings.']);
    expect(screen.getByTestId('composer-tools')).toBeTruthy();
  });

  it('already on a post stays with an edit, and goes only when it is taken off', async () => {
    const mine = post({ body: 'Guhdarî bike', audioMediaId: 'voice-note/old', audioUrl: 'https://cdn.test/old', voice: { url: 'https://cdn.test/old', ms: 9000, bars: LOUD } });
    const { client } = await open({ postId: 'post-1' }, { 'GET /library/posts/post-1': ok(mine), 'PATCH /library/posts/post-1': ok(post()) });
    expect(button('Listen to the voice, 0:09')).toBeTruthy();
    expect(button('Save').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button('Remove recording'));
    fireEvent.click(button('Save'));
    await waitFor(() => expect(client.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ audioMediaId: null }));
  });
});
