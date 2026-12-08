/** Saving what a guest learned (/try/save): the sign-up form claims the guest’s own account and hands its session over. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { MOVES_ON, jsonResponse, renderApp } from '../test/utils';
import { en } from '../i18n/en';
import { TrySave } from './TrySave';

interface Call {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
}

let calls: Call[] = [];

const GUEST = { id: 'g1', username: 'heval1234567', displayName: null, emailVerified: true, guest: true, locale: 'en' };
const TOKENS = { accessToken: 'guest-access', refreshToken: 'guest-refresh' };

function serve(routes: Record<string, unknown>): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
      calls.push({ method, path, body });
      const reply = routes[`${method} ${path}`];
      if (reply instanceof Response) return reply;
      return jsonResponse(200, reply ?? {});
    }),
  );
}

function Where(): React.JSX.Element {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

function open(): void {
  renderApp(
    <>
      <Routes>
        <Route path="/try/save" element={<TrySave />} />
        <Route path="*" element={null} />
      </Routes>
      <Where />
    </>,
    ['/try/save'],
  );
}

async function fill(year: number): Promise<void> {
  await userEvent.type(await screen.findByLabelText('Email'), 'rojda@example.org');
  await userEvent.type(screen.getByLabelText('Username'), 'rojda');
  await userEvent.type(screen.getByLabelText('Password'), 'a-strong-password1');
  await userEvent.selectOptions(screen.getByLabelText(en['age.month']), '6');
  await userEvent.selectOptions(screen.getByLabelText(en['age.year']), String(year));
}

afterEach(() => {
  calls = [];
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('saving a guest’s progress', () => {
  it('claims the guest’s own account and hands its session to the browser', async () => {
    localStorage.setItem('hevalo_guest', JSON.stringify(TOKENS));
    serve({
      'GET /me': { user: GUEST },
      'POST /auth/claim': { user: { ...GUEST, guest: false, username: 'rojda', email: 'rojda@example.org', emailVerified: false } },
    });
    open();
    expect(await screen.findByRole('heading', { name: en['try.save.title'] })).toBeInTheDocument();
    expect(screen.getByText(en['try.save.body'])).toBeInTheDocument();
    await fill(1990);
    await userEvent.click(screen.getByRole('button', { name: en['try.offer.save'] }));

    await waitFor(() => expect(screen.getByTestId('where')).not.toHaveTextContent('/try/save'), MOVES_ON);
    const claim = calls.find((c) => c.path === '/auth/claim')!;
    expect(claim.body).toMatchObject({ email: 'rojda@example.org', username: 'rojda', password: 'a-strong-password1', birthYear: 1990, birthMonth: 6, acceptTerms: true });
    // Made as the guest, never as a second account.
    expect(calls.some((c) => c.path === '/auth/register')).toBe(false);
    // The same session, now the browser's own.
    expect(JSON.parse(localStorage.getItem('hevalo_tokens')!)).toEqual(TOKENS);
    expect(localStorage.getItem('hevalo_guest')).toBeNull();
  });

  it('ends the guest under 13 and keeps the explanation in place of the form', async () => {
    localStorage.setItem('hevalo_guest', JSON.stringify(TOKENS));
    serve({
      'GET /me': { user: GUEST },
      'POST /auth/claim': jsonResponse(403, { code: 'UNDER_MINIMUM_AGE', message: 'accounts are for people aged 13 and over' }),
    });
    open();
    await fill(new Date().getUTCFullYear() - 10);
    await userEvent.click(screen.getByRole('button', { name: en['try.offer.save'] }));

    expect(await screen.findByRole('heading', { name: en['age.parent.title'] })).toBeInTheDocument();
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument();
    expect(localStorage.getItem('hevalo_guest')).toBeNull();
    expect(localStorage.getItem('hevalo_tokens')).toBeNull();
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/auth/logout')).toBe(true));
  });

  it('is plain sign-up when there is no guest here to save', async () => {
    serve({});
    open();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/register'));
    expect(calls.some((c) => c.path === '/auth/guest')).toBe(false);
  });
});
