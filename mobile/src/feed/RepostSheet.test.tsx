// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { AccountGateProvider } from '../auth/AccountGate';
import { FeedCard } from './FeedCard';
import { forgetPostAnswers } from './postAnswers';
import type { FeedItem } from './types';

patchReactNativeWeb({ reduceMotion: true });

const FULL = { ...testAuth.user, id: 'me' };
beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = FULL;
});
afterEach(() => {
  cleanup();
  forgetPostAnswers();
  testAuth.user = FULL;
});

const item = (over: Partial<FeedItem> = {}): FeedItem => ({
  key: 'library:p1',
  id: 'p1',
  targetType: 'library',
  kind: 'gotin',
  title: null,
  excerpt: 'Kîjan çêtir e?',
  imageUrl: null,
  href: '/library/p1',
  viewCount: 0,
  at: '2026-10-19T10:00:00Z',
  author: { id: 'u-azad', username: 'azad', displayName: null, avatarUrl: null },
  commentCount: 0,
  engagement: { liked: false, likes: 0, reposted: false, reposts: 0, bookmarked: false, bookmarks: 0 },
  ...over,
});

const ENGAGED = { liked: false, likes: 0, reposted: true, reposts: 1, bookmarked: false, bookmarks: 0 };
const sheet = () => within(screen.getByTestId('repost-sheet'));

describe('the repost button on a written post', () => {
  it('offers Repost and Quote, reposting as before or opening the composer with the post to quote', async () => {
    const client = fakeClient({ 'POST /posts/library/p1/repost': ok({ on: true, engagement: ENGAGED }) });
    testAuth.client = client;
    renderWithProviders(<FeedCard item={item()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Repost' }));
    expect(sheet().getByRole('button', { name: 'Repost' })).toBeTruthy();
    expect(sheet().getByRole('button', { name: 'Quote' }).getAttribute('aria-disabled')).not.toBe('true');
    expect(screen.queryByTestId('repost-sheet-note')).toBeNull();

    fireEvent.click(sheet().getByRole('button', { name: 'Quote' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Compose', { quoteOf: 'p1' });
    expect(screen.queryByTestId('repost-sheet')).toBeNull();
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Repost' }));
    fireEvent.click(sheet().getByRole('button', { name: 'Repost' }));
    expect(await screen.findByRole('button', { name: 'Undo repost (1)' })).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')?.path).toBe('/posts/library/p1/repost');
  });

  it('offers to undo a repost already made', () => {
    testAuth.client = fakeClient({});
    renderWithProviders(<FeedCard item={item({ engagement: ENGAGED })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Undo repost (1)' }));
    expect(sheet().getByRole('button', { name: 'Undo repost' })).toBeTruthy();
  });

  it.each([
    ['friends', 'Only the author’s friends can quote this'],
    ['author', 'Only the author can quote this'],
  ] as const)('keeps Quote off with the reason when the post’s rule is %s', (rule, reason) => {
    testAuth.client = fakeClient({});
    renderWithProviders(<FeedCard item={item({ replyRule: rule, canReply: false })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Repost' }));
    const quote = sheet().getByRole('button', { name: 'Quote' });
    expect(quote.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByTestId('repost-sheet-note').textContent).toBe(reason);
    fireEvent.click(quote);
    expect(navigation.navigate).not.toHaveBeenCalled();
    // Reposting is still the reader’s to do.
    expect(sheet().getByRole('button', { name: 'Repost' }).getAttribute('aria-disabled')).not.toBe('true');
  });

  it('reposts an older picture post at once, with no sheet', async () => {
    const client = fakeClient({ 'POST /posts/image/m1/repost': ok({ on: true, engagement: ENGAGED }) });
    testAuth.client = client;
    renderWithProviders(<FeedCard item={item({ key: 'image:m1', id: 'm1', targetType: 'image', kind: 'meme', imageUrl: 'https://media.test/m1.webp' })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Repost' }));
    expect(screen.queryByTestId('repost-sheet')).toBeNull();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST')).toBe(true));
  });

  it('asks a signed-out reader to make an account, as it always did, and opens no sheet', () => {
    testAuth.user = { ...FULL, guest: true };
    testAuth.client = fakeClient({});
    renderWithProviders(
      <AccountGateProvider>
        <FeedCard item={item()} />
      </AccountGateProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Repost' }));
    expect(screen.getByRole('heading', { name: 'Create an account to like posts' })).toBeTruthy();
    expect(screen.queryByTestId('repost-sheet')).toBeNull();
  });
});

describe('a card’s poll and quote', () => {
  it('shows the poll and the quoted post under the words', () => {
    testAuth.client = fakeClient({});
    renderWithProviders(
      <FeedCard
        item={item({
          poll: { choices: [{ text: 'Çay', votes: null }, { text: 'Qehwe', votes: null }], voters: 0, endsAt: '2099-01-01T00:00:00Z', ended: false, mine: null, canVote: true },
          quoted: { gone: true, id: 'q1' },
        })}
      />,
    );
    expect(screen.getByRole('button', { name: 'Vote for Çay' })).toBeTruthy();
    expect(screen.getByTestId('quote-card').textContent).toBe('This post is unavailable.');
  });
});
