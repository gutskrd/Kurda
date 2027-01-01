// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import type { ApiResult } from '../api/types';
import type { UsernameStatus } from '@kurda/shared';
import { navigation } from '../play/testing/navigation';
import { ChangeUsernameScreen } from './ChangeUsernameScreen';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const STATUS: UsernameStatus = { username: 'rojda', needsPassword: true, way: 'free', price: 0, zer: 0, nextPrice: 100, availableAt: null, waitDays: 30, holdDays: 60, held: [] };
const PAID: UsernameStatus = { ...STATUS, way: 'zer', price: 100, zer: 140 };
const NAME = 'rojda_amed';
/** A day in another year is shown with its year, one in this year without. */
const NEXT_YEAR = new Date().getFullYear() + 1;
const FREE = `GET /me/username/available?username=${NAME}`;

type Routes = Parameters<typeof fakeClient>[0];

/** Opens the screen, types a new name and the password, and presses Save. */
async function tryName(routes: Routes, options: { password?: string | null; save?: string } = {}): Promise<ReturnType<typeof fakeClient>> {
  const client = fakeClient({ 'GET /me/username': ok(STATUS), [FREE]: ok({ available: true, username: NAME }), ...routes });
  testAuth.client = client;
  renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
  expect(await screen.findByText('rojda')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('New username'), { target: { value: NAME } });
  const password = options.password === undefined ? 'a-strong-password1' : options.password;
  if (password !== null) fireEvent.change(screen.getByTestId('username-password'), { target: { value: password } });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: options.save ?? 'Save username' }));
  });
  return client;
}

const refusal = (error: Record<string, unknown>): ApiResult<never> => ({ ok: false, error: { kind: 'client', status: 400, message: 'refused', ...error } }) as ApiResult<never>;

