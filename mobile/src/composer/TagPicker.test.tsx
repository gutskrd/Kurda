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
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { POST_TAGS, type PostTag } from '@kurda/shared';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { memoryStore } from '../keyboard/deviceStore';
import { resetHardwareBack } from '../navigation/testing/hardwareBack';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { ComposeScreen } from './ComposeScreen';

patchReactNativeWeb({ reduceMotion: true });

const POST = { id: 'post-1', authorId: 'me', type: 'gotin', title: null, body: 'Silav', status: 'published', media: [], meme: false, sourceCredit: null, updatedAt: '2026-10-14T10:00:00.000Z' };
const felt: HapticEvent[] = [];
let stopFelt: () => void = () => undefined;
beforeEach(() => {
  testAuth.user = { ...testAuth.user, id: 'me', knownAdult: true };
  felt.length = 0;
  resetHaptics();
  stopFelt = onHaptic((e) => felt.push(e));
});
afterEach(() => {
  cleanup();
  stopFelt();
  resetHardwareBack();
});

async function openComposer(props: Partial<Parameters<typeof ComposeScreen>[0]> = {}, routes: Parameters<typeof fakeClient>[0] = {}) {
  const client = fakeClient({ 'GET /me/library/drafts?limit=20': ok({ posts: [] }), 'POST /library/posts': ok({ post: POST }), ...routes });
  testAuth.client = client;
  renderWithProviders(<ComposeScreen onExit={() => undefined} store={memoryStore()} {...props} />);
  await screen.findByLabelText('Your post');
  return client;
}
const openTags = async () => {
  fireEvent.click(screen.getByTestId('composer-tags'));
  await screen.findByTestId('tags-sheet');
};
const tag = (name: PostTag) => screen.getByTestId(`tag-${name}`);
const chosen = () => POST_TAGS.filter((name) => screen.queryByTestId(`tag-${name}`)?.getAttribute('aria-checked') === 'true');
const done = () => fireEvent.click(within(screen.getByTestId('tags-sheet')).getByRole('button', { name: 'Done' }));

describe('the tags of a new post', () => {
  it('are chosen from the list, taken off again, and go with the post', async () => {
    const client = await openComposer();
    expect(screen.getByTestId('composer-tags').getAttribute('aria-label')).toBe('Add tags');
    await openTags();
    fireEvent.click(tag('newroz'));
    fireEvent.click(tag('food'));
    fireEvent.click(tag('poem'));
    expect(chosen()).toEqual(['newroz', 'poem', 'food']);
    fireEvent.click(tag('food'));
    expect(chosen()).toEqual(['newroz', 'poem']);
    done();
    await waitFor(() => expect(screen.getByTestId('composer-tags').getAttribute('aria-label')).toBe('Tags: Newroz, Poems'));
    fireEvent.change(screen.getByLabelText('Your post'), { target: { value: 'Silav' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post' }));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/library/posts')).toBe(true));
    expect(client.calls.find((c) => c.path === '/library/posts')!.body).toMatchObject({ body: 'Silav', tags: ['newroz', 'poem'] });
  });

  it('are three at most: a fourth is refused under the finger', async () => {
    await openComposer();
    await openTags();
    for (const name of ['music', 'food', 'village'] as const) fireEvent.click(tag(name));
    felt.length = 0;
    fireEvent.click(tag('sport'));
    expect(chosen()).toEqual(['music', 'food', 'village']);
    expect(felt).toEqual(['wrong']);
  });

  it('say how to meet safely once somebody asks people to meet', async () => {
    await openComposer();
    await openTags();
    expect(screen.queryByTestId('meet-note')).toBeNull();
    fireEvent.click(tag('meetup'));
    expect(screen.getByTestId('meet-note').textContent).toBe('Meet in public and tell someone.');
  });

  it.each([false, undefined])('offer nobody to meet people who is not known to be an adult (%s)', async (knownAdult) => {
    testAuth.user = { ...testAuth.user, knownAdult };
    await openComposer();
    await openTags();
    expect(tag('newroz')).toBeTruthy();
    expect(screen.queryByTestId('tag-meetup')).toBeNull();
  });
});

describe('the tags of a post being edited', () => {
  const before = { ...POST, tags: ['food', 'music'] };
  const edit = () => openComposer({ postId: 'post-1' }, { 'GET /library/posts/post-1': ok(before), 'PATCH /library/posts/post-1': ok(before) });
  const saved = async (client: ReturnType<typeof fakeClient>) => {
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'PATCH')).toBe(true));
    return client.calls.find((c) => c.method === 'PATCH')!.body;
  };

  it('stand as they were, and an edit of the words leaves them alone', async () => {
    const client = await edit();
    expect(screen.getByTestId('composer-tags').getAttribute('aria-label')).toBe('Tags: Food, Music');
    fireEvent.change(screen.getByLabelText('Your post'), { target: { value: 'Niha' } });
    expect(await saved(client)).toEqual({ body: 'Niha' });
  });

  it('can be changed alone', async () => {
    const client = await edit();
    await openTags();
    fireEvent.click(tag('music'));
    fireEvent.click(tag('village'));
    done();
    expect(await saved(client)).toEqual({ tags: ['food', 'village'] });
  });
});
