// @vitest-environment jsdom
/**
 * What screens keep in memory belongs to the person signed in: a switch to a child's profile, a way back to the parent
 * or a sign-out empties it, while reading the same account again keeps it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('./deviceName', () => ({ deviceName: () => 'iPhone' }));
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryTokenStorage } from '../api/types';
import { I18nProvider } from '../i18n/I18nContext';
import { ANSWER, HINT } from '../lore/test/fixtures';
import { mergeHints, rememberAnswer, rememberedAnswer, resetLoreStore } from '../lore/store';
import { AuthProvider, useAuth } from './AuthContext';
import { accountChanged, onAccountChange } from './accountReset';
import { forgetDeviceId } from './deviceId';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const PARENT = { id: 'parent', email: 'p@example.com', username: 'dayik', displayName: null, profilePhotoUrl: null, emailVerified: true };
const CHILD = { id: 'kid', email: '', username: 'kid', displayName: 'Zozan', profilePhotoUrl: null, emailVerified: true, kind: 'child' as const };

function wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <AuthProvider storage={storage} baseUrl="https://api.test">
        {children}
      </AuthProvider>
    </I18nProvider>
  );
}

let storage: MemoryTokenStorage;
let signedInAs: typeof PARENT | typeof CHILD;

beforeEach(async () => {
  localStorage.clear();
  forgetDeviceId();
  resetLoreStore();
  storage = new MemoryTokenStorage();
  await storage.set({ accessToken: 'acc', refreshToken: 'ref' });
  signedInAs = PARENT;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const path = url.replace('https://api.test', '');
      if (path === '/me') return json(200, { user: signedInAs });
      if (path.endsWith('/switch')) {
        signedInAs = CHILD;
        return json(200, { user: CHILD, tokens: { accessToken: 'kid-acc', refreshToken: 'kid-ref' } });
      }
      if (path === '/auth/child/return') {
        signedInAs = PARENT;
        return json(200, { user: PARENT, tokens: { accessToken: 'acc', refreshToken: 'ref' } });
      }
      return json(200, {});
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function parentWithAHint() {
  const hook = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(hook.result.current.user?.id).toBe('parent'));
  rememberAnswer('kmr-mum', ANSWER, true, 3);
  mergeHints('kmr-mum', [HINT]);
  return hook;
}

describe('caches kept for the signed-in person', () => {
  it('a child switched to is not handed the parent’s riddle answer or hints', async () => {
    const { result } = await parentWithAHint();
    await act(async () => {
      await result.current.switchToChild('kid');
    });
    expect(result.current.user?.id).toBe('kid');
    expect(rememberedAnswer('kmr-mum')).toBeNull();
    expect(mergeHints('kmr-mum', [])).toEqual([]);
  });

  it('the parent coming back does not find what the child earned either', async () => {
    const { result } = await parentWithAHint();
    await act(async () => {
      await result.current.switchToChild('kid');
    });
    rememberAnswer('kmr-mum', ANSWER, true, 3);
    await act(async () => {
      await result.current.returnToParent('1234');
    });
    expect(result.current.user?.id).toBe('parent');
    expect(rememberedAnswer('kmr-mum')).toBeNull();
  });

  it('signing out empties them', async () => {
    const { result } = await parentWithAHint();
    await act(async () => {
      await result.current.logout();
    });
    expect(result.current.status).toBe('signedOut');
    expect(rememberedAnswer('kmr-mum')).toBeNull();
  });

  it('opening the app is no change, so what the phone kept for the account stays', async () => {
    const reset = vi.fn();
    const stop = onAccountChange(reset);
    const { result } = await parentWithAHint();
    expect(reset).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.logout();
    });
    expect(reset).toHaveBeenCalledTimes(1);
    stop();
  });

  it('reading the same account again keeps them', async () => {
    const { result } = await parentWithAHint();
    await act(async () => {
      await result.current.refreshUser();
    });
    expect(rememberedAnswer('kmr-mum')).toMatchObject({ solved: true, xp: 3 });
  });
});

describe('the account change registry', () => {
  it('calls each registered reset until it is stopped', () => {
    const reset = vi.fn();
    const stop = onAccountChange(reset);
    accountChanged();
    expect(reset).toHaveBeenCalledTimes(1);
    stop();
    accountChanged();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
