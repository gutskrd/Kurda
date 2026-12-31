import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiClient, createApiClient, describeError } from '../lib/api';
import { persistTokens } from '../lib/tokenStorage';
import { forgetAnswers, remember } from '../lib/apiMemory';
import { forgetDrafts } from '../letters/forgetDrafts';
import { thisDeviceName } from '../lib/deviceName';
import { showNotice } from '../lib/notice';
import { onReturn, pollWhileVisible } from '../lib/pollWhileVisible';
import type { ApiError, AuthPayload, SessionUser } from '../lib/types';
import { useT } from '../i18n/I18nProvider';
import type { MaintenanceNotice, SuspendedErrorDetails } from '@kurda/shared';
import { atMembershipEnd } from '@kurda/shared';
import { suspensionOf } from '../reports/restriction';
import { sameNotice } from '../maintenance/notice';
import { authErrorField, type AuthField } from './fieldProblem';
import { reportPlace } from './place';

type AuthStatus = 'restoring' | 'signedOut' | 'signedIn';

/** The failures that mean the server gave no answer about the session, as opposed to refusing it. */
const UNANSWERED: ReadonlySet<ApiError['kind']> = new Set(['network', 'server', 'rate_limited']);
/** How soon an unanswered session check is tried again, doubling up to the most. */
const RETRY_FIRST_MS = 4_000;
const RETRY_MAX_MS = 60_000;

interface RegisterInput {
  email: string;
  username: string;
  password: string;
  locale?: string;
  /** Asked on the form with no default; the server refuses under 13. */
  birthYear: number;
  birthMonth: number;
  /** The human check's one-use token (auth/useChallenge.tsx), when the site shows one. */
  captchaToken?: string;
}

/** Why a sign-in or sign-up was refused: the message, the server's code, and the field it concerns, if any. */
interface AuthRefusal {
  message: string;
  code?: string;
  field: AuthField | null;
  /** The refusal's details, such as the age a country sets for an account of one's own. */
  details?: unknown;
}

interface AuthContextValue {
  status: AuthStatus;
  user: SessionUser | null;
  client: ApiClient;
  /**
   * Resolves to the refusal, or null on success. The code lets a paused sign-in offer a new password; the field lets
   * the form show the problem there (auth/fieldProblem.ts).
   */
  login(email: string, password: string, remember: boolean, captchaToken?: string): Promise<AuthRefusal | null>;
  /** Resolves to the refusal, or null on success. The code matters because UNDER_MINIMUM_AGE replaces the form. */
  register(input: RegisterInput): Promise<AuthRefusal | null>;
  /** Resolves once Hevalo has the request; it answers alike whether or not the address has an account. */
  requestPasswordReset(email: string, captchaToken?: string): Promise<void>;
  logout(): Promise<void>;
  /** Re-fetches the profile, such as after editing it elsewhere. */
  refreshUser(): Promise<void>;
  /**
   * True while a saved session cannot be checked because Hevalo cannot be reached: it is kept, not signed out, and
   * checked again by itself, at once when the connection returns, or now with `retryRestore`.
   */
  unreachable: boolean;
  retryRestore(): void;
  /**
   * Set when the account is suspended, at sign-in or mid-session, with the reasons and appeal token; the suspension
   * screen (reports/SuspensionGate.tsx) replaces the app until dismissed.
   */
  suspension: SuspendedErrorDetails | null;
  dismissSuspension(): void;
  /**
   * Set while Hevalo is offline, with the admin's notice, by any request that finds out (lib/api.ts). The offline
   * screen (maintenance/MaintenanceGate.tsx) replaces the app, updates it, and clears it when Hevalo is back.
   */
  maintenance: MaintenanceNotice | null;
  setMaintenance(notice: MaintenanceNotice | null): void;
  /** Takes over a session begun elsewhere, a guest's once claimed (try/GuestScope.tsx), as this browser's own. */
  adopt(payload: AuthPayload): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const t = useT();
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [suspension, setSuspension] = useState<SuspendedErrorDetails | null>(null);
  const [maintenance, setMaintenanceState] = useState<MaintenanceNotice | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The same, synchronously, for requests still running when they find out.
  const offline = useRef(false);
  const setMaintenance = useCallback((notice: MaintenanceNotice | null) => {
    offline.current = notice !== null;
    setMaintenanceState((was) => (sameNotice(was, notice) ? was : notice));
  }, []);

