// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('./deviceName', () => ({ deviceName: () => 'iPhone' }));
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryTokenStorage } from '../api/types';
import { I18nProvider } from '../i18n/I18nContext';
import { AuthProvider, useAuth } from './AuthContext';
import { forgetDeviceId } from './deviceId';
import { getLastWayIn } from './lastWayIn';

/** The sign-in page tags the way in used last on this phone: only a sign-in that went through changes it. */

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const SIGNED_IN = { user: { id: 'u1', email: 'r@example.com', username: 'rojda', displayName: null, profilePhotoUrl: null, emailVerified: true }, tokens: { accessToken: 'acc', refreshToken: 'ref' } };
const KEY = 'kurda_last_way_in_v1';

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <AuthProvider storage={new MemoryTokenStorage()} baseUrl="https://api.test">
        {children}
      </AuthProvider>
    </I18nProvider>
  );
}

function answer(fn: (url: string) => Response): void {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => fn(url)));
}

async function signedOut() {
  const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  return result;
}

beforeEach(() => {
  localStorage.clear();
  forgetDeviceId();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the way in kept for next time', () => {
  it('keeps email after signing in with a password', async () => {
    answer((url) => (url.endsWith('/auth/login') ? json(200, SIGNED_IN) : json(200, { user: SIGNED_IN.user })));
    const auth = await signedOut();
    await act(async () => {
      expect(await auth.current.login('r@example.com', 'berbang2026')).toBeNull();
    });
    expect(localStorage.getItem(KEY)).toBe('email');
  });

  it('keeps the provider after signing in with it', async () => {
    answer((url) => (url.endsWith('/auth/oauth') ? json(200, SIGNED_IN) : json(200, { user: SIGNED_IN.user })));
    const auth = await signedOut();
    await act(async () => {
      expect(await auth.current.oauthSignIn('google', 'id-token')).toBeNull();
    });
    expect(await getLastWayIn()).toBe('google');
  });

  it('leaves the last one as it was when a sign-in is refused', async () => {
    localStorage.setItem(KEY, 'apple');
    answer(() => json(401, { error: { code: 'INVALID_CREDENTIALS', message: 'no' } }));
    const auth = await signedOut();
    await act(async () => {
      expect(await auth.current.login('r@example.com', 'wrong-password')).not.toBeNull();
    });
    expect(localStorage.getItem(KEY)).toBe('apple');
  });

  it('reads anything but a way in as none', async () => {
    localStorage.setItem(KEY, 'carrier pigeon');
    expect(await getLastWayIn()).toBeNull();
  });
});
