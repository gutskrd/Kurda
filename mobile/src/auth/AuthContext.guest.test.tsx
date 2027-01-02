// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('./deviceName', () => ({ deviceName: () => 'iPhone' }));
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryTokenStorage, type TokenStorage } from '../api/types';
import { I18nProvider } from '../i18n/I18nContext';
import { AuthProvider, useAuth } from './AuthContext';
import { forgetDeviceId } from './deviceId';
import { onGuestRefused } from './guestRefused';
import { takeFirstLesson } from '../learn/firstLesson';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** What POST /auth/guest answers: an account with a given name, no email, verified and nothing more to ask. */
const GUEST = {
  user: { id: 'g1', email: '', username: 'mevan_4821', displayName: null, profilePhotoUrl: null, emailVerified: true, birthDateRequired: false, guest: true },
  tokens: { accessToken: 'guest-acc', refreshToken: 'guest-ref' },
};
/** What POST /auth/claim answers: the same account, now somebody's, with a code on its way. */
const CLAIMED = {
  user: { ...GUEST.user, email: 'r@example.com', username: 'rojda', emailVerified: false, guest: false },
};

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

type Call = { url: string; body: Record<string, unknown> | null };
function stubFetch(answer: (url: string) => Response) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : null });
      return answer(url);
    }),
  );
  return calls;
}

beforeEach(() => {
  localStorage.clear();
  forgetDeviceId();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function startAsGuest(calls: Call[]) {
  const storage = new MemoryTokenStorage();
  const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(storage) });
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  await act(async () => {
    expect(await result.current.continueAsGuest()).toBeNull();
  });
  return { result, storage, calls };
}

