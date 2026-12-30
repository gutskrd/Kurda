import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { InvitePage } from './InvitePage';
import { jsonResponse, renderSite } from '../test/utils';

const HOST = '0b1e2d3c-4a5f-4c6d-8e7f-9a0b1c2d3e4f';

beforeEach(() => {
  // The emblem is one still picture under reduced motion, which is all a test needs of it.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function page(path: string): void {
  renderSite(
    <Routes>
      <Route path="/join/:game/:code" element={<InvitePage />} />
    </Routes>,
    [path],
  );
}

/** A server that knows the host by name, as anyone may read it, and nothing else. */
function server(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    String(input).endsWith(`/users/${HOST}`) ? jsonResponse(200, { userId: HOST, username: 'hamo', displayName: 'Hamo' }) : jsonResponse(404, { code: 'NOT_FOUND', message: 'no' }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('a game’s invite link', () => {
  it('says which game it is, who is waiting and the code, and opens the same invitation in the app', async () => {
    server();
    page(`/join/impostor/KVXV5E?from=${HOST}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Xapînok' })).toBeInTheDocument();
    expect(screen.getByText('You’re invited to play')).toBeInTheDocument();
    expect(await screen.findByText('Hamo is waiting for you at the table.')).toBeInTheDocument();
    expect(screen.getByLabelText('The code: K V X V 5 E')).toBeInTheDocument();
    expect(screen.getByText(/Games › Join with a code.*KVX V5E/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Hevalo' })).toHaveAttribute('href', `hevalo://join/impostor/KVXV5E?from=${HOST}`);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Download for iOS', 'Download for Android']);
  });

  it('names nobody the link does not name, and nothing the address made up', async () => {
    server();
    page('/join/who-am-i/ABC234?from=%3Cscript%3E');
    expect(await screen.findByRole('heading', { level: 1, name: 'Ez kî me?' })).toBeInTheDocument();
    expect(screen.getByText('A friend is waiting for you at the table.')).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain('script>');
  });

  it('says so when the link is not whole, with the way to the app and nothing to open', async () => {
    server();
    page('/join/impostor/KVX');
    expect(await screen.findByRole('heading', { level: 1, name: 'This invitation is not complete' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open Hevalo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Download for iOS' })).toBeInTheDocument();
  });
});
