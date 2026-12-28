// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Alert } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { TagsScreen } from './TagsScreen';
import { watchNotices } from '../testing/notices';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const TOWN = { key: 'hometown', label: 'Hometown', category: 'origin', kind: 'user', acquisition: 'self_claim', active: true, sensitive: false };
const COFFEE = { key: 'coffee', label: 'Coffee lover', category: 'interest', value: null, sensitive: false, displayed: true };

describe('showing a tag on your profile', () => {
  it('moves the switch at once, ends quick taps on the last one, and puts a refused one back with the reason', async () => {
    const said = watchNotices();
    const answers: ((r: unknown) => void)[] = [];
    const client = fakeClient({
      'GET /me/tags': ok({ main: null, claimable: [] }),
      'GET /me/tags/claimed': ok({ tags: [COFFEE] }),
      'GET /tags': ok({ tags: [] }),
      'POST /me/tags/display': () => new Promise((resolve) => answers.push(resolve)),
    } as never);
    testAuth.client = client;
    renderWithProviders(<TagsScreen onExit={() => undefined} />);
    const toggle = () => screen.getByRole('switch', { name: 'Show Coffee lover on profile' });
    await screen.findByRole('switch', { name: 'Show Coffee lover on profile' });
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    fireEvent.click(toggle());
    fireEvent.click(toggle());
    expect(toggle().getAttribute('aria-checked')).toBe('false');
    const sent = () => client.calls.filter((c) => c.method === 'POST').map((c) => c.body);
    expect(sent()).toEqual([{ key: 'coffee', displayed: false }]);
    await act(async () => answers[0]!({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(toggle().getAttribute('aria-checked')).toBe('true');
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });
});

describe('removing a tag', () => {
  it('takes it off the list at once, and puts a refused one back with the reason', async () => {
    const said = watchNotices();
    let answer: (r: unknown) => void = () => undefined;
    testAuth.client = fakeClient({
      'GET /me/tags': ok({ main: null, claimable: [] }),
      'GET /me/tags/claimed': ok({ tags: [COFFEE] }),
      'GET /tags': ok({ tags: [] }),
      'DELETE /me/tags/coffee': () => new Promise((resolve) => (answer = resolve)),
    } as never);
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    renderWithProviders(<TagsScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Remove/ }));
    await act(async () => void alert.mock.calls[0]![2]!.find((b) => b.text === 'Remove')!.onPress!());
    expect(screen.queryByRole('switch')).toBeNull();
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(await screen.findByRole('switch', { name: 'Show Coffee lover on profile' })).toBeTruthy();
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });
});

describe('adding a tag', () => {
  it('asks for the value in a sheet that moves above the keyboard, and a refused one keeps what was typed', async () => {
    const answers = [{ ok: false, error: { kind: 'network', message: 'network request failed' } }, ok({})];
    const client = fakeClient({
      'GET /me/tags': ok({ main: null, claimable: [] }),
      'GET /me/tags/claimed': ok({ tags: [] }),
      'GET /tags': ok({ tags: [TOWN] }),
      'POST /me/tags/claim': () => Promise.resolve(answers.shift()),
    } as never);
    testAuth.client = client;
    renderWithProviders(<TagsScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add' }));
    const sheet = within(await screen.findByTestId('tag-sheet'));
    fireEvent.change(sheet.getByRole('textbox'), { target: { value: 'Amed' } });
    fireEvent.click(sheet.getByRole('button', { name: 'Add a tag' }));
    await waitFor(() => expect(client.calls.filter((c) => c.method === 'POST')).toHaveLength(1));
    await waitFor(() => expect(sheet.getByRole('button', { name: 'Add a tag' })).toBeTruthy());
    expect((sheet.getByRole('textbox') as HTMLInputElement).value).toBe('Amed');
    fireEvent.click(sheet.getByRole('button', { name: 'Add a tag' }));
    await waitFor(() => expect(client.calls.filter((c) => c.method === 'GET' && c.path === '/me/tags/claimed')).toHaveLength(2));
    expect(client.calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([
      { key: 'hometown', value: 'Amed' },
      { key: 'hometown', value: 'Amed' },
    ]);
  });
});
