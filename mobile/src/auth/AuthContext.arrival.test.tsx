// @vitest-environment jsdom
/** Opened by a link, the app asks for the page behind it together with the session check, before Home's own questions. */
import { afterEach, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('./deviceName', () => ({ deviceName: () => 'iPhone' }));
vi.mock('expo-linking', () => ({ getInitialURL: async () => 'https://hevalo.app/app/users/u2' }));
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryTokenStorage } from '../api/types';
import { FIRST_HOME } from '../feed/api';
import { I18nProvider } from '../i18n/I18nContext';
import { AuthProvider, useAuth } from './AuthContext';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('asks for what a link leads to beside the session check', async () => {
  const asked: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      asked.push(url.replace('https://api.test', ''));
      return new Promise(() => undefined);
    }),
  );
  const access = `x.${btoa(JSON.stringify({ sub: 'u1', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 900 }))}.y`;
  const storage = new MemoryTokenStorage();
  await storage.set({ accessToken: access, refreshToken: 'ref' });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <I18nProvider>
      <AuthProvider storage={storage} baseUrl="https://api.test">
        {children}
      </AuthProvider>
    </I18nProvider>
  );
  renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(asked).toContain('/users/u2'));
  // Nothing was answered yet.
  expect(asked.filter((path) => path !== '/status').slice(0, 3)).toEqual(['/me', '/users/u2', '/users/u2/friends?limit=3']);
  // Home is built once that page lies there, and asks for itself.
  expect(asked).not.toContain(FIRST_HOME);
});
