// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert, Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeClient, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { clipboardStub } from '../reports/testing/stubs';
import * as Clipboard from 'expo-clipboard';
import type { InAppBrowser } from '../legal/inAppBrowser';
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

/** The phone's in-app browser as a test sets it: a fake, or none (a build from before it). */
const phone: { browser: InAppBrowser | null } = { browser: null };
vi.mock('../legal/inAppBrowser', () => ({ inAppBrowser: () => phone.browser }));

describe('Settings → help and support', () => {
  beforeEach(() => {
    testAuth.client = fakeClient();
    clipboardStub.text = null;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    phone.browser = null;
  });

  it('opens the website’s questions and answers, and its page about Hevalo, over the app', async () => {
    const openBrowserAsync = vi.fn(async () => ({ type: 'cancel' as const }));
    phone.browser = { openBrowserAsync, WebBrowserPresentationStyle: { PAGE_SHEET: 'pageSheet' } } as unknown as InAppBrowser;
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<SettingsPageScreen page="help" onExit={() => undefined} />);
    fireEvent.click(screen.getByText('Common questions'));
    await waitFor(() => expect(openBrowserAsync).toHaveBeenCalledTimes(1));
    cleanup();
    renderWithProviders(<SettingsPageScreen page="about" onExit={() => undefined} />);
    fireEvent.click(screen.getByText('About us'));
    await waitFor(() => expect(openBrowserAsync).toHaveBeenCalledTimes(2));
    expect(openBrowserAsync.mock.calls.map((c: unknown[]) => c[0])).toEqual(['https://hevalo.app/faq?in=app&l=en', 'https://hevalo.app/about?in=app&l=en']);
    expect(open).not.toHaveBeenCalled();
  });

  it('finds the help rows by their names from the home’s search, each naming its page', async () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<SettingsScreen onExit={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search settings' }));
    fireEvent.change(screen.getByLabelText('Search settings'), { target: { value: 'faq' } });
    const found = screen.getByTestId('found-faq');
    expect(found.getAttribute('aria-label')).toBe('Common questions');
    expect(found.textContent).toContain('Help and feedback');
    expect(screen.queryByText('About us')).toBeNull();
    fireEvent.click(found);
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://hevalo.app/faq?in=app&l=en'));
  });

  it('copies the support address and says so when there is no mail app to open', async () => {
    vi.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No Activity found to handle Intent'));
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderWithProviders(<SettingsPageScreen page="help" onExit={() => undefined} />);
    fireEvent.click(screen.getByText('Contact support'));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(clipboardStub.text).toBe('support@hevalo.app');
    expect(alert).toHaveBeenCalledWith('No email app opened', 'We copied support@hevalo.app for you. Paste it into the app you use for email.');
  });

  it('still gives the address when even copying it fails', async () => {
    vi.spyOn(Linking, 'openURL').mockRejectedValue(new Error('Unable to open URL'));
    vi.spyOn(Clipboard, 'setStringAsync').mockRejectedValue(new Error('no clipboard'));
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderWithProviders(<SettingsPageScreen page="help" onExit={() => undefined} />);
    fireEvent.click(screen.getByText('Contact support'));
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert).toHaveBeenCalledWith('No email app opened', 'Write to us at support@hevalo.app from the app you use for email.');
  });

  it('says nothing when the mail app opens', async () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderWithProviders(<SettingsPageScreen page="help" onExit={() => undefined} />);
    fireEvent.click(screen.getByText('Contact support'));
    await waitFor(() => expect(open).toHaveBeenCalledWith('mailto:support@hevalo.app'));
    expect(alert).not.toHaveBeenCalled();
    expect(clipboardStub.text).toBeNull();
  });
});
