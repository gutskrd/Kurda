import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, screen } from '@testing-library/react';
import { PROVIDER } from '@kurda/shared';
import { renderApp, jsonResponse } from '../test/utils';
import { publicClient } from '../lib/api';
import { en } from '../i18n/en';
import { RegionGate } from './RegionGate';
import { isRegionClosed, resetRegionForTests } from './closed';

afterEach(() => {
  document.head.querySelector('meta[name="hevalo-region"]')?.remove();
  resetRegionForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The mark the website’s edge puts in the page for a visit from a closed country (worker.ts). */
function markedByEdge(): void {
  const meta = document.createElement('meta');
  meta.name = 'hevalo-region';
  meta.content = 'closed';
  document.head.append(meta);
}

function page(path: string): void {
  renderApp(
    <RegionGate>
      <p>the page</p>
    </RegionGate>,
    [path],
  );
}

describe('a visit from a country Hevalo is not offered in', () => {
  it('sees the notice in place of the app, with the legal pages and where to write', () => {
    markedByEdge();
    page('/signup');
    expect(screen.getByRole('heading', { name: en['region.title'] })).toHaveFocus();
    expect(screen.getByText(en['region.message'])).toBeInTheDocument();
    expect(screen.queryByText('the page')).not.toBeInTheDocument();
    const legal = screen.getByRole('navigation', { name: en['region.legal'] });
    expect(legal.querySelector('a[href="/privacy"]')).toHaveTextContent(en['footer.privacy']);
    expect(legal.querySelector('a[href="/terms"]')).toHaveTextContent(en['footer.terms']);
    expect(screen.getByRole('link', { name: PROVIDER.userContact.email })).toHaveAttribute('href', `mailto:${PROVIDER.userContact.email}`);
  });

  it('can still read the privacy policy, the terms and the copyright form', () => {
    markedByEdge();
    for (const path of ['/privacy', '/terms/', '/copyright']) {
      const { unmount } = renderApp(
        <RegionGate>
          <p>the page</p>
        </RegionGate>,
        [path],
      );
      expect(screen.getByText('the page')).toBeInTheDocument();
      unmount();
    }
  });

  it('meets the notice when the server refuses a sign-up for where it comes from', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(451, { code: 'REGION_UNAVAILABLE', message: 'Hevalo is not offered in this country', requestId: 'r1' })),
    );
    page('/signup');
    expect(screen.getByText('the page')).toBeInTheDocument();
    await act(async () => {
      const result = await publicClient().post('/auth/guest', {});
      expect(result.ok).toBe(false);
    });
    expect(isRegionClosed()).toBe(true);
    expect(screen.getByRole('heading', { name: en['region.title'] })).toBeInTheDocument();
    expect(screen.queryByText('the page')).not.toBeInTheDocument();
  });
});

describe('a visit from anywhere else', () => {
  it('sees the app, and another refusal does not close it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(451, { code: 'SOMETHING_ELSE', message: 'no', requestId: 'r1' })));
    page('/signup');
    await act(async () => {
      await publicClient().post('/auth/guest', {});
    });
    expect(isRegionClosed()).toBe(false);
    expect(screen.getByText('the page')).toBeInTheDocument();
  });
});
