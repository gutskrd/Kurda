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
import { act, cleanup, fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { quietPerson, useQuieted } from './quiet';
import { QuietedScreen } from './QuietedScreen';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const azad = { userId: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
const baran = { userId: 'u-baran', username: 'baran', displayName: null, avatarUrl: null };
const LIST = 'GET /me/quieted?offset=0';

describe('the people somebody sees less of', () => {
  it('says how for each, and lets one back at once, on the wall too', async () => {
    const client = fakeClient({
      [LIST]: ok({
        people: [
          { ...azad, how: 'less' },
          { ...azad, how: 'mute' },
          { ...baran, how: 'mute' },
        ],
        total: 3,
      }),
      'PUT /me/less-from/u-azad': ok({ ok: true }),
      'DELETE /me/less-from/u-azad': ok({ ok: true }),
    });
    testAuth.client = client;
    const quieted = renderHook(() => useQuieted());
    await act(async () => void (await quietPerson(client as never, 'less', 'u-azad', true)));
    expect(quieted.result.current('u-azad')).toBe(true);

    renderWithProviders(<QuietedScreen onExit={() => undefined} />);
    expect(await screen.findByText('Fewer posts')).toBeTruthy();
    expect(screen.getAllByText('Muted')).toHaveLength(2);
    expect(screen.getByText('They are never told.')).toBeTruthy();
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Undo' })[0]!));
    // Only the one of the two ways that was undone goes.
    expect(screen.queryByText('Fewer posts')).toBeNull();
    expect(screen.getAllByText('Muted')).toHaveLength(2);
    expect(quieted.result.current('u-azad')).toBe(false);
    expect(client.calls.at(-1)).toMatchObject({ method: 'DELETE', path: '/me/less-from/u-azad' });
  });

  it('puts somebody back where they stood, and says why, when the server refuses', async () => {
    testAuth.client = fakeClient({
      [LIST]: ok({
        people: [
          { ...azad, how: 'mute' },
          { ...baran, how: 'mute' },
        ],
        total: 2,
      }),
      'DELETE /me/mutes/u-azad': fail({ status: 500, kind: 'server', message: 'down' }),
    });
    renderWithProviders(<QuietedScreen onExit={() => undefined} />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Undo' }))[0]!);
    await waitFor(() => expect(screen.getByText('Something went wrong on our end. Please try again shortly.')).toBeTruthy());
    expect(screen.getByText('Azad').compareDocumentPosition(screen.getByText('baran')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says how it is done where nobody is on it yet', async () => {
    testAuth.client = fakeClient({ [LIST]: ok({ people: [], total: 0 }) });
    renderWithProviders(<QuietedScreen onExit={() => undefined} />);
    expect(await screen.findByText('You see everyone’s posts')).toBeTruthy();
    expect(screen.getByText('Hold a post to see less from someone.')).toBeTruthy();
  });
});
