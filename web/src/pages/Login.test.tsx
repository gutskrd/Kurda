import { describe, it, expect, vi, afterEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { Login } from './Login';
import { renderApp, jsonResponse, MOVES_ON } from '../test/utils';
import { en } from '../i18n/en';
import { deviceId } from '../lib/deviceId';
import { onNotice } from '../lib/notice';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

function renderLogin() {
  return renderApp(
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/app" element={<div>App home</div>} />
    </Routes>,
    ['/login'],
  );
}

describe('Login', () => {
  it('renders accessible email and password fields', () => {
    renderLogin();
    // An address reads left to right on a right-to-left page too.
    expect(screen.getByLabelText('Email')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^sign in$/i })).toBeInTheDocument();
  });

  // INVALID_CREDENTIALS is answered from the catalogue in the reader's language, not with the server's English sentence.
  it('answers a rejected sign-in from the catalogue, not with the server’s English', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(401, { code: 'INVALID_CREDENTIALS', message: 'invalid email or password' })),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(en['error.code.invalidCredentials']);
    expect(alert).not.toHaveTextContent('invalid email or password');
  });

  // A wrong pair is said under the password: the field is marked, shaken, focused and named as what is wrong.
  it('says a wrong pair under the password, marks and shakes that field, and puts the caret in it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(401, { code: 'INVALID_CREDENTIALS', message: 'invalid email or password' })),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    const password = screen.getByLabelText('Password');
    await userEvent.type(password, 'wrongpass');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    const said = await screen.findByText(en['error.code.invalidCredentials']);
    const field = password.closest('.field')!;
    expect(field).toContainElement(said);
    expect(said).toHaveClass('field-problem');
    expect(field).toHaveClass('has-problem', 'is-shake-a');
    expect(password).toHaveAttribute('aria-invalid', 'true');
    expect(password).toHaveAccessibleDescription(en['error.code.invalidCredentials']);
    await waitFor(() => expect(password).toHaveFocus());
    // Nothing above the form: the banner is for what is not about a field.
    expect(document.querySelector('.msg')).toBeNull();

    // Refused again, it shakes again: the same shake under its other name.
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(password.closest('.field')).toHaveClass('is-shake-b'));

    // And the mark goes as soon as either half of the pair is being mended.
    await userEvent.type(password, 'x');
    expect(password.closest('.field')).not.toHaveClass('has-problem');
    expect(screen.queryByText(en['error.code.invalidCredentials'])).not.toBeInTheDocument();
  });

  it('says an empty email and password under each, together, and sends nothing', async () => {
    const fetchMock = vi.fn(async (_url: string) => jsonResponse(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(en['auth.emailRequired'])).toBeInTheDocument();
    expect(screen.getByText(en['auth.passwordMissing'])).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/auth/login'))).toBe(false);
  });

  it('keeps what is not about a field above the form', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline');
      }),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'a-password1');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('msg');
    expect(alert).toHaveTextContent(en['error.offline']);
    expect(document.querySelector('.has-problem')).toBeNull();
  });

  it('navigates into the app on success', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(200, {
          user: { id: '1', email: 'a@b.com', username: 'ada', displayName: null, emailVerified: true },
          tokens: { accessToken: 'x', refreshToken: 'y' },
        }),
      ),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'rightpass');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(screen.getByText('App home')).toBeInTheDocument(), MOVES_ON);
  });

  /** Signs in on /login with `from` in the navigation state as the page that asked. */
  async function signInFrom(from: string): Promise<void> {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(200, {
          user: { id: '1', email: 'a@b.com', username: 'ada', displayName: null, emailVerified: true },
          tokens: { accessToken: 'x', refreshToken: 'y' },
        }),
      ),
    );
    renderApp(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/app" element={<div>App home</div>} />
        <Route path="/app/stories" element={<div>Stories</div>} />
      </Routes>,
      [{ pathname: '/login', state: { from } }],
    );
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'rightpass');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
  }

  it('returns to the page that asked for sign-in', async () => {
    await signInFrom('/app/stories');
    await screen.findByText('Stories', {}, MOVES_ON);
  });

  // inAppPath's own tests (auth/afterSignup.test.ts) cover each kind of address; this checks that sign-in uses it.
  it('goes into the app instead of to another site the navigation state names', async () => {
    await signInFrom('//evil.example/app');
    await screen.findByText('App home', {}, MOVES_ON);
  });

  // The name is what Settings lists the session under; the id is what sign-in protection keys on, sent as a header.
  it('says which browser this is: a name for the devices list, an id for sign-in protection', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
    );
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse(200, {
        user: { id: '1', email: 'a@b.com', username: 'ada', displayName: null, emailVerified: true },
        tokens: { accessToken: 'x', refreshToken: 'y' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'rightpass1');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await screen.findByText('App home', {}, MOVES_ON);

    const [url, init] = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/auth/login'))!;
    // Remembered unless the box is unticked: the server keeps the session a month, not a day.
    expect(JSON.parse(String(init!.body))).toEqual({ email: 'a@b.com', password: 'rightpass1', deviceName: 'Chrome on Windows', remember: true });
    expect((init!.headers as Record<string, string>)['x-device-id']).toBe(deviceId());
    expect(url).not.toContain(deviceId());
  });

  // Signing in during the deletion grace period keeps the account; the person is told so rather than left guessing.
  it('says the account is kept when signing in cancelled its deletion', async () => {
    const heard: string[] = [];
    const stop = onNotice((text) => heard.push(text));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(200, {
          user: { id: '1', email: 'a@b.com', username: 'ada', displayName: null, emailVerified: true },
          tokens: { accessToken: 'x', refreshToken: 'y' },
          restored: true,
        }),
      ),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'rightpass1');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await screen.findByText('App home', {}, MOVES_ON);
    stop();
    expect(heard).toEqual([en['auth.restored']]);
  });

  it('tells the server a sign-in is not to be remembered, so it keeps the session a day', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      jsonResponse(200, {
        user: { id: '1', email: 'a@b.com', username: 'ada', displayName: null, emailVerified: true },
        tokens: { accessToken: 'x', refreshToken: 'y' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'rightpass1');
    await userEvent.click(screen.getByRole('checkbox'));
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await screen.findByText('App home', {}, MOVES_ON);

    const [, init] = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/auth/login'))!;
    expect(JSON.parse(String(init!.body)).remember).toBe(false);
  });

  // A build with no check to show (development, tests) answers a sign-in that asks for one with a wait or a new password.
  it('answers a sign-in that asks for a challenge with a wait, or a new password', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(403, { code: 'CAPTCHA_REQUIRED', message: 'complete the challenge to sign in', details: { captchaRequired: true, reason: 'attempts' } }),
      ),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass1');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(en['error.code.captchaRequired']);
    expect(alert).not.toHaveClass('msg-error');
    expect(within(alert).getByRole('link', { name: en['auth.reset.title'] })).toHaveAttribute('href', '/forgot-password');
  });

  it('says how long a paused sign-in lasts in words, with the way to a new password', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ code: 'LOCKED', message: 'too many failed attempts', details: { retryAfterSec: 900 } }), {
            status: 429,
            headers: { 'content-type': 'application/json', 'retry-after': '900' },
          }),
      ),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrongpass1');
    await userEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('wait about 15 minutes');
    expect(alert).not.toHaveTextContent('900');
    expect(within(alert).getByRole('link', { name: en['auth.reset.title'] })).toHaveAttribute('href', '/forgot-password');
  });

  it('toggles password visibility', async () => {
    renderLogin();
    const pw = screen.getByLabelText('Password') as HTMLInputElement;
    expect(pw.type).toBe('password');
    await userEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(pw.type).toBe('text');
  });
});
