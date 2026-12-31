import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp, jsonResponse } from '../test/utils';
import { en } from '../i18n/en';
import { ReconsentPrompt } from './ReconsentPrompt';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const account = (over: Record<string, unknown> = {}) => ({ id: 'me', email: 'a@b.com', username: 'ada', displayName: null, emailVerified: true, ...over });

/** A signed-in account whose /me says `needsReconsent`, and the answers to agreeing. */
function signedIn(needsReconsent: boolean | undefined, agree: () => Response = () => jsonResponse(200, {})): ReturnType<typeof vi.fn> {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  let agreed = false;
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/me/consent') && init?.method === 'POST') {
      const res = agree();
      if (res.ok) agreed = true;
      return res;
    }
    if (url.endsWith('/me')) return jsonResponse(200, { user: account({ needsReconsent: agreed ? false : needsReconsent }) });
    return jsonResponse(200, {});
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('asking to agree again after the Terms or Privacy Policy changed', () => {
  it('asks, links both pages, and records the answer once agreed', async () => {
    const fetchMock = signedIn(true);
    renderApp(<ReconsentPrompt />, ['/app']);
    const dialog = await screen.findByRole('dialog', { name: en['reconsent.title'] });
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: en['reconsent.leave'] })).toHaveAttribute('href', '/app/settings/delete');
    await userEvent.click(screen.getByRole('button', { name: en['reconsent.agree'] }));
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    const posted = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith('/me/consent') && init?.method === 'POST');
    expect(JSON.parse(String(posted![1]!.body))).toEqual({ acceptPolicy: true });
  });

  it('stays open and says so when agreeing did not go through', async () => {
    signedIn(true, () => jsonResponse(500, {}));
    renderApp(<ReconsentPrompt />, ['/app']);
    await userEvent.click(await screen.findByRole('button', { name: en['reconsent.agree'] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['reconsent.failed']);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('asks nothing of an account that already agreed', async () => {
    const fetchMock = signedIn(false);
    renderApp(<ReconsentPrompt />, ['/app']);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps out of the way on the pages it points to, and in Settings', async () => {
    for (const path of ['/terms', '/privacy', '/app/settings/delete']) {
      const fetchMock = signedIn(true);
      const { unmount } = renderApp(<ReconsentPrompt />, [path]);
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(screen.queryByRole('dialog'), path).toBeNull();
      unmount();
    }
  });

  it('can be put off until the next visit', async () => {
    signedIn(true);
    renderApp(<ReconsentPrompt />, ['/app']);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
