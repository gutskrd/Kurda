// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import type { PostQuoteView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { navigation } from '../play/testing/navigation';
import { QuoteCard } from './QuoteCard';

patchReactNativeWeb({ reduceMotion: true });

beforeEach(() => navigation.navigate.mockReset());
afterEach(() => cleanup());

const QUOTED: PostQuoteView = {
  gone: false,
  id: 'q1',
  author: { id: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null },
  kind: 'story',
  title: 'Rovî û Gur',
  excerpt: 'Carekê hebû, carekê tune bû…',
  image: { url: 'https://media.test/q1.webp', alt: null, width: 800, height: 600 },
  pictures: 3,
  poll: true,
  at: new Date(Date.now() - 2 * 60 * 60_000).toISOString(),
};

describe('a quoted post', () => {
  it('shows who wrote it and when, its title and start, a thumbnail counting the rest, and that it asks a poll', () => {
    renderWithProviders(<QuoteCard quoted={QUOTED} />);
    expect(screen.getByText('Azad')).toBeTruthy();
    expect(screen.getByText(/^@azad · /)).toBeTruthy();
    expect(screen.getByText('Rovî û Gur')).toBeTruthy();
    expect(screen.getByText('Carekê hebû, carekê tune bû…')).toBeTruthy();
    expect(screen.getByText('+2')).toBeTruthy();
    expect(screen.getByText('Poll')).toBeTruthy();
  });

  it('opens the quoted post when tapped, named for a screen reader', () => {
    renderWithProviders(<QuoteCard quoted={QUOTED} />);
    fireEvent.click(screen.getByRole('link', { name: 'Quoted post by Azad: Rovî û Gur' }));
    expect(navigation.navigate).toHaveBeenCalledWith('LibraryPost', { postId: 'q1' });
  });

  it('counts no more pictures when there is one, and shows no poll when there is none', () => {
    renderWithProviders(<QuoteCard quoted={{ ...QUOTED, pictures: 1, poll: false, title: null }} />);
    expect(screen.queryByText(/^\+/)).toBeNull();
    expect(screen.queryByText('Poll')).toBeNull();
    expect(screen.getByRole('link', { name: 'Quoted post by Azad: Carekê hebû, carekê tune bû…' })).toBeTruthy();
  });

  it('keeps its frame and says so when the quoted post is gone', () => {
    renderWithProviders(<QuoteCard quoted={{ gone: true, id: 'q1' }} />);
    expect(screen.getByTestId('quote-card').textContent).toBe('This post is unavailable.');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('can be taken off a post being written, present or gone, and is not opened from there', () => {
    const onRemove = vi.fn();
    renderWithProviders(<QuoteCard quoted={QUOTED} openable={false} onRemove={onRemove} />);
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove quote' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    cleanup();
    renderWithProviders(<QuoteCard quoted={{ gone: true, id: 'q1' }} openable={false} onRemove={onRemove} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove quote' }));
    expect(onRemove).toHaveBeenCalledTimes(2);
  });
});
