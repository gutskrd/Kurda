// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROVIDER } from '@kurda/shared';
import type { InAppBrowser } from '../legal/inAppBrowser';
import { fakeClient, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { SettingsPageScreen } from '../settings/SettingsPageScreen';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-image-picker', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

/** The phone's in-app browser as a test sets it: a fake, or none (a build from before it). */
const phone: { browser: InAppBrowser | null } = { browser: null };
vi.mock('../legal/inAppBrowser', () => ({ inAppBrowser: () => phone.browser }));

describe('Settings → About', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    phone.browser = null;
  });

  it('opens the website’s copyright page, in the app’s words', async () => {
    testAuth.client = fakeClient();
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<SettingsPageScreen page="about" onExit={() => undefined} />);
    expect(screen.getByText('Something here copies your work?')).toBeTruthy();
    fireEvent.click(screen.getByText('Copyright'));
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://hevalo.app/copyright?in=app&l=en'));
  });

  // App Review looks for the privacy policy and a way to reach a person from inside the app.
  it('opens the terms, the privacy policy and how Hevalo teaches over the app, and writes to support', async () => {
    testAuth.client = fakeClient();
    const openBrowserAsync = vi.fn(async () => ({ type: 'cancel' as const }));
    phone.browser = { openBrowserAsync, WebBrowserPresentationStyle: { PAGE_SHEET: 'pageSheet' } } as unknown as InAppBrowser;
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<SettingsPageScreen page="about" onExit={() => undefined} />);
    // One page at a time, so each opens once the one before it has closed.
    fireEvent.click(screen.getByText('Terms of use'));
    await waitFor(() => expect(openBrowserAsync).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('Privacy policy'));
    await waitFor(() => expect(openBrowserAsync).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByText('How Hevalo teaches'));
    await waitFor(() => expect(openBrowserAsync).toHaveBeenCalledTimes(3));
    cleanup();
    renderWithProviders(<SettingsPageScreen page="help" onExit={() => undefined} />);
    fireEvent.click(screen.getByText('Contact support'));
    expect(openBrowserAsync.mock.calls.map((c: unknown[]) => c[0])).toEqual([
      'https://hevalo.app/terms?in=app&l=en',
      'https://hevalo.app/privacy?in=app&l=en',
      'https://hevalo.app/how-hevalo-teaches?in=app&l=en',
    ]);
    expect(open.mock.calls.map((c) => c[0])).toEqual(['mailto:support@hevalo.app']);
  });

  // The business registration Dutch law requires, shown as text since there is nothing to open.
  it('shows the KvK number at the foot of the legal rows', () => {
    testAuth.client = fakeClient();
    renderWithProviders(<SettingsPageScreen page="about" onExit={() => undefined} />);
    expect(screen.getByText('KvK number')).toBeTruthy();
    expect(screen.getByText(PROVIDER.kvk)).toBeTruthy();
    expect(PROVIDER.kvk).toBe('42217689');
  });
});
