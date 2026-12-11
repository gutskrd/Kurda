// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import type { InAppBrowser } from './inAppBrowser';
import { AgreeLine, fromApp, openLegal, openPage } from './links';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));

/** The phone's in-app browser as a test sets it: a fake, or none (a build from before it, or the web). */
const phone: { browser: InAppBrowser | null } = { browser: null };
vi.mock('./inAppBrowser', () => ({ inAppBrowser: () => phone.browser }));

/** A fake in-app browser whose sheet stays open until the test closes it. */
function fakeBrowser(fails = false) {
  let close: () => void = () => undefined;
  const openBrowserAsync = vi.fn(
    () =>
      new Promise<{ type: 'cancel' }>((resolve, reject) => {
        if (fails) reject(new Error('no browser can show it'));
        else close = () => resolve({ type: 'cancel' });
      }),
  );
  const browser = { openBrowserAsync, WebBrowserPresentationStyle: { PAGE_SHEET: 'pageSheet' } } as unknown as InAppBrowser;
  return { browser, openBrowserAsync, close: () => close() };
}

beforeEach(() => {
  phone.browser = null;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the line under every way of making an account', () => {
  it('reads as one sentence, with the terms and the privacy policy as links to their pages', async () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<AgreeLine />);
    const terms = screen.getByText('Terms of use');
    const privacy = screen.getByText('Privacy policy');
    expect(terms.parentElement?.textContent).toBe('By continuing you agree to Hevalo’s Terms of use and Privacy policy.');
    fireEvent.click(terms);
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    fireEvent.click(privacy);
    await waitFor(() => expect(open).toHaveBeenCalledTimes(2));
    expect(open.mock.calls.map((c) => c[0])).toEqual(['https://hevalo.app/terms?in=app&l=en', 'https://hevalo.app/privacy?in=app&l=en']);
  });

  it('opens a page over the app, in the app’s colours, where the phone has an in-app browser', async () => {
    const fake = fakeBrowser();
    phone.browser = fake.browser;
    const leave = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderWithProviders(<AgreeLine />);
    fireEvent.click(screen.getByText('Privacy policy'));
    await waitFor(() => expect(fake.openBrowserAsync).toHaveBeenCalledTimes(1));
    const [url, options] = fake.openBrowserAsync.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(url).toBe('https://hevalo.app/privacy?in=app&l=en');
    expect(options).toMatchObject({ presentationStyle: 'pageSheet', dismissButtonStyle: 'close', readerMode: false, createTask: false });
    expect(options.controlsColor).toEqual(expect.any(String));
    expect(options.toolbarColor).toEqual(expect.any(String));
    expect(leave).not.toHaveBeenCalled();
    fake.close();
    await waitFor(() => expect(fake.openBrowserAsync.mock.results[0]?.value).resolves.toEqual({ type: 'cancel' }));
  });
});

describe('opening a page', () => {
  it('opens one page at a time, however fast it is tapped', async () => {
    const fake = fakeBrowser();
    phone.browser = fake.browser;
    const first = openPage('https://hevalo.app/terms');
    void openPage('https://hevalo.app/terms');
    openLegal('faq');
    expect(fake.openBrowserAsync).toHaveBeenCalledTimes(1);
    fake.close();
    await first;
    // Once the sheet is closed, the next tap opens again.
    const second = openPage('https://hevalo.app/faq');
    expect(fake.openBrowserAsync).toHaveBeenCalledTimes(2);
    fake.close();
    await second;
  });

  it('falls back to the phone’s browser on a build without the in-app one', async () => {
    const leave = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await openPage('https://hevalo.app/about');
    expect(leave).toHaveBeenCalledWith('https://hevalo.app/about');
  });

  it('falls back to the phone’s browser when no in-app browser can show the page', async () => {
    const fake = fakeBrowser(true);
    phone.browser = fake.browser;
    const leave = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    await openPage('https://hevalo.app/copyright');
    expect(fake.openBrowserAsync).toHaveBeenCalledTimes(1);
    expect(leave).toHaveBeenCalledWith('https://hevalo.app/copyright');
  });

  it('marks the site’s pages as opened from the app, in the app’s language, before any part of the page', async () => {
    expect(fromApp('https://hevalo.app/faq')).toBe('https://hevalo.app/faq?in=app');
    expect(fromApp('https://hevalo.app/faq', 'ckb')).toBe('https://hevalo.app/faq?in=app&l=ckb');
    expect(fromApp('https://hevalo.app/privacy#children')).toBe('https://hevalo.app/privacy?in=app#children');
    expect(fromApp('https://hevalo.app/faq?x=1')).toBe('https://hevalo.app/faq?x=1&in=app');
    const fake = fakeBrowser();
    phone.browser = fake.browser;
    openLegal('about');
    await waitFor(() => expect(fake.openBrowserAsync).toHaveBeenCalledWith('https://hevalo.app/about?in=app&l=en', expect.anything()));
    fake.close();
    await waitFor(() => expect(fake.openBrowserAsync.mock.results[0]?.value).resolves.toEqual({ type: 'cancel' }));
  });

  it('writes to support in the mail app, never in a browser', () => {
    const fake = fakeBrowser();
    phone.browser = fake.browser;
    const leave = vi.spyOn(Linking, 'openURL').mockResolvedValue(true);
    openLegal('support');
    expect(leave).toHaveBeenCalledWith('mailto:support@hevalo.app');
    expect(fake.openBrowserAsync).not.toHaveBeenCalled();
  });
});