describe('trying Hevalo as a guest', () => {
  it('asks for a guest session with the phone’s name and language, and is signed in as a guest on its tokens', async () => {
    const calls = stubFetch((url) => (url.endsWith('/auth/guest') ? json(201, GUEST) : json(200, { user: GUEST.user })));
    const { result, storage } = await startAsGuest(calls);
    // And the phone's own time zone, so the account's days are the learner's from the first lesson.
    expect(calls.find((c) => c.url.endsWith('/auth/guest'))!.body).toEqual({ deviceName: 'iPhone', locale: 'en', timezone: new Intl.DateTimeFormat().resolvedOptions().timeZone });
    expect(await storage.get()).toEqual({ accessToken: 'guest-acc', refreshToken: 'guest-ref' });
    expect(result.current.status).toBe('signedIn');
    expect(result.current.isGuest).toBe(true);
    expect(result.current.user?.username).toBe('mevan_4821');
  });

  /* Start learning means a lesson: the app root opens the first one (learn/firstLesson.ts), as the website does. */
  it('asks for the first lesson once the guest session has started, and not after a refusal', async () => {
    takeFirstLesson();
    stubFetch((url) => (url.endsWith('/auth/guest') ? json(201, GUEST) : json(200, { user: GUEST.user })));
    await startAsGuest([]);
    expect(takeFirstLesson()).toBe(true);
    expect(takeFirstLesson()).toBe(false);

    cleanup();
    stubFetch(() => json(503, { code: 'SERVICE_UNAVAILABLE', message: 'try later' }));
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(new MemoryTokenStorage()) });
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
    await act(async () => {
      await result.current.continueAsGuest();
    });
    expect(takeFirstLesson()).toBe(false);
  });

  it('asks for the lesson itself while the screens are still being built, so that it is there when they are', async () => {
    const map = { course: { id: 'kmr', title: 'Road' }, units: [{ unitId: 'u', title: 'U', skills: [{ skillId: 's', level: 1, title: 'S', state: 'unlocked', strength: 0, hasGrammar: false, firstLessonId: 'l0' }] }] };
    const calls = stubFetch((url) => {
      if (url.endsWith('/auth/guest')) return json(201, GUEST);
      if (url.endsWith('/courses')) return json(200, { courses: [{ id: 'kmr', title: 'Road', dialect: 'kmr' }] });
      if (url.endsWith('/map')) return json(200, map);
      return json(200, { user: GUEST.user });
    });
    const { result } = await startAsGuest(calls);
    const session = 'https://api.test/lessons/l0/session?hearts=1&checks=1';
    await waitFor(() => expect(calls.map((c) => c.url)).toContain(session));
    await act(async () => void (await result.current.client.get('/lessons/l0/session?hearts=1&checks=1')));
    expect(calls.filter((c) => c.url === session)).toHaveLength(1);
  });

  it('hands the sign-in screen the refusal, with its code, and stays signed out', async () => {
    stubFetch(() => json(503, { code: 'SERVICE_UNAVAILABLE', message: 'try later' }));
    const storage = new MemoryTokenStorage();
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(storage) });
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
    let failure: Awaited<ReturnType<typeof result.current.continueAsGuest>> = null;
    await act(async () => {
      failure = await result.current.continueAsGuest();
    });
    expect(failure).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(result.current.status).toBe('signedOut');
    expect(await storage.get()).toBeNull();
  });

  it('claims the account with the form’s answers and consent, and becomes that account on the same tokens', async () => {
    const calls = stubFetch((url) => {
      if (url.endsWith('/auth/guest')) return json(201, GUEST);
      if (url.endsWith('/auth/claim')) return json(200, CLAIMED);
      return json(200, { user: GUEST.user });
    });
    const { result, storage } = await startAsGuest(calls);
    await act(async () => {
      expect(
        await result.current.claimAccount({ email: 'r@example.com', username: 'rojda', password: 'berbang2026', locale: 'en', birthYear: 1998, birthMonth: 3 }),
      ).toBeNull();
    });
    expect(calls.find((c) => c.url.endsWith('/auth/claim'))!.body).toEqual({
      email: 'r@example.com',
      username: 'rojda',
      password: 'berbang2026',
      locale: 'en',
      birthYear: 1998,
      birthMonth: 3,
      acceptTerms: true,
    });
    // The session is the same one; only who it belongs to changed, and the email is still to be proven.
    expect(await storage.get()).toEqual({ accessToken: 'guest-acc', refreshToken: 'guest-ref' });
    expect(result.current.isGuest).toBe(false);
    expect(result.current.user).toMatchObject({ username: 'rojda', email: 'r@example.com', emailVerified: false, guest: false });
    expect(result.current.status).toBe('signedIn');
  });

  it('keeps the guest when the claim is refused, and says why with the code', async () => {
    const calls = stubFetch((url) => {
      if (url.endsWith('/auth/guest')) return json(201, GUEST);
      if (url.endsWith('/auth/claim')) return json(409, { code: 'REGISTRATION_FAILED', message: 'could not register' });
      return json(200, { user: GUEST.user });
    });
    const { result } = await startAsGuest(calls);
    let failure: Awaited<ReturnType<typeof result.current.claimAccount>> = null;
    await act(async () => {
      failure = await result.current.claimAccount({ email: 'r@example.com', password: 'berbang2026', birthYear: 1998, birthMonth: 3 });
    });
    expect(failure).toMatchObject({ code: 'REGISTRATION_FAILED' });
    expect(result.current.isGuest).toBe(true);
  });

  /*
   * Apple or Google claims the guest only when the sign-in carries the guest's session, and that route does not renew
   * an expired one, so the session is renewed first.
   */
  it('signs a guest in with Google on a renewed session, so the server claims the guest', async () => {
    const seen: Array<{ url: string; token: string | null }> = [];
    // The guest's first token runs out once the session has started.
    let expired = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        const token = ((init.headers ?? {}) as Record<string, string>).authorization?.replace('Bearer ', '') ?? null;
        seen.push({ url, token });
        if (url.endsWith('/auth/guest')) return json(201, GUEST);
        if (url.endsWith('/auth/refresh')) return json(200, { accessToken: 'guest-acc-2', refreshToken: 'guest-ref-2' });
        if (expired && token === 'guest-acc') return json(401, { code: 'UNAUTHORIZED', message: 'token expired' });
        if (url.endsWith('/auth/oauth')) return json(201, { user: CLAIMED.user, tokens: { accessToken: 'acc', refreshToken: 'ref' } });
        // The account as it is now: the claimed one, once the sign-in has gone through.
        if (url.endsWith('/me') && token === 'acc') return json(200, { user: CLAIMED.user });
        return json(200, { user: GUEST.user });
      }),
    );
    const { result } = await startAsGuest([]);
    expired = true;
    await act(async () => {
      expect(await result.current.oauthSignIn('google', 'google-id-token')).toBeNull();
    });
    const at = (path: string) => seen.findIndex((s) => s.url.endsWith(path));
    expect(at('/auth/refresh')).toBeGreaterThan(-1);
    expect(at('/auth/refresh')).toBeLessThan(at('/auth/oauth'));
    expect(seen[at('/auth/oauth')]?.token).toBe('guest-acc-2');
    expect(result.current.isGuest).toBe(false);
  });

  it('asks for the first lesson after a sign-in with Google or Apple that made a new account, and not otherwise', async () => {
    let created = true;
    stubFetch((url) =>
      url.endsWith('/auth/oauth')
        ? json(created ? 201 : 200, { user: CLAIMED.user, tokens: { accessToken: 'acc', refreshToken: 'ref' }, created })
        : json(200, { user: CLAIMED.user }),
    );
    const { result } = renderHook(() => useAuth(), { wrapper: wrapperWith(new MemoryTokenStorage()) });
    await waitFor(() => expect(result.current.status).toBe('signedOut'));
    takeFirstLesson();
    await act(async () => {
      await result.current.oauthSignIn('google', 'google-id-token');
    });
    expect(takeFirstLesson()).toBe(true);
    created = false;
    await act(async () => {
      await result.current.oauthSignIn('google', 'google-id-token');
    });
    expect(takeFirstLesson()).toBe(false);
  });

  it('tells the account gate when the server refuses the guest something only an account may do', async () => {
    const calls = stubFetch((url) => {
      if (url.endsWith('/auth/guest')) return json(201, GUEST);
      if (url.endsWith('/users/u2/follow')) return json(403, { code: 'GUEST_ACCOUNT', message: 'guest accounts cannot do this' });
      return json(200, { user: GUEST.user });
    });
    const { result } = await startAsGuest(calls);
    const refusals: number[] = [];
    const stop = onGuestRefused(() => refusals.push(1));
    await act(async () => {
      const res = await result.current.client.post('/users/u2/follow');
      expect(res.ok).toBe(false);
    });
    stop();
    expect(refusals).toHaveLength(1);
  });
});
