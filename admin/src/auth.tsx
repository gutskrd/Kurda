import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { deviceNameFrom } from '@kurda/shared';
import { API_BASE, api, endSession, getRefreshToken, setToken, getToken } from './api';
import { forgetSessionKey, makeSessionKey, signProof } from './sessionKey';

interface Me {
  id: string;
  username: string;
  roles: string[];
}
interface AuthState {
  me: Me | null;
  /** Reads who is signed in, once; it throws when it cannot, for the sign-in to show with a way to try again. */
  loadMe: () => Promise<void>;
  /** `captchaToken` is the human check's one-use token (challenge.tsx), when this build shows the check. */
  login: (email: string, password: string, remember?: boolean, captchaToken?: string) => Promise<void>;
  /** Sign in with a passkey's answer to /admin/auth/passkey/options; the passkey also passes the second step. */
  loginWithPasskey: (answer: Record<string, unknown>, remember?: boolean) => Promise<void>;
  logout: () => void;
}

interface Opened {
  tokens: { accessToken: string; refreshToken: string; keyThumbprint?: string | null };
}

/** Opens a console session bound to a new key of this browser's, or to none where the browser or the API cannot. */
async function openSession(path: string, body: Record<string, unknown>, remember: boolean): Promise<void> {
  const key = await makeSessionKey();
  const proof = key && (await signProof(key, 'POST', `${API_BASE}${path}`));
  try {
    const { tokens } = await api<Opened>(path, { method: 'POST', body: { ...body, deviceName: consoleName(), remember, ...(proof ? { proof } : {}) } });
    const bound = key !== null && tokens.keyThumbprint === key;
    if (key && !bound) forgetSessionKey(key);
    setToken(tokens.accessToken, remember, tokens.refreshToken, bound ? key : null);
  } catch (err) {
    if (key) forgetSessionKey(key);
    throw err;
  }
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [me, setMe] = useState<Me | null>(null);
  // The read in flight or done, shared by everyone who asks; a failed one is dropped so the next ask tries again.
  const reading = useRef<Promise<void> | null>(null);

  const loadMe = useCallback((): Promise<void> => {
    if (reading.current) return reading.current;
    const read = api<{ user: Me }>('/me').then(
      (res) => setMe(res.user),
      (err: unknown) => {
        if (reading.current === read) reading.current = null;
        throw err;
      },
    );
    reading.current = read;
    return read;
  }, []);

  // The token survives a reload but `me` does not, so it is read again; a failure is shown by the sign-in's session
  // check, which waits for this read before the console opens.
  useEffect(() => {
    if (getToken()) loadMe().catch(() => undefined);
  }, [loadMe]);

  async function login(email: string, password: string, remember = true, captchaToken?: string): Promise<void> {
    await openSession('/admin/auth/login', { email, password, ...(captchaToken ? { captchaToken } : {}) }, remember);
    // The login payload omits roles — fetch the full profile so role-based UI works.
    reading.current = null;
    await loadMe();
  }

  async function loginWithPasskey(answer: Record<string, unknown>, remember = true): Promise<void> {
    await openSession('/admin/auth/passkey', { answer }, remember);
    reading.current = null;
    await loadMe();
  }

  function logout(): void {
    // Best effort, before the tokens go: the session and its 2FA end on the server too. A session with no refresh
    // token can only end its 2FA.
    const refresh = getRefreshToken();
    if (refresh) void endSession(refresh);
    else void api('/admin/session/end', { method: 'POST' }).catch(() => undefined);
    setToken(null);
    reading.current = null;
    setMe(null);
  }

  return <AuthContext.Provider value={{ me, loadMe, login, loginWithPasskey, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

/** "Admin console · Chrome on Mac": the name this browser's session is listed under where the person is signed in. */
export function consoleName(): string {
  const browser = typeof navigator === 'undefined' ? null : deviceNameFrom(navigator.userAgent ?? '', navigator.maxTouchPoints ?? 0);
  return browser ? `Admin console · ${browser}` : 'Admin console';
}

/** Whether we currently hold a token (persisted across reloads). */
export function hasSession(): boolean {
  return getToken() !== null;
}
