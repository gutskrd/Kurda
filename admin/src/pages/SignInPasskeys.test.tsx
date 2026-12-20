// @vitest-environment jsdom
/**
 * Signing in with a passkey: alone from the first step, as the second step, set up for the first time with its recovery
 * codes, and a recovery code when the passkey is lost. The browser's passkey window is played by a stand-in.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { getToken, setToken } from '../api';
import { AuthProvider } from '../auth';
import { failure, fakeApi, json, on, type Call, type Route } from '../test/fetch';
import { renderUi } from '../test/render';
import { SignIn } from './SignIn';

const bytes = (...b: number[]): ArrayBuffer => new Uint8Array(b).buffer;

/** What the browser hands back: a credential object of the class the console checks for. */
class FakeCredential {
  readonly type = 'public-key';
  constructor(
    readonly id: string,
    readonly rawId: ArrayBuffer,
    readonly response: Record<string, unknown>,
  ) {}
  static isConditionalMediationAvailable = (): Promise<boolean> => Promise.resolve(false);
}

const signed = (): FakeCredential =>
  new FakeCredential('cred-1', bytes(1, 2, 3), { clientDataJSON: bytes(4), authenticatorData: bytes(5), signature: bytes(6), userHandle: bytes(7) });
const made = (): FakeCredential =>
  new FakeCredential('cred-2', bytes(8, 9), { clientDataJSON: bytes(10), attestationObject: bytes(11), getTransports: () => ['internal', 'hybrid'] });

let browser: { get: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };

beforeEach(() => {
  browser = { get: vi.fn(async () => signed()), create: vi.fn(async () => made()) };
  vi.stubGlobal('PublicKeyCredential', FakeCredential);
  Object.defineProperty(navigator, 'credentials', { configurable: true, value: browser });
});

afterEach(() => {
  setToken(null);
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  delete (navigator as { credentials?: unknown }).credentials;
  history.replaceState(null, '', '#/');
});

const requestOptions = { challenge: 'AAEC', rpId: 'localhost', userVerification: 'required', allowCredentials: [] };
const creationOptions = {
  challenge: 'AwQF',
  rp: { id: 'localhost', name: 'Hevalo admin' },
  user: { id: 'dXNlcg', name: 'rojda', displayName: 'rojda' },
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
  excludeCredentials: [],
};
const me: Route = on('GET', '/me', json({ user: { id: 'me', username: 'rojda', roles: ['admin'] } }));
const base = { roles: ['admin'], staffRoles: [], capabilities: [], recoveryCodesLeft: 10 };

/** The sign-in with the console as a stand-in; `state` is what /admin/session answers now. */
function show(signedIn: boolean, state: () => Record<string, unknown>, ...routes: Route[]): { calls: Call[] } {
  setToken(signedIn ? 'tok' : null);
  const api = fakeApi(me, on('GET', '/admin/session', () => json({ ...base, ...state() })), on('POST', '/admin/session/end', json({ ok: true })), ...routes);
  renderUi(
    <AuthProvider>
      <SignIn warm={() => Promise.resolve()}>{() => <p>The console</p>}</SignIn>
    </AuthProvider>,
  );
  return api;
}

const posts = (calls: Call[]): string[] => calls.filter((c) => c.method === 'POST').map((c) => c.path);

