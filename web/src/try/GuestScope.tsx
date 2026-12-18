import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AuthCard } from '../auth/AuthCard';
import { AgeStop } from '../auth/AgeStop';
import { ageStopRemembered } from '../auth/ageStopMemory';
import { AuthScope, useAuth, type AuthContextValue, type RegisterInput } from '../auth/AuthProvider';
import { arrivalHeld } from '../auth/arrival';
import { authErrorField } from '../auth/fieldProblem';
import { ErrorState } from '../components/states';
import { useI18n, useT } from '../i18n/I18nProvider';
import { ApiClient, describeError } from '../lib/api';
import { API_URL } from '../lib/config';
import { thisDeviceName } from '../lib/deviceName';
import type { ApiResult, AuthPayload, SessionUser } from '../lib/types';
import { browserTimeZone, guestStorage } from './guestSession';

type Phase =
  | { kind: 'checking' }
  | { kind: 'ready'; user: SessionUser }
  /** No guest here, and this page does not start one. */
  | { kind: 'none' }
  /** The server will not start another account from this device or network. */
  | { kind: 'refused' }
  | { kind: 'failed'; message: string };

/** The guest being started, shared, so a page drawn twice in quick succession waits on one request rather than making two. */
let starting: Promise<ApiResult<AuthPayload>> | null = null;

/**
 * The try area's session: a guest's (POST /auth/guest), held apart from the browser's own (try/guestSession.ts), under
 * which the lesson pages run unchanged. Inside it `useAuth` answers as the guest, signed in, and making an account
 * claims this one (POST /auth/claim), so the progress comes with it; the claimed session is then handed to the
 * browser's own and the account confirms its address like any sign-up.
 *
 * Someone already signed in goes to their own next lesson. A refusal on age remembered in this browser keeps the
 * explanation, and a claim refused on age ends the guest too, as on the phone: the child is not kept learning on an
 * account nobody may have. `start` says whether this page may begin a guest, which only the lesson does.
 */
