// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { FriendRequestTicket } from './FriendTicket';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a friend request', () => {
  it('names the person as they call themselves, and accepts and declines on a tap', () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    renderWithProviders(
      <FriendRequestTicket
        person={{ userId: 'u-roj', username: 'roj', displayName: 'Roj Demir' }}
        answer={null}
        onOpen={vi.fn()}
        onAccept={onAccept}
        onDecline={onDecline}
        acceptLabel="Accept roj"
        declineLabel="Decline roj"
      />,
    );
    expect(screen.getByText('Roj Demir')).toBeTruthy();
    expect(screen.queryByText('roj')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Accept roj' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decline roj' }));
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onDecline).toHaveBeenCalledTimes(1);
  });
});
