// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { Share } from 'react-native';
import { friendCodeUserId } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { atHandle } from '../profile/handle';
import { SITE_ORIGIN } from '../feed/api';
import { FriendCodeScreen } from './FriendCodeScreen';

patchReactNativeWeb({ reduceMotion: true });

const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const signedIn = testAuth.user;

beforeEach(() => {
  navigation.navigate.mockReset();
  testAuth.user = { ...signedIn, id: ID, username: 'rojda', displayName: 'Rojda', knownAdult: true };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  testAuth.user = signedIn;
});

describe('your friend code, full screen', () => {
  it('shows your face, name and handle over the code with the logo in its middle, and what it is for', () => {
    renderWithProviders(<FriendCodeScreen onExit={() => undefined} />);
    expect(screen.getByText('Rojda')).toBeTruthy();
    expect(screen.getByText(atHandle('rojda'))).toBeTruthy();
    expect(screen.getByText('Scan to follow me on Hevalo')).toBeTruthy();
    const code = screen.getByRole('img', { name: 'Rojda’s friend code' });
    // The code and its eyes in one path, and the app's own logo over it.
    expect(code.querySelectorAll('path')).toHaveLength(1);
    expect(within(code).getByTestId('friend-code-logo')).toBeTruthy();
  });

  it('shares its own short address, the one the scanner reads back', () => {
    const share = vi.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    renderWithProviders(<FriendCodeScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Share link' }));
    const url = `${SITE_ORIGIN}/add/${ID}`;
    expect(share).toHaveBeenCalledWith({ message: `Follow me on Hevalo: ${url}` });
    expect(friendCodeUserId(url.toUpperCase(), [SITE_ORIGIN])).toBe(ID);
  });

  it('opens the scanner, and closes with its ✕', () => {
    const onExit = vi.fn();
    renderWithProviders(<FriendCodeScreen onExit={onExit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Scan a code' }));
    expect(navigation.navigate).toHaveBeenCalledWith('ScanCode');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('falls back to the username where there is no display name', () => {
    testAuth.user = { ...testAuth.user, displayName: null };
    renderWithProviders(<FriendCodeScreen onExit={() => undefined} />);
    expect(screen.getByRole('img', { name: 'rojda’s friend code' })).toBeTruthy();
  });
});
