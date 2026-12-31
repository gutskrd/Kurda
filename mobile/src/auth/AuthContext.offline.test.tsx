// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
// A connection the test turns off and on, as a phone on a train has it.
const net = vi.hoisted(() => {
  const listeners = new Set<(state: { isConnected: boolean | null }) => void>();
  let connected = false;
  return {
    set(next: boolean) {
      connected = next;
      listeners.forEach((l) => l({ isConnected: next }));
    },
    reset() {
      connected = false;
      listeners.clear();
    },
    module: {
      default: {
        addEventListener(listener: (state: { isConnected: boolean | null }) => void) {
          listeners.add(listener);
          listener({ isConnected: connected });
          return () => listeners.delete(listener);
        },
        async fetch() {
          return { isConnected: connected };
        },
      },
    },
  };
});
vi.mock('@react-native-community/netinfo', () => net.module);
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { TokenPair, TokenStorage } from '../api/types';
import { APP_VERSION } from '../feedback/appInfo';
import { I18nProvider } from '../i18n/I18nContext';
import { AuthProvider, useAuth } from './AuthContext';
import { useBackOnline } from '../net/backOnline';

/*
 * Opening the app from a notification with no network, or while the server wakes: the stored session is kept, asked
 * again once it can be answered, and the letter the notification was about is then reachable.
 */

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  net.reset();
  localStorage.clear();
});

const user = { id: 'u1', email: 'kawa-test-address', username: 'kawa', displayName: null, profilePhotoUrl: null, emailVerified: true };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function memoryStorage(initial: TokenPair | null = null): TokenStorage {
  let tokens = initial;
  return {
    get: async () => tokens,
    set: async (next) => {
      tokens = next;
    },
    clear: async () => {
      tokens = null;
    },
  };
}

function wrapperWith(storage: TokenStorage) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <I18nProvider>
        <AuthProvider storage={storage} baseUrl="https://api.test">
          {children}
        </AuthProvider>
      </I18nProvider>
    );
  };
}

