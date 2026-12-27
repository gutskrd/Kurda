// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { navigation } from '../play/testing/navigation';
import { SettingsPageScreen } from '../settings/SettingsPageScreen';
import { SettingsScreen } from './SettingsScreen';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-image-picker', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

describe('Settings → Security', () => {
  afterEach(() => {
    cleanup();
    navigation.navigate.mockClear();
  });

  it('opens Password and Signed-in devices from Account, and offers Sign out everywhere', () => {
    testAuth.client = fakeClient();
    renderWithProviders(<SettingsScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Account' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('SettingsPage', { page: 'account' });
    cleanup();
    renderWithProviders(<SettingsPageScreen page="account" onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Password' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('ChangePassword');
    fireEvent.click(screen.getByRole('button', { name: 'Signed-in devices' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Devices');
    expect(screen.getByRole('button', { name: 'Sign out everywhere' })).toBeTruthy();
  });
});
