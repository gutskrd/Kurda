import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ResetPassword } from './ResetPassword';
import { renderSite, jsonResponse } from '../test/utils';
import { en } from '../i18n/en';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('ResetPassword', () => {
  it('sets a new password using the token from the link', async () => {
    const calls: Array<{ body: unknown }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/auth/reset-password')) {
          calls.push({ body: init?.body ? JSON.parse(init.body as string) : null });
          return jsonResponse(200, { reset: true });
        }
        return jsonResponse(200, {});
      }),
    );

    renderSite(<ResetPassword />, ['/reset-password?token=tok-123']);

    await userEvent.type(await screen.findByLabelText('New password'), 'a-strong-password1');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'a-strong-password1');
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]?.body).toMatchObject({ token: 'tok-123', password: 'a-strong-password1' });
    expect(await screen.findByText(/password updated/i)).toBeInTheDocument();
  });

  it('refuses to submit mismatched passwords', async () => {
    const fetchMock = vi.fn(async (_url: string) => jsonResponse(200, {}));
    vi.stubGlobal('fetch', fetchMock);

    renderSite(<ResetPassword />, ['/reset-password?token=tok-123']);
    await userEvent.type(await screen.findByLabelText('New password'), 'a-strong-password1');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'something-else2');
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByText(/don’t match/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/auth/reset-password'))).toBe(false);
  });

  it('explains an expired link instead of failing silently', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/auth/reset-password')
          ? jsonResponse(400, { code: 'INVALID_TOKEN', message: 'reset link is invalid or expired' })
          : jsonResponse(200, {}),
      ),
    );

    renderSite(<ResetPassword />, ['/reset-password?token=stale']);
    await userEvent.type(await screen.findByLabelText('New password'), 'a-strong-password1');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'a-strong-password1');
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(await screen.findByText(/reset link doesn’t work any more/i)).toBeInTheDocument();
  });

  it('says a password found in a data leak is not safe, and keeps the link usable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('/auth/reset-password')
          ? jsonResponse(400, { code: 'PASSWORD_BREACHED', message: 'x', details: { reason: 'breached' } })
          : jsonResponse(200, {}),
      ),
    );
    renderSite(<ResetPassword />, ['/reset-password?token=tok-123']);
    await userEvent.type(await screen.findByLabelText('New password'), 'password123');
    await userEvent.type(screen.getByLabelText('Confirm new password'), 'password123');
    await userEvent.click(screen.getByRole('button', { name: /update password/i }));
    expect(await screen.findByText(en['error.code.passwordBreached'])).toBeInTheDocument();
    // The form stays, so a different password can be tried with the same link.
    expect(screen.getByLabelText('New password')).toBeInTheDocument();
  });

  it('handles a link with no token at all', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, {})));
    renderSite(<ResetPassword />, ['/reset-password']);
    expect(await screen.findByText(/link isn’t complete/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ask for a new link/i })).toHaveAttribute('href', '/forgot-password');
  });
});