describe('restoring a session with no network', () => {
  it('keeps the session and signs in once the phone is back online, instead of landing on sign-in', async () => {
    let online = false;
    const fetchFn = vi.fn(async () => {
      if (!online) throw new TypeError('Network request failed');
      return json(200, { user });
    });
    vi.stubGlobal('fetch', fetchFn);
    const storage = memoryStorage({ accessToken: 'acc', refreshToken: 'ref' });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(storage) });

    await waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(result.current.status).toBe('restoring');
    expect(await storage.get()).toEqual({ accessToken: 'acc', refreshToken: 'ref' });

    online = true;
    act(() => net.set(true));
    await waitFor(() => expect(result.current.status).toBe('signedIn'));
    expect(result.current.user?.username).toBe('kawa');
  });

  it('keeps the session when an expired access token’s refresh cannot reach Hevalo', async () => {
    let online = false;
    const fetchFn = vi.fn(async (url: string) => {
      if (String(url).endsWith('/auth/refresh')) {
        if (!online) throw new TypeError('Network request failed');
        return json(200, { accessToken: 'acc2', refreshToken: 'ref2' });
      }
      return json(401, { code: 'UNAUTHORIZED', message: 'expired' });
    });
    vi.stubGlobal('fetch', fetchFn);
    const storage = memoryStorage({ accessToken: 'acc', refreshToken: 'ref' });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(storage) });

    await waitFor(() => expect(fetchFn.mock.calls.some(([url]) => String(url).endsWith('/auth/refresh'))).toBe(true));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(result.current.status).toBe('restoring');
    expect(await storage.get()).toEqual({ accessToken: 'acc', refreshToken: 'ref' });

    // Back online: the refresh goes through, and the account is read with the new token.
    online = true;
    fetchFn.mockImplementation(async (url: string) =>
      String(url).endsWith('/auth/refresh') ? json(200, { accessToken: 'acc2', refreshToken: 'ref2' }) : json(200, { user }),
    );
    act(() => net.set(true));
    await waitFor(() => expect(result.current.status).toBe('signedIn'));
  });

  it('keeps the session while the server is down, and asks again a little later by itself', async () => {
    let up = false;
    const fetchFn = vi.fn(async () => (up ? json(200, { user }) : json(502, { code: 'BAD_GATEWAY', message: 'waking' })));
    vi.stubGlobal('fetch', fetchFn);
    net.set(true);
    const storage = memoryStorage({ accessToken: 'acc', refreshToken: 'ref' });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(storage) });
    expect(result.current.reaching).toBe(false);
    await waitFor(() => expect(fetchFn).toHaveBeenCalledTimes(1));
    expect(result.current.status).toBe('restoring');
    // The launch screen says it is still trying, and stops saying so once Hevalo answers.
    await waitFor(() => expect(result.current.reaching).toBe(true));
    up = true;
    await waitFor(() => expect(result.current.status).toBe('signedIn'), { timeout: 4000 });
    expect(result.current.reaching).toBe(false);
  });

  // A token as Hevalo makes them, which says whose session it is.
  const tokenOf = (id: string) => `h.${btoa(JSON.stringify({ sub: id, exp: Date.now() / 1000 + 900 }))}.s`;

  it('opens on the account the phone kept, and takes the answer once Hevalo can be reached', async () => {
    let online = true;
    const now = { ...user, premium: true, needsReconsent: true };
    vi.stubGlobal('fetch', vi.fn(async () => {
      if (!online) throw new TypeError('Network request failed');
      return json(200, { user: now });
    }));
    net.set(true);
    const storage = memoryStorage({ accessToken: tokenOf('u1'), refreshToken: 'ref' });
    const first = renderHook(() => useAuth(), { wrapper: wrapperWith(storage) });
    await waitFor(() => expect(first.result.current.status).toBe('signedIn'));
    expect(localStorage.getItem('hevalo:offline:account')).not.toContain('kawa-test-address');
    first.unmount();

    online = false;
    net.set(false);
    const again = vi.fn();
    const { result } = renderHook(() => (useBackOnline(again), useAuth()), { wrapper: wrapperWith(storage) });
    await waitFor(() => expect(result.current.status).toBe('signedIn'));
    expect(result.current).toMatchObject({ fromPhone: true, user: { id: 'u1', username: 'kawa', premium: true, email: '' } });
    // What Hevalo has to ask waits for Hevalo.
    expect(result.current.user?.needsReconsent).toBeUndefined();

    online = true;
    act(() => net.set(true));
    await waitFor(() => expect(result.current.fromPhone).toBe(false));
    expect(result.current.user?.needsReconsent).toBe(true);
    // The pages that found nobody to answer them ask once more by themselves.
    await waitFor(() => expect(again).toHaveBeenCalledTimes(1));
  });

  it('opens on the kept account when the answer is slow, and never on somebody else’s', async () => {
    localStorage.setItem('hevalo:offline:account', JSON.stringify({ ...user, email: '' }));
    let answer: (res: Response) => void = () => undefined;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((done) => (answer = done))));
    net.set(true);
    const mine = renderHook(() => useAuth(), { wrapper: wrapperWith(memoryStorage({ accessToken: tokenOf('u1'), refreshToken: 'ref' })) });
    const other = renderHook(() => useAuth(), { wrapper: wrapperWith(memoryStorage({ accessToken: tokenOf('u2'), refreshToken: 'ref' })) });
    expect(mine.result.current.status).toBe('restoring');
    await waitFor(() => expect(mine.result.current.status).toBe('signedIn'), { timeout: 4000 });
    expect(other.result.current.status).toBe('restoring');
    answer(json(200, { user: { ...user, id: 'u2' } }));
  });

  it('opens at once where Home has something to open on, except for a teen whose limits Hevalo counts', async () => {
    const seen = { at: Date.now(), parts: { day: {} } };
    localStorage.setItem('hevalo_opening_v1', JSON.stringify({ userId: 'u1', app: APP_VERSION, seen }));
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
    net.set(true);
    const open = (kept: object) => {
      localStorage.setItem('hevalo:offline:account', JSON.stringify({ ...user, email: '', ...kept }));
      return renderHook(() => useAuth(), { wrapper: wrapperWith(memoryStorage({ accessToken: tokenOf('u1'), refreshToken: 'ref' })) });
    };
    const mine = open({});
    await waitFor(() => expect(mine.result.current.status).toBe('signedIn'), { timeout: 1000 });
    expect(mine.result.current.fromPhone).toBe(true);
    mine.unmount();

    const teen = open({ supervision: { controls: {}, minutesToday: 0, timeZone: 'UTC' } });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1000));
    });
    expect(teen.result.current.status).toBe('restoring');
    await waitFor(() => expect(teen.result.current.status).toBe('signedIn'), { timeout: 3000 });
  });

  it('still signs out when the session itself is refused', async () => {
    const fetchFn = vi.fn(async (url: string) =>
      String(url).endsWith('/auth/refresh') ? json(401, { code: 'INVALID_REFRESH_TOKEN', message: 'no' }) : json(401, { code: 'UNAUTHORIZED', message: 'expired' }),
    );
    vi.stubGlobal('fetch', fetchFn);
    net.set(true);
    const storage = memoryStorage({ accessToken: 'acc', refreshToken: 'ref' });
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(storage) });
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
    expect(await storage.get()).toBeNull();
    // Nobody here asked for it, so the way in says what happened.
    expect(result.current.ended).toBe('account');
  });

  it('tells a guest from somebody with an account, who can sign in again', async () => {
    localStorage.setItem('hevalo:first-questions:kind', JSON.stringify({ id: 'g1', kind: 'guest' }));
    vi.stubGlobal('fetch', vi.fn(async () => json(401, { code: 'REFRESH_EXPIRED', message: 'no' })));
    net.set(true);
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(memoryStorage({ accessToken: 'acc', refreshToken: 'ref' })) });
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
    expect(result.current.ended).toBe('guest');
  });
});

describe('the end of Hevalo+ in an app left open', () => {
  it('reads the account again just after the end', async () => {
    net.set(true);
    const until = new Date(Date.now() + 300).toISOString();
    let asked = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (!String(url).endsWith('/me')) return json(200, {});
        asked += 1;
        return json(200, { user: { ...user, premiumUntil: until, premium: asked === 1 } });
      }),
    );
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(memoryStorage({ accessToken: 'a', refreshToken: 'r' })) });
    await waitFor(() => expect(result.current.user?.premium).toBe(true));
    await waitFor(() => expect(result.current.user?.premium).toBe(false), { timeout: 4_000 });
    expect(asked).toBe(2);
  });
});
