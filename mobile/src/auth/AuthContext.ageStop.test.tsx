// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('./deviceName', () => ({ deviceName: () => 'iPhone' }));
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AGE_STOP_DAYS, DAY_MS } from '@kurda/shared';
import { MemoryTokenStorage } from '../api/types';
import { I18nProvider } from '../i18n/I18nContext';
import { AuthProvider, useAuth } from './AuthContext';
import { ageStopRemembered, rememberAgeStop } from './ageStop';
import { forgetDeviceId } from './deviceId';

/** A stop on age outlasts the app being closed: opening it again within the days it is kept shows the explanation. */

const KEY = 'hevalo_age_stop_v1';

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <AuthProvider storage={new MemoryTokenStorage()} baseUrl="https://api.test">
        {children}
      </AuthProvider>
    </I18nProvider>
  );
}

async function opened() {
  const { result, unmount } = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  return { auth: result, unmount };
}

beforeEach(() => {
  localStorage.clear();
  forgetDeviceId();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the stop on age, kept on the phone', () => {
  it('comes back when the app is opened again', async () => {
    const first = await opened();
    expect(first.auth.current.ageStop).toBeNull();
    await act(async () => {
      await first.auth.current.stopForAge('refused');
    });
    expect(first.auth.current.ageStop).toBe('refused');
    first.unmount();

    const again = await opened();
    await waitFor(() => expect(again.auth.current.ageStop).toBe('refused'));
  });

  it('is forgotten once its days have passed', async () => {
    await rememberAgeStop('closed', Date.now() - AGE_STOP_DAYS * DAY_MS);
    const { auth } = await opened();
    expect(auth.current.ageStop).toBeNull();
  });

  it('keeps the kind, and its days, for exactly as long as they last', async () => {
    const at = Date.UTC(2026, 11, 1);
    await rememberAgeStop('closed', at);
    expect(await ageStopRemembered(at + AGE_STOP_DAYS * DAY_MS - 1)).toBe('closed');
    expect(await ageStopRemembered(at + AGE_STOP_DAYS * DAY_MS)).toBeNull();
  });

  it('reads anything it did not write as no stop', async () => {
    localStorage.setItem(KEY, 'refused');
    expect(await ageStopRemembered()).toBeNull();
    localStorage.setItem(KEY, JSON.stringify({ kind: 'later', at: Date.now() }));
    expect(await ageStopRemembered()).toBeNull();
  });
});
