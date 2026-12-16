import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { ForgotPassword } from './ForgotPassword';
import { Login } from './Login';
import { Register } from './Register';
import { renderApp, jsonResponse } from '../test/utils';
import { installChallengeWidget, placed, removeChallengeWidget, widgetSays } from '../test/challengeWidget';
import { en } from '../i18n/en';

/*
 * The human check on the website's ways in: its token rides along with Create account, once a birth month old enough
 * for an account is chosen, and Send reset link and, once the server asks for it, Sign in; and when the check could not
 * run, the reader is told that, not something vaguer.
 */

afterEach(() => {
  vi.restoreAllMocks();
  removeChallengeWidget();
  localStorage.clear();
  sessionStorage.clear();
});

/** The JSON body of the last request to `path`, or undefined. */
function bodyOf(fetchMock: ReturnType<typeof vi.fn>, path: string): Record<string, unknown> | undefined {
  const call = fetchMock.mock.calls.filter(([url]) => String(url).includes(path)).at(-1);
  return call ? (JSON.parse(String((call[1] as RequestInit).body)) as Record<string, unknown>) : undefined;
}

function at(path: string, page: React.JSX.Element) {
  return renderApp(
    <Routes>
      <Route path={path} element={page} />
      <Route path="/app" element={<div>App home</div>} />
    </Routes>,
    [path],
  );
}

async function fillRegister(year = '1990'): Promise<void> {
  await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
  await userEvent.type(screen.getByLabelText('Username'), 'ada');
  await userEvent.type(screen.getByLabelText('Password'), 'a-strong-password1');
  await userEvent.selectOptions(screen.getByLabelText(en['age.month']), '3');
  await userEvent.selectOptions(screen.getByLabelText(en['age.year']), year);
}

describe('the check when signing up', () => {
  it('loads only once a birth month of 13 or over is chosen, and never for a younger one', async () => {
    const widget = installChallengeWidget();
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(400, { code: 'VALIDATION', message: 'stop here' })));
    at('/register', <Register />);
    await fillRegister(String(new Date().getUTCFullYear() - 10));
    expect(widget.render).not.toHaveBeenCalled();
    expect(document.querySelector('script[src*="challenges"]')).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText(en['age.year']), '1990');
    await waitFor(() => expect(widget.render).toHaveBeenCalledTimes(1));
    // A younger year chosen again takes the check away.
    await userEvent.selectOptions(screen.getByLabelText(en['age.year']), String(new Date().getUTCFullYear() - 10));
    expect(widget.remove).toHaveBeenCalledWith('w1');
  });

  it('sends its token with Create account', async () => {
    const widget = installChallengeWidget();
    const fetchMock = vi.fn(async () => jsonResponse(400, { code: 'VALIDATION', message: 'stop here' }));
    vi.stubGlobal('fetch', fetchMock);
    at('/register', <Register />);
    await fillRegister();
    await waitFor(() => expect(widget.render).toHaveBeenCalled());
    expect(placed[0]!.options.action).toBe('signup');
    act(() => void widgetSays('callback', 'pass-1'));
    await userEvent.click(screen.getByRole('button', { name: en['auth.register.submit'] }));
    await waitFor(() => expect(bodyOf(fetchMock, '/auth/register')).toMatchObject({ captchaToken: 'pass-1' }));
    // Spent, so the next try gets a fresh one.
    expect(widget.reset).toHaveBeenCalledWith('w1');
  });

  it('says the check did not go through when it could not run and the server refused', async () => {
    const widget = installChallengeWidget();
    const fetchMock = vi.fn(async () => jsonResponse(400, { code: 'SIGNUP_REJECTED', message: 'rejected' }));
    vi.stubGlobal('fetch', fetchMock);
    at('/register', <Register />);
    await fillRegister();
    await waitFor(() => expect(widget.render).toHaveBeenCalled());
    act(() => void widgetSays('error-callback', '300030'));
    await userEvent.click(screen.getByRole('button', { name: en['auth.register.submit'] }));
    expect(await screen.findByText(en['auth.challenge.failed'])).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/auth/register')).not.toHaveProperty('captchaToken');
  });
});

describe('the check when asking for a reset link', () => {
  it('sends its token and says the link is on its way', async () => {
    const widget = installChallengeWidget();
    const fetchMock = vi.fn(async () => jsonResponse(200, { sent: true }));
    vi.stubGlobal('fetch', fetchMock);
    at('/forgot-password', <ForgotPassword />);
    await waitFor(() => expect(widget.render).toHaveBeenCalled());
    act(() => void widgetSays('callback', 'pass-2'));
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.click(screen.getByRole('button', { name: en['auth.reset.sendLink'] }));
    expect(await screen.findByText(en['auth.forgot.sent'].replace('{email}', 'a@b.com'))).toBeInTheDocument();
    expect(bodyOf(fetchMock, '/auth/request-password-reset')).toMatchObject({ captchaToken: 'pass-2' });
  });

  it('does not say a link is on its way when the check could not vouch for the request', async () => {
    const widget = installChallengeWidget();
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { sent: true })));
    at('/forgot-password', <ForgotPassword />);
    await waitFor(() => expect(widget.render).toHaveBeenCalled());
    act(() => void widgetSays('error-callback', '300030'));
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.click(screen.getByRole('button', { name: en['auth.reset.sendLink'] }));
    expect(await screen.findByText(en['auth.challenge.failed'])).toBeInTheDocument();
    expect(screen.queryByText(en['auth.forgot.sent'].replace('{email}', 'a@b.com'))).not.toBeInTheDocument();
  });
});

describe('the check when signing in', () => {
  it('loads only once the server asks, then sends its token with the next Sign in', async () => {
    const widget = installChallengeWidget();
    const fetchMock = vi.fn(async () => jsonResponse(403, { code: 'CAPTCHA_REQUIRED', message: 'complete the challenge', details: { captchaRequired: true } }));
    vi.stubGlobal('fetch', fetchMock);
    at('/login', <Login />);
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass1');
    expect(widget.render).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['auth.challenge.login']);
    await waitFor(() => expect(widget.render).toHaveBeenCalled());
    expect(placed[0]!.options.action).toBe('login');
    act(() => void widgetSays('callback', 'pass-3'));
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(bodyOf(fetchMock, '/auth/login')).toMatchObject({ captchaToken: 'pass-3' }));
    // Asked again with a token sent: the check is what failed.
    expect(await screen.findByText(en['auth.challenge.failed'])).toBeInTheDocument();
  });
});
