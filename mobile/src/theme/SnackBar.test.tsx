// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { FeedCard } from '../feed/FeedCard';
import { NO_ENGAGEMENT, type FeedItem } from '../feed/types';
import { showSnack } from './snack';
import { SNACK_ACTION_MS, SNACK_MS, SnackBar } from './SnackBar';

patchReactNativeWeb({ reduceMotion: true, screenReader: false });
beforeEach(() => navigation.navigate.mockReset());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const snacks = () => screen.queryAllByTestId('snack').map((n) => n.textContent);

const post: FeedItem = {
  key: 'library:p1',
  id: 'p1',
  targetType: 'library',
  kind: 'poem',
  title: 'Şev',
  excerpt: 'Şev e…',
  imageUrl: null,
  href: '/library/p1',
  viewCount: 0,
  at: '2026-10-19T10:00:00Z',
  author: { id: 'u2', username: 'baran', displayName: null, avatarUrl: null },
  commentCount: 0,
  engagement: NO_ENGAGEMENT,
};
const engagement = (bookmarked: boolean) => ({ ...NO_ENGAGEMENT, bookmarked });
const press = (name: 'Save' | 'Remove from saved') => act(async () => fireEvent.click(screen.getByRole('button', { name })));

describe('the snack at the foot of the screen', () => {
  it('says a save once the server kept it, and See all opens Saved', async () => {
    testAuth.client = fakeClient({ 'POST /posts/library/p1/bookmark': ok({ on: true, engagement: engagement(true) }) });
    renderWithProviders(
      <>
        <FeedCard item={post} />
        <SnackBar />
      </>,
    );
    await press('Save');
    expect(snacks()).toEqual(['SavedSee all']);
    fireEvent.click(screen.getByRole('button', { name: 'See all' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Saved');
  });

  it('stands on the bar’s solid fill, so its words are read over any page', () => {
    renderWithProviders(<SnackBar />);
    act(() => showSnack({ text: 'Saved' }));
    expect(getComputedStyle(screen.getByTestId('snack')).backgroundColor).toBe('rgb(36, 39, 43)');
  });

  it('says a post let go of plainly, with nothing to press', async () => {
    testAuth.client = fakeClient({ 'POST /posts/library/p1/bookmark': ok({ on: false, engagement: engagement(false) }) });
    renderWithProviders(
      <>
        <FeedCard item={{ ...post, engagement: engagement(true) }} />
        <SnackBar />
      </>,
    );
    await press('Remove from saved');
    expect(snacks()).toEqual(['Removed from saved']);
    expect(screen.queryByTestId('snack-action')).toBeNull();
  });

  it('says nothing when the server refused the save', async () => {
    testAuth.client = fakeClient({ 'POST /posts/library/p1/bookmark': { ok: false, status: 500, error: { code: 'INTERNAL', message: 'x' } } } as never);
    renderWithProviders(
      <>
        <FeedCard item={post} />
        <SnackBar />
      </>,
    );
    await press('Save');
    expect(snacks()).toEqual([]);
  });

  it('shows one at a time, the newest in place of the last, and reads each out', () => {
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    renderWithProviders(<SnackBar />);
    act(() => {
      showSnack({ text: 'Saved' });
      showSnack({ text: 'Link copied' });
    });
    expect(snacks()).toEqual(['Link copied']);
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('goes by itself, a little later when it offers a next step', () => {
    vi.useFakeTimers();
    renderWithProviders(<SnackBar />);
    act(() => showSnack({ text: 'Link copied' }));
    act(() => vi.advanceTimersByTime(SNACK_MS + 500));
    expect(snacks()).toEqual([]);
    act(() => showSnack({ text: 'Saved', action: { label: 'See all', onPress: () => undefined } }));
    act(() => vi.advanceTimersByTime(SNACK_MS + 500));
    expect(snacks()).toEqual(['SavedSee all']);
    act(() => vi.advanceTimersByTime(SNACK_ACTION_MS - SNACK_MS + 500));
    expect(snacks()).toEqual([]);
  });

  it('tells whoever raised it that it is gone, once: by itself, for the next one, or answered', async () => {
    vi.useFakeTimers();
    renderWithProviders(<SnackBar />);
    const gone = { first: vi.fn(), second: vi.fn(), third: vi.fn() };
    act(() => showSnack({ text: 'one', onGone: gone.first }));
    expect(gone.first).not.toHaveBeenCalled();
    act(() => showSnack({ text: 'two', onGone: gone.second }));
    expect(gone.first).toHaveBeenCalledTimes(1);
    await act(async () => void (await vi.advanceTimersByTimeAsync(SNACK_MS + 1000)));
    expect(gone.second).toHaveBeenCalledTimes(1);
    act(() => showSnack({ text: 'three', action: { label: 'Undo', onPress: vi.fn() }, onGone: gone.third }));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(SNACK_ACTION_MS + 1000)));
    expect(Object.values(gone).map((g) => g.mock.calls.length)).toEqual([1, 1, 1]);
  });
});