  // Build the client once. onLogout fires when a refresh fails mid-session, onSuspended when that failure is a
  // suspension, and onMaintenance when Hevalo goes offline. Signing out also drops the remembered answers.
  const { client, storage } = useMemo(
    () =>
      createApiClient(
        () => {
          forgetAnswers();
          setUser(null);
          setStatus('signedOut');
        },
        (details) => {
          forgetAnswers();
          setUser(null);
          setStatus('signedOut');
          setSuspension(details);
        },
        setMaintenance,
        // A refusal can arrive before /me is read again, so the account shows as held from then on.
        () => setUser((u) => (u && !u.accountHold ? { ...u, accountHold: { reason: 'possible_return', since: new Date().toISOString() } } : u)),
      ),
    [setMaintenance],
  );

  // Restore the session on load by verifying any tokens against /me. While Hevalo is offline there is no answer, so
  // the check waits until it is back.
  useEffect(() => {
    if (status !== 'restoring' || maintenance) return;
    let cancelled = false;
    void (async () => {
      if (!storage.get()) {
        if (!cancelled) setStatus('signedOut');
        return;
      }
      const me = await client.get<{ user: SessionUser }>('/me');
      if (cancelled) return;
      if (me.ok) {
        // Kept as the account's own answer, so a screen asking for /me straight after draws at once (lib/apiMemory.ts).
        if (me.data.user?.id) remember(me.data.user.id, '/me', me.data);
        setUnreachable(false);
        setUser(me.data.user);
        setStatus('signedIn');
      } else if (offline.current) {
        // Hevalo is offline: the maintenance screen says so, and the check waits for it.
      } else if (UNANSWERED.has(me.error.kind) && storage.get()) {
        // No answer is not a refusal: the session is kept rather than shown as signed out, and checked again.
        setUnreachable(true);
      } else {
        setUnreachable(false);
        setStatus('signedOut');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, storage, status, maintenance, attempt]);

  // An unanswered check is tried again: soon, then less often, and at once when the browser says it is back online.
  // It listens from the same commit that shows the notice, so a connection that returns at that moment is not missed.
  useLayoutEffect(() => {
    if (!unreachable || status !== 'restoring') return;
    const again = (): void => setAttempt((n) => n + 1);
    const timer = window.setTimeout(again, Math.min(RETRY_MAX_MS, RETRY_FIRST_MS * 2 ** Math.min(attempt, 4)));
    window.addEventListener('online', again);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', again);
    };
  }, [unreachable, status, attempt]);

  // Presence heartbeat while signed in and the tab is in view: at once, then every two minutes, well inside the
  // server's five-minute online window (social/presence.ts). Coming back to the tab beats at once.
  useEffect(() => {
    if (status !== 'signedIn') return;
    const ping = (): void => {
      void client.post('/me/heartbeat');
    };
    ping();
    return pollWhileVisible(ping, 120_000);
  }, [status, client]);

  // A tab left open reads the account again as membership ends.
  const premiumUntil = user?.premiumUntil ?? null;
  useEffect(() => {
    if (status !== 'signedIn') return;
    return atMembershipEnd(premiumUntil, () => {
      void client.get<{ user: SessionUser }>('/me').then((me) => {
        if (me.ok) setUser(me.data.user);
      });
    });
  }, [status, premiumUntil, client]);

  // Where a country rule names states, the account's state comes from the website's edge: asked on signing in, and
  // again when the tab comes back after an hour away, since a trip can cross a state line (auth/place.ts).
  const placeUser = useRef(user);
  placeUser.current = user;
  const placeCountry = user?.here?.country ?? null;
  useEffect(() => {
    if (status !== 'signedIn' || !placeCountry) return;
    let live = true;
    const check = (): void => {
      const current = placeUser.current;
      if (!current) return;
      void reportPlace(client, current).then((next) => {
        if (live && next) setUser(next);
      });
    };
    check();
    const stop = onReturn(check, 3_600_000);
    return () => {
      live = false;
      stop();
    };
  }, [status, placeCountry, client]);

  const applyAuth = (payload: AuthPayload, remember: boolean): void => {
    // Whoever signs in, nothing remembered from before is theirs to see.
    forgetAnswers();
    persistTokens(payload.tokens, remember);
    setUser(payload.user);
    setStatus('signedIn');
  };

  const value: AuthContextValue = {
    status,
    user,
    client,
    login: async (email, password, remember, captchaToken) => {
      // The device name is what Settings lists this session under. Without "remember", the server keeps the session
      // for a day rather than a month, as this browser forgets it when the window closes.
      const res = await client.post<AuthPayload>('/auth/login', {
        email,
        password,
        deviceName: thisDeviceName(),
        remember,
        ...(captchaToken ? { captchaToken } : {}),
      });
      if (!res.ok) {
        // A suspended account gets the suspension screen, not a message under the form.
        const suspended = suspensionOf(res.error);
        if (suspended) setSuspension(suspended);
        return { message: describeError(res.error, t), code: res.error.code, field: authErrorField(res.error) };
      }
      setSuspension(null);
      applyAuth(res.data, remember);
      // Signing in kept an account that was set to be deleted; they should know it is safe.
      if (res.data.restored) showNotice(t('auth.restored'));
      return null;
    },
    register: async (input) => {
      const res = await client.post<AuthPayload>('/auth/register', { ...input, deviceName: thisDeviceName(), acceptTerms: true });
      if (!res.ok) return { message: describeError(res.error, t), code: res.error.code, field: authErrorField(res.error), details: res.error.details };
      applyAuth(res.data, true);
      return null;
    },
    requestPasswordReset: async (email, captchaToken) => {
      await client.post('/auth/request-password-reset', { email, ...(captchaToken ? { captchaToken } : {}) });
    },
    logout: async () => {
      // End the session on the server too. Not awaited: the token is read before this returns, and signing out must
      // not wait on a slow network.
      void client.endSession();
      storage.clear();
      // Nothing this account loaded or was writing stays behind for the next person.
      forgetAnswers();
      forgetDrafts();
      setUser(null);
      setStatus('signedOut');
    },
    unreachable,
    retryRestore: () => setAttempt((n) => n + 1),
    refreshUser: async () => {
      const me = await client.get<{ user: SessionUser }>('/me');
      if (me.ok) setUser(me.data.user);
    },
    suspension,
    dismissSuspension: () => setSuspension(null),
    maintenance,
    setMaintenance,
    adopt: (payload) => {
      setSuspension(null);
      applyAuth(payload, true);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * A part of the site that runs on another session than the browser's own: the try area's guest (try/GuestScope.tsx).
 * What is given replaces the same fields of the session around it, and everything else is that session's.
 */
export function AuthScope({ value, children }: { value: Partial<AuthContextValue>; children: ReactNode }): React.JSX.Element {
  const outer = useAuth();
  return <AuthContext.Provider value={{ ...outer, ...value }}>{children}</AuthContext.Provider>;
}

export type { AuthContextValue, AuthRefusal, RegisterInput };

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

/** The signed-in user, or null outside the provider, for small parts that also render on their own (reports/SendError). */
export function useSessionUser(): SessionUser | null {
  return useContext(AuthContext)?.user ?? null;
}