describe('a passkey alone, from the first step', () => {
  it('offers it under the email, and signs straight in with no password or code', async () => {
    const { calls } = show(
      false,
      () => ({ needsEnrollment: false, needsVerification: false, verifyWith: 'passkey' }),
      on('POST', '/admin/auth/passkey/options', json(requestOptions)),
      on('POST', '/admin/auth/passkey', json({ user: { id: 'me' }, tokens: { accessToken: 'tok-pk', refreshToken: 'ref-pk' } })),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in with a passkey' }));
    expect(await screen.findByText('The console')).toBeInTheDocument();
    expect(getToken()).toBe('tok-pk');
    expect(posts(calls)).toEqual(['/admin/auth/passkey/options', '/admin/auth/passkey']);
    const sent = calls.find((c) => c.path === '/admin/auth/passkey')!.body as { answer: { id: string; response: Record<string, string> }; remember: boolean };
    // The browser's bytes go to the server as base64url text.
    expect(sent.answer.id).toBe('cred-1');
    expect(sent.answer.response).toEqual({ clientDataJSON: 'BA', authenticatorData: 'BQ', signature: 'Bg', userHandle: 'Bw' });
    expect(sent.remember).toBe(true);
    // The browser was asked for a passkey made with the screen lock, for this console only.
    const asked = browser.get.mock.calls[0]![0] as { publicKey: { rpId: string; userVerification: string } };
    expect(asked.publicKey).toMatchObject({ rpId: 'localhost', userVerification: 'required' });
  });

  it('says a passkey from another account did not sign in, and keeps the email step', async () => {
    show(
      false,
      () => ({}),
      on('POST', '/admin/auth/passkey/options', json(requestOptions)),
      on('POST', '/admin/auth/passkey', failure(401, 'PASSKEY_INVALID', 'that passkey did not sign you in')),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in with a passkey' }));
    expect(await screen.findByText(/That passkey didn’t sign you in/)).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(getToken()).toBeNull();
  });

  it('takes a closed passkey window calmly, with a way to try again', async () => {
    browser.get.mockRejectedValueOnce(new DOMException('cancelled', 'NotAllowedError'));
    show(false, () => ({}), on('POST', '/admin/auth/passkey/options', json(requestOptions)));
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in with a passkey' }));
    expect(await screen.findByText('The passkey was not used. Try again when you are ready.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in with a passkey' })).toBeEnabled();
  });
});

describe('the passkey as the second step', () => {
  it('asks for it after the password, and opens the console once it passes', async () => {
    let passed = false;
    const { calls } = show(
      true,
      () => ({ needsEnrollment: false, needsVerification: !passed, verifyWith: 'passkey' }),
      on('POST', '/admin/2fa/passkey/options', json(requestOptions)),
      on('POST', '/admin/2fa/passkey', () => {
        passed = true;
        return json({ ok: true, capabilities: [] });
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Confirm it’s you' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Six-digit code')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Use your passkey' }));
    expect(await screen.findByText('The console')).toBeInTheDocument();
    expect(posts(calls)).toEqual(['/admin/2fa/passkey/options', '/admin/2fa/passkey']);
  });

  it('lets a lost passkey be replaced by a recovery code, and opens My security after', async () => {
    let recovered = false;
    const { calls } = show(
      true,
      () => ({ needsEnrollment: false, needsVerification: !recovered, verifyWith: 'passkey' }),
      on('POST', '/admin/2fa/recovery', (call) => {
        if ((call.body as { code: string }).code !== 'ABCD-EFGH-JKMN-PQRS') return failure(401, 'INVALID_CODE', 'invalid code');
        recovered = true;
        return json({ ok: true, left: 9, capabilities: [] });
      }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Lost your passkey? Use a recovery code' }));
    const box = await screen.findByLabelText('Recovery code');
    await userEvent.type(box, 'ABCD-EFGH{Enter}');
    expect(await screen.findByText('Enter the whole code: 16 letters and numbers, in four groups of four.')).toBeInTheDocument();
    expect(posts(calls)).toEqual([]);
    await userEvent.clear(box);
    await userEvent.type(box, 'ABCD-EFGH-JKMN-PQRT{Enter}');
    expect(await screen.findByText('That code isn’t right or was already used. Check it against your saved list.')).toBeInTheDocument();
    await userEvent.clear(box);
    await userEvent.type(box, 'ABCD-EFGH-JKMN-PQRS{Enter}');
    expect(await screen.findByText('The console')).toBeInTheDocument();
    expect(location.hash).toBe('#/security?after=recovery');
  });

  it('goes back from the recovery code to the passkey', async () => {
    show(true, () => ({ needsEnrollment: false, needsVerification: true, verifyWith: 'passkey' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Lost your passkey? Use a recovery code' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Use your passkey instead' }));
    expect(await screen.findByRole('button', { name: 'Use your passkey' })).toBeInTheDocument();
  });
});

describe('setting up a first passkey', () => {
  const codes = Array.from({ length: 10 }, (_, i) => `AB${i}C-DEFG-HJKM-NPQR`);

  it('makes a passkey first, shows the recovery codes once, and goes on only when they are saved', async () => {
    let enrolled = false;
    const { calls } = show(
      true,
      () => ({ needsEnrollment: !enrolled, needsVerification: false, verifyWith: 'passkey' }),
      on('POST', '/admin/passkeys/new/options', json(creationOptions)),
      on('POST', '/admin/passkeys/new', () => {
        enrolled = true;
        return json({ passkey: { id: 'pk1', name: 'Linux computer', synced: false, createdAt: '2026-12-20T10:00:00Z', lastUsedAt: null }, recoveryCodes: codes });
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Add a passkey' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create a passkey' }));
    expect(await screen.findByRole('heading', { name: 'Save your recovery codes' })).toBeInTheDocument();
    expect(screen.getAllByText(/^AB\dC-DEFG-HJKM-NPQR$/)).toHaveLength(10);
    const go = screen.getByRole('button', { name: 'Continue' });
    expect(go).toBeDisabled();
    await userEvent.click(screen.getByRole('checkbox', { name: 'I’ve saved these codes somewhere safe' }));
    await userEvent.click(go);
    expect(await screen.findByText('The console')).toBeInTheDocument();
    const sent = calls.find((c) => c.path === '/admin/passkeys/new')!.body as { answer: { response: Record<string, unknown> }; name: string };
    expect(sent.answer.response).toEqual({ clientDataJSON: 'Cg', attestationObject: 'Cw', transports: ['internal', 'hybrid'] });
    expect(typeof sent.name).toBe('string');
    // The server’s text comes to the browser as the bytes it needs.
    const asked = browser.create.mock.calls[0]![0] as { publicKey: { user: { id: ArrayBuffer }; challenge: ArrayBuffer } };
    expect(asked.publicKey.user.id).toBeInstanceOf(ArrayBuffer);
    expect(asked.publicKey.challenge).toBeInstanceOf(ArrayBuffer);
  });

  it('says a device that already holds a passkey for the account should not make another', async () => {
    browser.create.mockRejectedValueOnce(new DOMException('exists', 'InvalidStateError'));
    show(true, () => ({ needsEnrollment: true, needsVerification: false }), on('POST', '/admin/passkeys/new/options', json(creationOptions)));
    await userEvent.click(await screen.findByRole('button', { name: 'Create a passkey' }));
    expect(await screen.findByText(/This device already holds a passkey for your account/)).toBeInTheDocument();
  });

  it('can set up an authenticator app instead', async () => {
    show(
      true,
      () => ({ needsEnrollment: true, needsVerification: false }),
      on('POST', '/admin/2fa/enroll', json({ secret: 'JBSWY3DPEHPK3PXP', otpauthUri: 'otpauth://totp/Hevalo:rojda?secret=JBSWY3DPEHPK3PXP' })),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Use an authenticator app instead' }));
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Use a passkey instead' })).toBeInTheDocument());
  });
});
