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
import { watchDialogs } from '../testing/dialogs';
import { showSnack } from './snack';
import { SNACK_ACTION_MS, SNACK_MS, SnackBar } from './SnackBar';

patchReactNativeWeb({ reduceMotion: true });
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
/** Saving and letting go are the first line of the post’s own menu. */
async function menu(choice: 'Save' | 'Remove from saved'): Promise<void> {
  const dialogs = watchDialogs();
  fireEvent.click(screen.getByRole('button', { name: 'Post options' }));
  expect(dialogs.choices(0)[0]).toBe(choice);
  await act(async () => dialogs.press(0, choice));
}

describe('the snack at the foot of the screen', () => {
  it('says a save once the server kept it, and See all opens Saved', async () => {
    testAuth.client = fakeClient({ 'POST /posts/library/p1/bookmark': ok({ on: true, engagement: engagement(true) }) });
    renderWithProviders(
      <>
        <FeedCard item={post} />
        <SnackBar />
      </>,
    );
    await menu('Save');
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
    await menu('Remove from saved');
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
    await menu('Save');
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
});
