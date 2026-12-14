/** Someone who asked for Soranî sees why their lessons are Kurmancî, and the Soranî that is ready, until they put it away. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SoraniNote } from './SoraniNote';
import { renderApp, jsonResponse } from '../test/utils';
import { en } from '../i18n/en';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function signedInWith(dialect: string | null): void {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  const road = { name: 'Rojda', title: null, dialect, for: 'self', level: 'new', sealedAt: '2026-12-04T10:00:00Z' };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => (url.endsWith('/me') ? jsonResponse(200, { user: { id: 'u1', username: 'rojda', displayName: null, emailVerified: true, road } }) : jsonResponse(200, {}))),
  );
}

describe('SoraniNote', () => {
  it('shows the Soranî that is ready, each way in opening in Soranî', async () => {
    signedInWith('ckb');
    renderApp(<SoraniNote />);
    expect(await screen.findByRole('heading', { name: en['learn.sorani.title'] })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en['learn.sorani.letters'] })).toHaveAttribute('href', '/app/alphabet?script=ckb');
    expect(screen.getByRole('link', { name: en['learn.view.stories'] })).toHaveAttribute('href', '/app/learn/stories');
    expect(screen.getByRole('link', { name: en['games.title'] })).toHaveAttribute('href', '/app/games');
  });

  it('stays away once put away', async () => {
    signedInWith('ckb');
    const { unmount } = renderApp(<SoraniNote />);
    await userEvent.click(await screen.findByRole('button', { name: en['common.close'] }));
    expect(screen.queryByRole('heading', { name: en['learn.sorani.title'] })).not.toBeInTheDocument();
    unmount();
    renderApp(<SoraniNote />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('heading', { name: en['learn.sorani.title'] })).not.toBeInTheDocument();
  });

  it('is not there for a Kurmancî learner', async () => {
    signedInWith('kmr');
    renderApp(<SoraniNote />);
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('heading', { name: en['learn.sorani.title'] })).not.toBeInTheDocument();
  });
});