describe('changing the username', () => {
  /* Without the current name Save can never enable, so the screen reports the failed load and offers a retry. */
  it('says the current name did not load and asks again, instead of waiting for ever', async () => {
    let status: ApiResult<unknown> = { ok: false, error: { kind: 'network', message: 'Network request failed' } };
    testAuth.client = fakeClient({ 'GET /me/username': () => status });
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    expect(await screen.findByText('Couldn’t load this')).toBeTruthy();
    status = ok(STATUS);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(screen.getByText('rojda')).toBeTruthy();
  });

  it('says how long the old name is kept for its owner before anything is typed', async () => {
    testAuth.client = fakeClient({ 'GET /me/username': ok({ ...STATUS, held: [{ username: 'rojda_old', heldUntil: `${NEXT_YEAR}-02-09T12:00:00.000Z` }] }) });
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    expect(await screen.findByText('Your old username is kept for you for 60 days, so nobody else can take it.')).toBeTruthy();
    expect(screen.getByText(new RegExp(`^@rojda_old is kept for you until .*${NEXT_YEAR}\\.$`))).toBeTruthy();
  });

  it('sends the new name with the password to the route that asks for it, and reads the account again', async () => {
    const client = await tryName({ 'POST /me/username': ok({ user: { username: NAME }, changed: true, status: { ...STATUS, username: NAME } }) });
    const sent = client.calls.filter((c) => c.method === 'POST');
    expect(sent).toEqual([{ method: 'POST', path: '/me/username', body: { username: NAME, currentPassword: 'a-strong-password1' } }]);
    // Never through the profile update, which does not take a username.
    expect(client.calls.some((c) => c.method === 'PATCH')).toBe(false);
    expect(screen.getByRole('button', { name: 'Saved' })).toBeTruthy();
    expect(testAuth.refreshUser).toHaveBeenCalled();
  });

  it('says a name is free once the typing stops', async () => {
    testAuth.client = fakeClient({ 'GET /me/username': ok(STATUS), [FREE]: ok({ available: true, username: NAME }) });
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    await screen.findByText('rojda');
    fireEvent.change(screen.getByLabelText('New username'), { target: { value: NAME } });
    expect(await screen.findByText('This username is available.', undefined, { timeout: 2000 })).toBeTruthy();
  });

  it('offers free names in place of a taken one, and a tap writes one into the field', async () => {
    testAuth.client = fakeClient({
      'GET /me/username': ok(STATUS),
      [FREE]: ok({ available: false, reason: 'taken', instead: ['rojda_37', 'rojda_52', 'rojda_408'] }),
      'GET /me/username/available?username=rojda_52': ok({ available: true, username: 'rojda_52' }),
    });
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    await screen.findByText('rojda');
    fireEvent.change(screen.getByLabelText('New username'), { target: { value: NAME } });
    fireEvent.click(await screen.findByRole('button', { name: 'rojda_52' }, { timeout: 2000 }));
    expect((screen.getByLabelText('New username') as HTMLInputElement).value).toBe('rojda_52');
    expect(screen.queryByTestId('name-instead')).toBeNull();
    expect(await screen.findByText('This username is available.', undefined, { timeout: 2000 })).toBeTruthy();
  });

  it('says a name somebody has, and will not send it', async () => {
    const client = fakeClient({ 'GET /me/username': ok(STATUS), [FREE]: ok({ available: false, reason: 'taken' }) });
    testAuth.client = client;
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    await screen.findByText('rojda');
    fireEvent.change(screen.getByLabelText('New username'), { target: { value: NAME } });
    fireEvent.change(screen.getByTestId('username-password'), { target: { value: 'a-strong-password1' } });
    expect(await screen.findByText('That username is already taken.', undefined, { timeout: 2000 })).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save username' }));
    });
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('will not send a name without the password an account has', async () => {
    const client = await tryName({}, { password: null });
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('asks no password of an account that has none', async () => {
    const client = await tryName(
      { 'GET /me/username': ok({ ...STATUS, needsPassword: false }), 'POST /me/username': ok({ user: { username: NAME }, changed: true, status: { ...STATUS, username: NAME, needsPassword: false } }) },
      { password: null },
    );
    expect(screen.queryByTestId('username-password')).toBeNull();
    expect(client.calls.filter((c) => c.method === 'POST')[0]?.body).toEqual({ username: NAME });
  });

  it('says a wrong password under the password field', async () => {
    await tryName({ 'POST /me/username': refusal({ code: 'WRONG_PASSWORD', message: 'wrong password' }) });
    await waitFor(() => expect(screen.getByText('Your current password isn’t right.')).toBeTruthy());
    expect(screen.queryByText('wrong password')).toBeNull();
  });

  it('says a taken name in the reader’s words, not the server’s', async () => {
    await tryName({ 'POST /me/username': refusal({ status: 409, code: 'USERNAME_TAKEN', message: 'username already in use' }) });
    expect(screen.getByText('That username is already taken.')).toBeTruthy();
    expect(screen.queryByText('username already in use')).toBeNull();
  });

  it('says when the name can be changed again, rather than “too many attempts”', async () => {
    await tryName({
      'POST /me/username': {
        ok: false,
        error: {
          kind: 'rate_limited',
          status: 429,
          code: 'USERNAME_CHANGE_COOLDOWN',
          message: 'You can change your username again on 2026-11-20.',
          retryAfterSec: 1_296_000,
          details: { availableAt: '2026-11-20T09:00:00.000Z', waitDays: 30 },
        },
      },
    });
    expect(screen.getByText(/^You can change your username again on .*20.*\.$/)).toBeTruthy();
    expect(screen.queryByText(/Too many attempts/)).toBeNull();
  });

  it('shows the day the wait ends and nothing to type while a change is not yet allowed', async () => {
    testAuth.client = fakeClient({ 'GET /me/username': ok({ ...STATUS, way: 'wait', nextPrice: null, availableAt: `${NEXT_YEAR}-01-10T12:00:00.000Z` }) });
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    expect(await screen.findByText(new RegExp(`^You can change your username again on .*${NEXT_YEAR}\\.$`))).toBeTruthy();
    expect(screen.queryByLabelText('New username')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save username' })).toBeNull();
  });

  it('says what the change takes: free now and its price later, no price to anyone younger, and the team’s ticket', async () => {
    for (const [status, line] of [
      [STATUS, 'Your first change is free. After that, a change costs 100 Zêr.'],
      [{ ...STATUS, nextPrice: null }, 'This change is free. You can make the next one after 30 days.'],
      [{ ...STATUS, way: 'ticket' }, 'The Hevalo team has given you a free change.'],
      [PAID, 'A change costs 100 Zêr. You have 140 Zêr.'],
    ] as const) {
      testAuth.client = fakeClient({ 'GET /me/username': ok(status) });
      renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
      expect(await screen.findByText(line)).toBeTruthy();
      cleanup();
    }
  });

  it('names the price on the button and sends it along', async () => {
    const client = await tryName({ 'GET /me/username': ok(PAID), 'POST /me/username': ok({ user: { username: NAME }, changed: true, status: PAID }) }, { save: 'Change for 100 Zêr' });
    expect(client.calls.filter((c) => c.method === 'POST')[0]?.body).toEqual({ username: NAME, currentPassword: 'a-strong-password1', pay: 100 });
  });

  it('says what the change costs now when that changed since the page opened, and charges nothing', async () => {
    let status = STATUS;
    await tryName({
      'GET /me/username': () => ok(status),
      'POST /me/username': () => {
        status = PAID;
        return refusal({ status: 409, code: 'USERNAME_COSTS', details: { price: 100 } });
      },
    });
    expect(await screen.findByRole('button', { name: 'Change for 100 Zêr' })).toBeTruthy();
    expect(screen.queryByText('Couldn’t update your username. Please try again.')).toBeNull();
  });

  it('says once what a change costs and what is there, and leads to where Zêr come from', async () => {
    testAuth.client = fakeClient({ 'GET /me/username': ok({ ...PAID, zer: 60 }) });
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('username-cost')).textContent).toBe('A change costs 100 Zêr. You have 60 Zêr.');
    expect(screen.queryByRole('button', { name: 'Change for 100 Zêr' })).toBeNull();
    fireEvent.click(screen.getByTestId('username-get-zer'));
    // Buying is shut here, so the way to earn them.
    fireEvent.click(await screen.findByRole('button', { name: 'Earn Zêr' }));
    expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Learn', params: { view: 'lessons' } });
  });

  it('says it could not update the name when the server’s answer is nothing a reader should see', async () => {
    await tryName({ 'POST /me/username': refusal({ code: 'BAD_REQUEST', message: 'body/username must be string' }) });
    expect(screen.getByText('Couldn’t update your username. Please try again.')).toBeTruthy();
  });

  it('writes the new name in lowercase as it is typed, and asks about it so', async () => {
    const client = fakeClient({ 'GET /me/username': ok(STATUS), [FREE]: ok({ available: true, username: NAME }) });
    testAuth.client = client;
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    expect(await screen.findByText('rojda')).toBeTruthy();
    const field = screen.getByLabelText('New username') as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'ROJDA_Amed' } });
    expect(field.value).toBe(NAME);
    expect(await screen.findByText('This username is available.')).toBeTruthy();
    // One's own name in capitals is one's own name.
    fireEvent.change(field, { target: { value: 'ROJDA' } });
    expect(screen.getByText('That’s already your username.')).toBeTruthy();
  });

  it('keeps what cannot be in a username in the field and names it, and has no length of its own to cut a name short', async () => {
    testAuth.client = fakeClient({ 'GET /me/username': ok(STATUS) });
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    expect(await screen.findByText('rojda')).toBeTruthy();
    const field = screen.getByLabelText('New username') as HTMLInputElement;
    expect(field.getAttribute('maxlength')).toBeNull();
    fireEvent.change(field, { target: { value: 'rojda!' } });
    expect(field.value).toBe('rojda!');
    expect(screen.getByText('“!” can’t be in a username.')).toBeTruthy();
    fireEvent.change(field, { target: { value: 'r'.repeat(31) } });
    expect(screen.getByText('At most 30 characters.')).toBeTruthy();
  });

  it('says what more typing may mend once the field is left, not under every key', async () => {
    testAuth.client = fakeClient({ 'GET /me/username': ok(STATUS) });
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    expect(await screen.findByText('rojda')).toBeTruthy();
    const field = screen.getByLabelText('New username') as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'rojda.' } });
    expect(screen.queryByText('Can’t start or end with a dot or an underscore.')).toBeNull();
    fireEvent.blur(field);
    expect(screen.getByText('Can’t start or end with a dot or an underscore.')).toBeTruthy();
    fireEvent.change(field, { target: { value: 'rojda.a' } });
    expect(screen.queryByText('Can’t start or end with a dot or an underscore.')).toBeNull();
  });

  it('answers Save on an empty field with the rule, and the rule goes once a name is typed', async () => {
    const client = fakeClient({ 'GET /me/username': ok(STATUS) });
    testAuth.client = client;
    renderWithProviders(<ChangeUsernameScreen onExit={() => undefined} />);
    expect(await screen.findByText('rojda')).toBeTruthy();
    const field = screen.getByLabelText('New username') as HTMLInputElement;
    fireEvent.blur(field);
    expect(screen.queryByText(/^At least \d+ characters\.$/)).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save username' }));
    });
    expect(screen.getByText(/^At least \d+ characters\.$/)).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
    fireEvent.change(field, { target: { value: 'r' } });
    expect(screen.queryByText(/^At least \d+ characters\.$/)).toBeNull();
  });
});
