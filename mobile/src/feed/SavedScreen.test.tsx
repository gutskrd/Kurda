// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { NO_ENGAGEMENT } from './types';
import { navigation, refocus } from '../play/testing/navigation';
import { en } from '../i18n/catalogues/en';
import { SavedScreen } from './SavedScreen';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const saved = (id: string) => ({
  key: `library:${id}`,
  targetType: 'library',
  id,
  kind: 'poem',
  title: `Helbest ${id}`,
  excerpt: 'Şev e…',
  imageUrl: null,
  images: [],
  href: `/library/${id}`,
  viewCount: 0,
  at: '2026-10-19T10:00:00Z',
  author: { id: 'u1', username: 'rojda', displayName: null, avatarUrl: null },
  commentCount: 0,
  engagement: { ...NO_ENGAGEMENT, bookmarked: true },
});

describe('the saved posts, come back to from one of them', () => {
  it('keeps the list on the screen, and lets go of the post that was unsaved on its own page', async () => {
    let reads = 0;
    const client = fakeClient({
      // The whole list both times (shorter than a page): three, then the two still saved.
      'GET /me/saved?limit=20&offset=0': () => ok({ items: reads++ === 0 ? [saved('a'), saved('b'), saved('c')] : [saved('a'), saved('c')] }),
    });
    testAuth.client = client;
    renderWithProviders(<SavedScreen onExit={() => undefined} />);
    expect(await screen.findByText('Helbest b')).toBeTruthy();

    act(() => refocus());
    // Still there while the list is asked for again: no grey, no empty list.
    expect(screen.getByText('Helbest a')).toBeTruthy();
    expect(screen.queryByTestId('skeleton')).toBeNull();
    await waitFor(() => expect(screen.queryByText('Helbest b')).toBeNull());
    expect(screen.getByText('Helbest a')).toBeTruthy();
    expect(screen.getByText('Helbest c')).toBeTruthy();
  });
});

describe('the saved posts, before anything is saved', () => {
  it('says what belongs here, and leads to the posts there are to keep', async () => {
    testAuth.client = fakeClient({ 'GET /me/saved?limit=20&offset=0': ok({ items: [] }) });
    navigation.navigate.mockReset();
    renderWithProviders(<SavedScreen onExit={() => undefined} />);
    expect(await screen.findByText('Nothing saved yet')).toBeTruthy();
    expect(screen.getByText(en['saved.empty.body'])).toBeTruthy();
    // The old wording named a place the app no longer has.
    expect(screen.queryByText(/Community/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Browse posts' }));
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Home' });
  });
});
