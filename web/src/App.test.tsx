import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { APP_PATHS, SiteRoutes } from './App';
import { renderSite } from './test/utils';

/* What each address of the site draws. */

const heading = (): Promise<HTMLElement> => screen.findByRole('heading', { level: 1 });

describe('the site’s addresses', () => {
  it.each([
    ['/', 'Learn Kurdish with a friend.'],
    ['/about', 'Learning Kurdish, together.'],
    ['/faq', 'Before you start'],
    ['/privacy', 'Your data, in plain words.'],
    ['/terms', 'The rules, in plain words.'],
    ['/copyright', 'Your work, respected.'],
    ['/forgot-password', 'Reset password'],
    ['/reset-password?token=t', 'Choose a new password'],
  ])('%s is a page of its own', async (path, title) => {
    renderSite(<SiteRoutes />, [path]);
    expect(await heading()).toHaveTextContent(title);
  });

  it('opens a place inside Hevalo in the app, the same place, with the ways to get it', async () => {
    for (const path of ['/app/library/7f6f0b0a-3d2b-4c61-9d57-2f3c4a5b6c7d', '/app/users/u1?tab=posts', '/add/abc', '/lesson/l1', '/register', '/try/lesson/2']) {
      const { unmount } = renderSite(<SiteRoutes />, [path]);
      expect(await heading(), path).toHaveTextContent('This opens in the Hevalo app');
      expect(screen.getByRole('link', { name: 'Open Hevalo' }), path).toHaveAttribute('href', `hevalo://${path.slice(1)}`);
      expect(screen.getByRole('button', { name: 'Download for Android' }), path).toBeInTheDocument();
      unmount();
    }
  });

  it('asks nobody to sign in: no page has a way to log in or make an account', async () => {
    for (const path of ['/', '/about', '/faq', ...APP_PATHS.map((p) => p.replace(/\*|:\w+/, 'x'))]) {
      const { container, unmount } = renderSite(<SiteRoutes />, [path]);
      await heading();
      const ways = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');
      expect(ways.filter((href) => /^\/(app|login|register|start|try|add|lesson)\b/.test(href)), path).toEqual([]);
      unmount();
    }
  });
});
