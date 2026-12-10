import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import { renderApp, routedFetch } from '../test/utils';
import { Footer } from '../components/Footer';
import { About } from './About';
import { Faq } from './Faq';
import { HowHevaloTeaches } from './HowHevaloTeaches';

/** Whether the page under test was opened by the phone app (lib/inApp.ts), as each test sets it. */
const visit = { inApp: false };
vi.mock('../lib/inApp', () => ({ openedInApp: () => visit.inApp, appLocale: () => null }));

/** The website's pages as the phone app shows them over itself, against the same pages on the website. */
describe('the website’s pages, opened from the phone app', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    visit.inApp = false;
  });

  it('leave out the apps still to come and the ways to start on the website', () => {
    vi.stubGlobal('fetch', vi.fn(routedFetch({})));
    for (const inApp of [false, true]) {
      visit.inApp = inApp;
      renderApp(
        <>
          <Faq />
          <Footer />
        </>,
        ['/faq'],
      );
      expect(screen.queryByText('Is there an app? Where are the lessons?') !== null).toBe(!inApp);
      expect(screen.queryByText('iOS (coming soon)') !== null).toBe(!inApp);
      expect(screen.queryByText('Explore') !== null).toBe(!inApp);
      expect(screen.queryByRole('link', { name: 'Start learning Kurdish' }) !== null).toBe(!inApp);
      // The name stays at the foot, but leads nowhere the app does not.
      expect(screen.queryByRole('link', { name: 'Hevalo home' }) !== null).toBe(!inApp);
      expect(screen.getAllByRole('link', { name: 'Privacy' }).length).toBeGreaterThan(0);
      cleanup();
    }
  });

  it('say how to reach a person, on the website and in the app', () => {
    vi.stubGlobal('fetch', vi.fn(routedFetch({})));
    for (const inApp of [false, true]) {
      visit.inApp = inApp;
      renderApp(<Faq />, ['/faq']);
      expect(screen.getByText('How can I reach you?')).toBeTruthy();
      expect(screen.getByText(/Email us at support@hevalo\.app\. You can write in any of these languages: English, Nederlands, Kurmancî\./)).toBeTruthy();
      const write = screen.getByRole('link', { name: 'Write an email' });
      expect(write.getAttribute('href')).toBe('mailto:support@hevalo.app');
      // The mail app opens; no empty tab is left behind.
      expect(write.getAttribute('target')).toBeNull();
      cleanup();
    }
  });

  it('keep About’s plans for other varieties, without the apps', () => {
    vi.stubGlobal('fetch', vi.fn(routedFetch({})));
    visit.inApp = true;
    renderApp(<About />, ['/about']);
    expect(screen.queryByText('The Hevalo app for iOS and Android, with short lessons')).toBeNull();
    expect(screen.getByText('Courses in more Kurdish varieties, after Kurmancî')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Start learning Kurdish' })).toBeNull();
    cleanup();
    renderApp(<HowHevaloTeaches />, ['/how-hevalo-teaches']);
    expect(screen.queryByRole('link', { name: 'Start learning Kurdish' })).toBeNull();
    expect(screen.getByRole('link', { name: 'All questions' })).toBeTruthy();
  });
});
