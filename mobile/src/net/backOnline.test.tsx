// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import type { ApiError } from '../api/types';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { renderWithProviders } from '../reports/testing/harness';
import { Text } from '../theme/Text';
import { ErrorRetry } from '../theme/glass';
import { AsyncBoundary } from './AsyncBoundary';
import { noteReach, REACHED_GAP_MS, reachedAgain, SETTLE_MS } from './backOnline';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  goOnline();
  vi.useRealTimers();
});
const settle = () => act(() => vi.advanceTimersByTime(SETTLE_MS + 10));

describe('a page that could not load', () => {
  it('says the phone is offline, and asks again by itself once it is not', () => {
    const retry = vi.fn();
    goOffline();
    renderWithProviders(<ErrorRetry message="Something went wrong." onRetry={retry} />);
    expect(screen.getByText('You’re offline')).toBeTruthy();
    expect(screen.queryByText('Couldn’t load this')).toBeNull();
    settle();
    expect(retry).not.toHaveBeenCalled();
    act(() => goOnline());
    // Hevalo can say so as well: one reason to ask, not two.
    act(() => reachedAgain());
    settle();
    expect(retry).toHaveBeenCalledTimes(1);
    settle();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('asks again when Hevalo answers after a time it could not be reached, and at a tap', () => {
    const retry = vi.fn();
    renderWithProviders(<ErrorRetry onRetry={retry} />);
    expect(screen.getByText('Couldn’t load this')).toBeTruthy();
    act(() => reachedAgain());
    settle();
    expect(retry).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(2);
  });

  it('asks again once a request gets through on a weak connection, and not for ever where one never does', () => {
    const retry = vi.fn();
    renderWithProviders(<ErrorRetry onRetry={retry} />);
    act(() => noteReach(true));
    settle();
    expect(retry).not.toHaveBeenCalled();
    act(() => noteReach(false));
    act(() => noteReach(true));
    settle();
    expect(retry).toHaveBeenCalledTimes(1);
    act(() => noteReach(false));
    act(() => noteReach(true));
    settle();
    expect(retry).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(REACHED_GAP_MS));
    act(() => noteReach(true));
    settle();
    expect(retry).toHaveBeenCalledTimes(2);
  });

  it('is the same for a whole page, and asks nothing where all is well', () => {
    const retry = vi.fn();
    const page = (error: ApiError | null) => (
      <AsyncBoundary loading={false} error={error} onRetry={retry}>
        <Text style={{ color: '#000' }}>Here</Text>
      </AsyncBoundary>
    );
    goOffline();
    const { unmount } = renderWithProviders(page({ kind: 'network', message: 'offline' } as ApiError));
    act(() => goOnline());
    settle();
    expect(retry).toHaveBeenCalledTimes(1);
    unmount();
    renderWithProviders(page(null));
    act(() => reachedAgain());
    settle();
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
