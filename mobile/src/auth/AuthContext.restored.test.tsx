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
import { onNotice } from '../theme/notice';
import { AuthProvider, useAuth } from './AuthContext';
import { forgetDeviceId } from './deviceId';

/** Signing in during the deletion grace period keeps the account, and the person is told so rather than left guessing. */

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const SIGNED_IN = { user: { id: 'u1', email: 'r@example.com', username: 'rojda', displayName: null, profilePhotoUrl: null, emailVerified: true }, tokens: { accessToken: 'acc', refreshToken: 'ref' } };
const KEPT = 'Welcome back! Your account won’t be deleted, and everything stays as it was.';

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <AuthProvider storage={new MemoryTokenStorage()} baseUrl="https://api.test">
        {children}
      </AuthProvider>
    </I18nProvider>
  );
}

function answer(path: string, body: unknown): void {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith(path) ? json(200, body) : json(200, { user: SIGNED_IN.user }))));
}

async function signedOut() {
  const { result } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  return result;
}

let notices: string[] = [];
let stop: () => void = () => undefined;
beforeEach(() => {
  localStorage.clear();
  forgetDeviceId();
  notices = [];
  stop = onNotice((text) => notices.push(text));
});
afterEach(() => {
  stop();
  cleanup();
  vi.unstubAllGlobals();
});

describe('an account kept by signing in again', () => {
  it('says so after a password sign-in that cancelled the deletion', async () => {
    answer('/auth/login', { ...SIGNED_IN, restored: true });
    const auth = await signedOut();
    await act(async () => {
      expect(await auth.current.login('r@example.com', 'berbang2026')).toBeNull();
    });
    expect(notices).toEqual([KEPT]);
  });

  it('says so after a provider sign-in that cancelled the deletion', async () => {
    answer('/auth/oauth', { ...SIGNED_IN, restored: true });
    const auth = await signedOut();
    await act(async () => {
      expect(await auth.current.oauthSignIn('google', 'id-token')).toBeNull();
    });
    expect(notices).toEqual([KEPT]);
  });

  it('says nothing on an everyday sign-in', async () => {
    answer('/auth/login', SIGNED_IN);
    const auth = await signedOut();
    await act(async () => {
      expect(await auth.current.login('r@example.com', 'berbang2026')).toBeNull();
    });
    expect(notices).toEqual([]);
  });
});