export function GuestScope({ start, waiting, children }: { start: boolean; waiting: ReactNode; children: ReactNode }): React.JSX.Element {
  const outer = useAuth();
  const t = useT();
  const { locale } = useI18n();
  const [stopped] = useState(ageStopRemembered);
  const [phase, setPhase] = useState<Phase>({ kind: 'checking' });
  const [attempt, setAttempt] = useState(0);
  // Read when a request is made, so a change of language or wording is no reason to start again.
  const now = useRef({ t, locale });
  now.current = { t, locale };
  // A guest ended by the server mid-lesson starts afresh; one refused while first being checked is already doing so.
  const ready = useRef(false);
  ready.current = phase.kind === 'ready';

  const { setMaintenance } = outer;
  const client = useMemo(
    () =>
      new ApiClient(
        API_URL,
        guestStorage,
        () => {
          if (!ready.current) return;
          setPhase({ kind: 'checking' });
          setAttempt((n) => n + 1);
        },
        undefined,
        setMaintenance,
      ),
    [setMaintenance],
  );

  // The browser's own session is made afresh on each of its renders, so it is read when used.
  const adoptNow = useRef(outer.adopt);
  adoptNow.current = outer.adopt;
  const adopt = useCallback((payload: AuthPayload) => adoptNow.current(payload), []);
  /** A guest's /me, or the account it has become since (claimed in another tab), which the browser then takes over. */
  const settle = useCallback(
    (user: SessionUser): void => {
      const tokens = guestStorage.get();
      if (user.guest === false && tokens) {
        guestStorage.clear();
        adopt({ user, tokens });
        return;
      }
      setPhase({ kind: 'ready', user });
    },
    [adopt],
  );

  useEffect(() => {
    if (outer.status !== 'signedOut' || stopped) return;
    let live = true;
    void (async () => {
      if (guestStorage.get()) {
        const me = await client.get<{ user: SessionUser }>('/me');
        if (!live) return;
        if (me.ok) {
          settle(me.data.user);
          return;
        }
        // A refused session has been cleared by the client, and a new guest starts below; anything else may pass.
        if (me.error.kind !== 'unauthorized') {
          setPhase({ kind: 'failed', message: describeError(me.error, now.current.t) });
          return;
        }
      }
      if (!start) {
        setPhase({ kind: 'none' });
        return;
      }
      starting ??= client
        .post<AuthPayload>('/auth/guest', { deviceName: thisDeviceName(), locale: now.current.locale, timezone: browserTimeZone() })
        .finally(() => {
          starting = null;
        });
      const res = await starting;
      if (!live) return;
      if (!res.ok) {
        setPhase(res.error.code === 'SIGNUP_REJECTED' ? { kind: 'refused' } : { kind: 'failed', message: describeError(res.error, now.current.t) });
        return;
      }
      guestStorage.set(res.data.tokens);
      settle(res.data.user);
    })();
    return () => {
      live = false;
    };
  }, [outer.status, stopped, attempt, client, start, settle]);

  const user = phase.kind === 'ready' ? phase.user : null;
  const scope = useMemo<Partial<AuthContextValue>>(
    () => ({
      status: 'signedIn',
      user,
      client,
      unreachable: false,
      retryRestore: () => undefined,
      refreshUser: async () => {
        const me = await client.get<{ user: SessionUser }>('/me');
        if (me.ok) settle(me.data.user);
      },
      logout: async () => {
        void client.endSession();
        guestStorage.clear();
        setPhase({ kind: 'none' });
      },
      // Making an account here claims the guest's own, with everything learned on it.
      register: async (input: RegisterInput) => {
        // The generated name is kept by sending none, and sending it back could read as taken.
        const { username, ...rest } = input;
        const res = await client.post<{ user: SessionUser }>('/auth/claim', { ...rest, ...(username !== user?.username ? { username } : {}), acceptTerms: true });
        if (!res.ok) {
          if (res.error.code === 'UNDER_MINIMUM_AGE') {
            void client.endSession();
            guestStorage.clear();
          }
          return { message: describeError(res.error, now.current.t), code: res.error.code, field: authErrorField(res.error), details: res.error.details };
        }
        // The same session, now an account's: the browser keeps it as its own from here.
        const tokens = guestStorage.get();
        guestStorage.clear();
        if (tokens) adopt({ user: res.data.user, tokens });
        return null;
      },
    }),
    [user, client, settle, adopt],
  );

  if (outer.status === 'restoring') return <>{waiting}</>;
  // While a new account's page holds for Hevalo's hop (auth/arrival.ts), it stays; then it leaves by itself.
  if (outer.status === 'signedIn' && !arrivalHeld()) return <Navigate to="/app/learn/next" replace />;
  if (stopped) return <AgeStop accountClosed={stopped === 'closed'} />;
  if (phase.kind === 'none') return <Navigate to="/register" replace />;
  if (phase.kind === 'refused') return <TryRefused />;
  if (phase.kind === 'failed') {
    return (
      <div className="container try-problem">
        <ErrorState
          title={t('lesson.loadFailed')}
          message={phase.message}
          onRetry={() => {
            setPhase({ kind: 'checking' });
            setAttempt((n) => n + 1);
          }}
          back={{ to: '/', label: t('nav.home') }}
        />
      </div>
    );
  }
  if (phase.kind !== 'ready') return <>{waiting}</>;
  return <AuthScope value={scope}>{children}</AuthScope>;
}

/** No guest can start here now (too many from this device or network): an account, new or old, is the way in. */
function TryRefused(): React.JSX.Element {
  const t = useT();
  return (
    <div className="auth-wrap">
      <AuthCard status="idle" word="hello">
        <div className="auth-head" role="status">
          <h1>{t('try.refused.title')}</h1>
          <p>{t('try.refused.body')}</p>
        </div>
        <div className="try-refused-actions">
          <Link to="/register" className="btn btn-primary btn-block">
            {t('auth.register.title')}
          </Link>
          <Link to="/login" className="btn btn-secondary btn-block">
            {t('nav.login')}
          </Link>
        </div>
      </AuthCard>
    </div>
  );
}
