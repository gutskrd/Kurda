import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { ApiClient } from '../api/client';
import { sessionOf } from '../api/accessToken';
import { firstQuestionsFor, rememberSessionKind, rememberedSessionKind, sessionKindOf } from '../api/firstQuestions';
import { readOpening } from '../api/opening';
import { useHeartbeat } from './useHeartbeat';
import { usePlaceReport } from './place';
import { deviceTimeZone, useTimeZoneSync } from './timeZone';
import { defaultApiBaseUrl } from '../api/env';
import type { ApiError, TokenStorage } from '../api/types';
import { describeError, describeErrorOr, isMaintenance, isUpdateRequired } from '../api/errors';
import { useAccountLocale, type SavedAccountLocale } from '../i18n/accountLocale';
import { useI18n } from '../i18n/I18nContext';
import type { Locale } from '../i18n/translations';
import { createDeviceIdStore, createPendingLogouts, createTokenStorage } from './storage';
import { loadDeviceId } from './deviceId';
import { deviceName } from './deviceName';
import type { AgeStopKind } from './birthMonth';
import { atMembershipEnd } from '@kurda/shared';
import type { AccountHold, HereView, LessonLang, LogoTime, RoadView, SignupRefusal, SupervisionState, SuspendedErrorDetails } from '@kurda/shared';
import { suspendedDetails } from '../reports/suspension';
import { onMaintenanceOver, showMaintenance } from '../maintenance/maintenance';
import { appVersionTag } from '../feedback/appInfo';
import { noteAppUpdate, onUpdateLifted } from '../update/appUpdate';
import { notifyGuestRefused } from './guestRefused';
import { dropAllVoices } from '../chat/voice/files';
import { onArrival } from '../push/arrival';
import { unregisterThisDevice } from '../push/thisDevice';
import { lookUpFirstLesson, openFirstLessonNext } from '../learn/firstLesson';
import { noteParentalRefusal } from '../parental/refusals';
import { forgetAccount, keepAccount, keptAccount } from './keptAccount';
import { noteReach, reachedAgain } from '../net/backOnline';
import { setLastWayIn } from './lastWayIn';
import { asBefore } from '../api/asBefore';
import { forgetCodeSent, noteCodeSent } from './codeSent';
import { noteLogoTimes } from '../theme/dayLogo';
import { showNotice } from '../theme/notice';
import { useNewest } from '../theme/useNewest';
import { ageStopLineRemembered, ageStopRemembered, PLAIN_AGE_LINE, rememberAgeStop } from './ageStop';
import { accountChanged } from './accountReset';

export interface SessionUser {
  /** When the logo wears another face (theme/dayLogo.ts); absent right after signing in, until `/me` answers. */
  logo?: LogoTime[];
  id: string;
  email: string;
  username: string;
  displayName: string | null;
  /** Their own picture, for the profile tab. `/me` returns it, so the session already holds it. */
  profilePhotoUrl: string | null;
  /** The avatar everyone sees: their photo, their chosen avatar or the default deer (/me only). */
  avatarUrl?: string | null;
  /** Whether the user has confirmed their email address. */
  emailVerified: boolean;
  /**
   * No birth month on record (a Google or Apple sign-up, or an older account): the app asks once before anything else.
   * Absent on older responses, which reads as nothing to ask.
   */
  birthDateRequired?: boolean;
  /** 13–17 today, as the server works it out (/me only). */
  minor?: boolean;
  /** Takes part in the weekly leagues (/me only). */
  leaguesEnabled?: boolean;
  /** Keeps the day's row on Home (/me only); absent on an older server, which reads as shown. */
  homeToday?: boolean;
  /** Whether people ask before they follow this account; absent on an older server. */
  privateAccount?: boolean;
  /**
   * A guest: an account made by "Try Hevalo first" with a generated username and no email, which learns like anyone but
   * is refused the social, public and purchasable routes until claimed (POST /auth/claim). Absent on an older server,
   * which reads as a full account.
   */
  guest?: boolean;
  /** The account's language, which emails and notifications use (i18n/accountLocale.ts); absent on an older server. */
  locale?: string;
  /** The IANA zone the server counts this account's days in (auth/timeZone.ts); absent on an older server. */
  timezone?: string;
  /** Set while a person checks the account before it may post or message (/me only); null or absent for nearly everyone. */
  accountHold?: AccountHold | null;
  /** A supervised teen's limits and where they stand today (/me only); null or absent for everyone else (parental/). */
  supervision?: SupervisionState | null;
  /** 'child' for a child's profile made by a parent (family/), which the app opens in child mode; absent for everyone else. */
  kind?: 'person' | 'child';
  /** Known to be 18 or over (/me only): not a guest or a child's profile, with a birth month that says so. Absent means no. */
  knownAdult?: boolean;
  /** The lesson language chosen in Settings, null to follow the app's language (/me only). */
  lessonLocale?: LessonLang | null;
  /**
   * The language lessons explain Kurmancî in (/me only): null for an account in Kurmancî with none chosen, which the app
   * asks about before the first lesson (lesson/LessonLanguage.tsx); absent on an older server.
   */
  lessonLang?: LessonLang | null;
  /** When Hevalo+ ends for this account, by its own subscription, its family's plan or the team's gift (/me only). */
  premiumUntil?: string | null;
  /** A member by the server's clock when /me was read (/me only); absent on an older server. */
  premium?: boolean;
  /**
   * A child's parent, whether this phone is the parent's own (a profile switch, which the family PIN gives back), and
   * whether learning reminders are allowed (/me only, for a child).
   */
  child?: { parentName: string; returnable: boolean; remindersAllowed: boolean } | null;
  /** The road the learner built and sealed (road/), null before they have one (/me only); absent until /me is read. */
  road?: RoadView | null;
  /** The Terms or the Privacy Policy changed since the member last agreed (/me only; legal/ReconsentPrompt). */
  needsReconsent?: boolean;
  /** Where the account is used from and what that country asks of it (/me only; parental/supervision.tsx useClosedHere). */
  here?: HereView;
}

/** A failed request, with the server's code when it sent one. */
export interface AuthFailure {
  message: string;
  code?: string;
  /** The refusal's details, for the few that carry what to say (an age line from UNDER_MINIMUM_AGE). */
  details?: unknown;
}

export type AuthStatus = 'restoring' | 'signedOut' | 'signedIn';

/**
 * What asking to delete the account came to. A full account is kept for `graceDays` (from DELETE /me), and signing in
 * again before then keeps it; a guest is closed at once, so its `graceDays` is 0.
 */
export type AccountDeletion = { ok: true; graceDays: number } | { ok: false; message: string };

/** What Sign in with Apple gives the app besides the identity token. */
export interface AppleSignInExtras {
  authorizationCode?: string | null;
  /** Given and family name, joined; Apple shares it on the first sign-in only. */
  fullName?: string | null;
}

/** What a guest fills in to make the account their own: the register form's fields, as POST /auth/claim takes them. */
export interface ClaimInput {
  email: string;
  password: string;
  /** A chosen username; left out, the generated one stays. */
  username?: string;
  locale?: Locale;
  birthYear: number;
  birthMonth: number;
  /** The human check's pass (auth/challenge), when the check ran. */
  captchaToken?: string;
}

interface AuthContextValue {
  status: AuthStatus;
  user: SessionUser | null;
  /**
   * Signed in from the account this phone kept, as Hevalo could not be reached, or was slow to answer, when the app
   * opened (auth/keptAccount.ts); false once /me has answered.
   */
  fromPhone: boolean;
  /** The launch asked Hevalo who is signed in and had no answer, and is asking again: the launch screen says so. */
  reaching: boolean;
  /**
   * Signed in as a guest (`user.guest`). A guest is `signedIn` like anyone; places that need an account ask through the
   * account gate (auth/AccountGate).
   */
  isGuest: boolean;
  /** Signed in as a child's profile (`user.kind`): the app shows only what a child may use (family/ChildRoot). */
  isChild: boolean;
  client: ApiClient;
  /** API origin, used to derive the realtime WebSocket URL. */
  baseUrl: string;
  /**
   * Resolves to the failure, or null on success. The code rides along so the form can offer the matching way on (Reset
   * password after CAPTCHA_REQUIRED or LOCKED). `captchaToken` is the human check's pass, sent once the server asked.
   */
  login(email: string, password: string, captchaToken?: string): Promise<AuthFailure | null>;
  /**
   * Resolves to the failure, or null on success. The code rides along because UNDER_MINIMUM_AGE replaces the form with
   * an explanation.
   */
  register(input: {
    email: string;
    username: string;
    password: string;
    /**
     * The language the account is created in. It is stored on the user and decides the language of the confirmation
     * email.
     */
    locale?: Locale;
    /** Asked on the form with no default; the server refuses under 13. */
    birthYear: number;
    birthMonth: number;
    /** The human check's pass (auth/challenge), when the check ran. */
    captchaToken?: string;
  }): Promise<AuthFailure | null>;
  /**
   * Start as a guest (POST /auth/guest): a session for an account with a generated name, so somebody can try the
   * lessons before giving an email address. Applied like a sign-in; resolves to the failure, or null on success.
   */
  continueAsGuest(): Promise<AuthFailure | null>;
  /**
   * Make the guest account a full one (POST /auth/claim): the same account and progress, now with an email, password
   * and birth month. The server answers with the user (`guest` false, `emailVerified` false, a code on its way) and the
   * verify-email gate takes over. The tokens stay. Resolves to the failure, with its code, as `register` does.
   */
  claimAccount(input: ClaimInput): Promise<AuthFailure | null>;
  /** Re-read the signed-in account (after answering the birth month question). */
  refreshUser(): Promise<void>;
  /** The road the server has just sealed (PUT /me/road), kept on the session so Learn and Home show it at once. */
  keepRoad(road: RoadView): void;
  /**
   * Set when an answer stopped at age, and again on opening the app while this phone remembers it (auth/ageStop.ts), so
   * the explanation stays rather than inviting a different year. 'closed' also signs out, since the server has just
   * closed the account.
   */
  ageStop: AgeStopKind | null;
  /** The age the stop was at: 13 in most places, more where a country asks it (shared/src/country-rules.ts). */
  ageStopLine: SignupRefusal;
  stopForAge(kind: AgeStopKind, line?: SignupRefusal): Promise<void>;
  /**
   * Set when a sign-in or refresh was refused because the account is suspended or banned (403 ACCOUNT_SUSPENDED): the
   * reasons and the appeal token, for the suspension screen. Signed out meanwhile.
   */
  suspension: SuspendedErrorDetails | null;
  /** Whose session ended without anybody here signing out (too long away, or ended from another device), so the way in says so. */
  ended: 'account' | 'guest' | null;
  /** Leave the suspension screen for the sign-in form. */
  clearSuspension(): void;
  /**
   * Sign in (or create an account) with a provider identity token from the native flow, which the server verifies (POST
   * /auth/oauth) and answers with a session, stored as for email login. Resolves to an error message, or null on
   * success.
   *
   * For Apple, `apple` carries the one-time authorization code (exchanged by the server for the token it revokes when
   * the account is deleted) and the name the person shared, which Apple gives on the first sign-in only.
   */
  oauthSignIn(provider: 'apple' | 'google', idToken: string, apple?: AppleSignInExtras): Promise<string | null>;
  /**
   * Submit the 6-digit email code. On success the user is marked verified, lifting the verification gate. Resolves to
   * an error message, or null on success.
   */
  verifyEmailCode(code: string): Promise<string | null>;
  /** Ask the server to email a fresh verification code. */
  resendVerificationCode(): Promise<string | null>;
  /**
   * Correct the address of a sign-up that has not confirmed it yet; the server sends the code there and the old one
   * stops working. Resolves to what went wrong, or null once a code is on its way.
   */
  changePendingEmail(email: string): Promise<string | null>;
  /**
   * Ask for a reset link. The server answers the same whether or not the address has an account, so the only failures
   * are no answer at all (offline, a fault, too many requests). Resolves to that failure in words, or null. Without the
   * human check's pass, once the server asks for one, no email is sent although the answer looks the same.
   */
  requestPasswordReset(email: string, captchaToken?: string): Promise<string | null>;
  logout(): Promise<void>;
  /**
   * A child's own phone, with the eight digits their parent showed (POST /auth/child/pair): a session for the child, bound
   * to this phone. Resolves to the failure, or null on success.
   */
  childSignIn(code: string): Promise<AuthFailure | null>;
  /**
   * The parent hands this phone to a child (POST /me/family/children/:id/switch): the parent's session here ends and the
   * child's begins, until the family PIN gives it back. Resolves to the failure, or null on success.
   */
  switchToChild(childId: string): Promise<AuthFailure | null>;
  /** The phone back to the parent with the family PIN (POST /auth/child/return). Resolves to the failure, or null. */
  returnToParent(pin: string): Promise<AuthFailure | null>;
  /**
   * Start account deletion: schedules a grace-period delete server-side (DELETE /me) and signs out locally; signing in
   * before it elapses cancels it. Resolves to the grace period, or to why it failed.
   */
  deleteAccount(): Promise<AccountDeletion>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** A restore that could not reach Hevalo is asked again this long after, doubling each time up to the longest wait. */
const RESTORE_RETRY_MS = 2000;
const RESTORE_RETRY_MAX_MS = 30_000;

/**
 * With no answer after this long, the app opens on the account this phone kept, and takes the answer when it comes. Where
 * Home was kept too, it opens on both at once.
 */
const OPEN_ANYWAY_MS = 2500;

/** The network, or Hevalo itself, did not answer: nothing was said about the session. */
function unreachable(error: ApiError): boolean {
  return error.kind === 'network' || error.kind === 'server' || error.kind === 'rate_limited';
}

/**
 * Calls `again` once: when the phone comes back online, when the app returns to the front, or after `waitMs`, whichever
 * is first. Returns the way to stop waiting.
 */
function whenReachable(again: () => void, waitMs: number): () => void {
  let done = false;
  let wasOffline = false;
  const once = (): void => {
    if (done) return;
    done = true;
    stop();
    again();
  };
  const timer = setTimeout(once, waitMs);
  // Told the state at once and on every change: only offline to online is a reason to ask now.
  const net = NetInfo.addEventListener((state) => {
    if (state.isConnected === false) wasOffline = true;
    else if (state.isConnected === true && wasOffline) once();
  });
  const front = AppState.addEventListener('change', (state) => {
    if (state === 'active') once();
  });
  function stop(): void {
    clearTimeout(timer);
    net();
    front.remove();
  }
  return () => {
    done = true;
    stop();
  };
}

interface AuthPayload {
  user: SessionUser;
  tokens: { accessToken: string; refreshToken: string };
  /** Signing in cancelled a deletion still in its grace period. */
  restored?: true;
}

export function AuthProvider({
  children,
  storage: storageProp,
  baseUrl: baseUrlProp,
}: {
  children: ReactNode;
  storage?: TokenStorage;
  baseUrl?: string;
}) {
  // Storage and baseUrl are fixed for the provider's lifetime: a default parameter would make a new storage each
  // render, recreating the client and re-running the restore effect in a loop.
  const [storage] = useState<TokenStorage>(() => storageProp ?? createTokenStorage());
  // Sign-outs made offline wait here and go once Hevalo can hear them; tests that bring their own storage keep none.
  const [pendingLogouts] = useState(() => (storageProp ? undefined : createPendingLogouts()));
  // Trailing slashes are stripped because every consumer joins `${baseUrl}${path}` with absolute paths; a doubled slash
  // would 404 every request.
  const [baseUrl] = useState<string>(
    () => (baseUrlProp ?? process.env.EXPO_PUBLIC_API_URL ?? defaultApiBaseUrl()).replace(/\/+$/, ''),
  );
  // Read once as the app starts, then held in memory for every request (auth/deviceId.ts).
  const [deviceStore] = useState(() => {
    const store = createDeviceIdStore();
    void loadDeviceId(store);
    return store;
  });
  // What the list of signed-in devices calls this one; the same for the life of the app.
  const [device] = useState(() => {
    const name = deviceName();
    return name ? { deviceName: name } : {};
  });
  // The zone a new account counts its days in (auth/timeZone.ts); read when sent, since a phone travels.
  const zone = (): { timezone?: string } => {
    const timezone = deviceTimeZone();
    return timezone ? { timezone } : {};
  };

  const { t, locale } = useI18n();
  const readsIn = useRef(locale);
  useNewest(readsIn, locale);
  const [status, setStatus] = useState<AuthStatus>('restoring');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ended, setEnded] = useState<'account' | 'guest' | null>(null);
  // A guest has nothing to sign in with again, so the end of their session is not put to them as something to repair.
  const wasGuest = useRef(false);
  // Whose account the app shows. A change empties what screens kept for the one before, before the next one draws.
  const shownId = useRef<string | null>(null);
  // The session the app opens with is nobody new, so what the phone kept for them stays.
  const showUser = useCallback((next: SessionUser | null, opening = false) => {
    const id = next?.id ?? null;
    if (id !== shownId.current) {
      const nobodyNew = opening && shownId.current === null;
      shownId.current = id;
      if (!nobodyNew) accountChanged();
    }
    if (next) {
      wasGuest.current = next.guest === true;
      setEnded(null);
    }
    // Read again and the same, the account is no news to the pages that show something of it.
    setUser((was) => asBefore(was, next));
    noteLogoTimes(next?.logo);
  }, []);
  const [fromPhone, setFromPhone] = useState(false);
  const [ageStop, setAgeStop] = useState<AgeStopKind | null>(null);
  const [ageStopLine, setAgeStopLine] = useState<SignupRefusal>(PLAIN_AGE_LINE);
  const [suspension, setSuspension] = useState<SuspendedErrorDetails | null>(null);
  // A restore asked again once Hevalo or the network is back.
  const [restoreRound, setRestoreRound] = useState(0);
  // How many restores in a row could not reach Hevalo, so each waits a little longer than the last.
  const unreached = useRef(0);
  const [reaching, setReaching] = useState(false);

  const client = useMemo(
    () =>
      new ApiClient({
        baseUrl,
        storage,
        pendingLogouts,
        onLogout: () => {
          showUser(null);
          setStatus('signedOut');
        },
        onSuspended: setSuspension,
        onEnded: () => setEnded(wasGuest.current ? 'guest' : 'account'),
        // Hevalo offline for a while: the notice over the app, and the session kept.
        onMaintenance: showMaintenance,
        // This app too old to be used: the update screen over the app, and the session kept (update/).
        appVersion: appVersionTag(Platform.OS),
        onUpdateRequired: noteAppUpdate,
        // A guest refused something only an account may do: the offer to make one (auth/AccountGate).
        onGuestRefused: notifyGuestRefused,
        // A refusal can come before /me is read again, so the account shows as held from then on (reports/HeldNotice).
        onHeld: () => setUser((u) => (u && !u.accountHold ? { ...u, accountHold: { reason: 'possible_return', since: new Date().toISOString() } } : u)),
        // A parent's switch or pause met at a write: the teen's limits are read again (parental/supervision.tsx).
        onParental: noteParentalRefusal,
        onReach: noteReach,
        online: async () => (await NetInfo.fetch()).isConnected !== false,
        deviceId: () => loadDeviceId(deviceStore),
      }),
    [baseUrl, storage, pendingLogouts, deviceStore, showUser],
  );

  // A sign-out made offline is sent as the app starts and whenever the phone comes back online, so its session and
  // pushes end on the server too.
  useEffect(() => {
    void client.sendPendingLogouts();
    let offline = false;
    return NetInfo.addEventListener((state) => {
      if (state.isConnected === false) offline = true;
      else if (state.isConnected === true && offline) {
        offline = false;
        void client.sendPendingLogouts();
      }
    });
  }, [client]);

  // A guest has no friends to be seen online by, and a child is seen by nobody, so no presence beat is sent for either.
  useHeartbeat(client, status === 'signedIn' && user?.guest !== true && user?.kind !== 'child');

  // The next launch asks only what this kind of session may read (api/firstQuestions.ts).
  const userId = user?.id;
  const sessionKind = user && status === 'signedIn' && !fromPhone ? sessionKindOf(user) : null;
  useEffect(() => {
    if (userId && sessionKind) void rememberSessionKind(userId, sessionKind);
  }, [userId, sessionKind]);

  // The account's days are the learner's own: its time zone follows the device's (auth/timeZone.ts).
  const zoneTaken = useCallback((timezone: string) => setUser((u) => (u ? { ...u, timezone } : u)), []);
  useTimeZoneSync(client, user?.timezone, status === 'signedIn', zoneTaken);
  // And its language follows the one chosen on the phone, while a profile switch brings the incoming one's
  // (i18n/accountLocale.ts).
  // The server's answer brings the explanation language along, since it follows the account's language unless chosen.
  const localeTaken = useCallback((saved: SavedAccountLocale) => setUser((u) => (u ? { ...u, ...saved } : u)), []);
  useAccountLocale(client, user?.id, user?.locale, status === 'signedIn', localeTaken);
  // Where a country rule names states, which one the phone is in (auth/place.ts).
  usePlaceReport(client, status === 'signedIn', user, showUser);

  useEffect(() => {
    let cancelled = false;
    let stopWaiting: (() => void) | null = null;
    let slow: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      // A stop on age remembered on this phone comes back in place of the way in (auth/ageStop.ts).
      const [tokens, stopped, line, kind, arrival] = await Promise.all([storage.get(), ageStopRemembered(), ageStopLineRemembered(), rememberedSessionKind(), onArrival()]);
      if (shownId.current === null) wasGuest.current = kind?.kind === 'guest';
      if (stopped && !cancelled) {
        setAgeStop(stopped);
        setAgeStopLine(line);
      }
      if (!tokens) {
        if (!cancelled) setStatus('signedOut');
        return;
      }
      let answered = false;
      const session = sessionOf(tokens.accessToken);
      const openKept = async (atOnce = false): Promise<void> => {
        const kept = shownId.current === null ? await keptAccount(session) : null;
        if (!kept || cancelled || answered) return;
        // How much of today a supervised teen has left is for Hevalo to say, where it answers in time.
        if (atOnce && kept.supervision) {
          slow = setTimeout(() => void openKept(), OPEN_ANYWAY_MS);
          return;
        }
        showUser(kept, true);
        setFromPhone(true);
        setStatus('signedIn');
      };
      // The session check goes out with the first screen's questions rather than before them (api/firstQuestions.ts).
      const asking = client.open<{ user: SessionUser }>('/me', (access) => firstQuestionsFor(access, kind, readsIn.current, arrival));
      // Where Home has what it needs to open on (api/opening.ts), nothing is waited for.
      const atOnce = await readOpening(session);
      slow = setTimeout(() => void openKept(atOnce), atOnce ? 0 : OPEN_ANYWAY_MS);
      const me = await asking;
      clearTimeout(slow);
      if (cancelled) return;
      setReaching(!me.ok && unreachable(me.error));
      if (me.ok) {
        answered = true;
        const waited = unreached.current > 0;
        unreached.current = 0;
        showUser(me.data.user, true);
        setFromPhone(false);
        setStatus('signedIn');
        // The pages opened meanwhile found nobody to answer them either.
        if (waited) reachedAgain();
      } else if (isUpdateRequired(me.error)) {
        // An app too old to be used, not a failed session: it waits under the update screen, restored if that is lifted.
        stopWaiting = onUpdateLifted(() => setRestoreRound((n) => n + 1));
      } else if (isMaintenance(me.error)) {
        // Hevalo is offline, not the session: it waits under the notice and is restored once Hevalo is back.
        stopWaiting = onMaintenanceOver(() => setRestoreRound((n) => n + 1));
      } else if (unreachable(me.error) && (await storage.get())) {
        // No network, or a server slow to wake, is not a failed session either: it waits on the launch screen and is
        // asked again as soon as it may answer, so a tapped notification is still followed once in.
        const wait = Math.min(RESTORE_RETRY_MAX_MS, RESTORE_RETRY_MS * 2 ** unreached.current);
        unreached.current += 1;
        // The app opens meanwhile on the account it kept, with what the phone knows and the lessons downloaded to it.
        await openKept();
        if (!cancelled) stopWaiting = whenReachable(() => setRestoreRound((n) => n + 1), wait);
      } else {
        // ApiClient already cleared storage on auth failures.
        answered = true;
        showUser(null);
        setFromPhone(false);
        setStatus('signedOut');
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(slow);
      stopWaiting?.();
    };
  }, [client, storage, restoreRound, showUser]);

  // Kept as Hevalo last said it, for the next time the app opens where it cannot be asked.
  useEffect(() => {
    if (status === 'signedOut') void forgetAccount();
    else if (status === 'signedIn' && user && !fromPhone) void keepAccount(user);
  }, [status, user, fromPhone]);

  // Back from being offline: the account as it is now, with the rest of the app's data.
  useEffect(() => {
    if (status !== 'signedIn') return;
    return onMaintenanceOver(() => {
      void client.get<{ user: SessionUser }>('/me').then((me) => {
        if (me.ok) showUser(me.data.user);
      });
    });
  }, [client, status, showUser]);

  // An app left open, or back from the background, reads the account again once membership has ended.
  const premiumUntil = user?.premiumUntil ?? null;
  useEffect(() => {
    if (status !== 'signedIn') return;
    return atMembershipEnd(premiumUntil, () => {
      void client.get<{ user: SessionUser }>('/me').then((me) => {
        if (me.ok) showUser(me.data.user);
      });
    });
  }, [client, status, premiumUntil, showUser]);

  const applyAuth = async (payload: AuthPayload) => {
    setSuspension(null);
    void dropAllVoices();
    await storage.set({
      accessToken: payload.tokens.accessToken,
      refreshToken: payload.tokens.refreshToken,
    });
    showUser(payload.user);
    setFromPhone(false);
    setStatus('signedIn');
    // Signing in kept an account that was set to be deleted; they should know it is safe.
    if (payload.restored) showNotice(t('auth.restored'));
    // Signing in answers with the account's identity only; the rest of it (the avatar, leagues, age) follows from /me.
    void client.get<{ user: SessionUser }>('/me').then((me) => {
      if (me.ok) showUser(me.data.user);
    });
  };

  const value: AuthContextValue = {
    status,
    user,
    fromPhone,
    reaching,
    isGuest: user?.guest === true,
    isChild: user?.kind === 'child',
    client,
    baseUrl,
    login: async (email, password, captchaToken) => {
      const res = await client.post<AuthPayload>('/auth/login', { email, password, ...device, ...(captchaToken ? { captchaToken } : {}) });
      if (!res.ok) {
        // A suspended account is shown why, not a sign-in error (Root renders the screen).
        const suspended = res.error.code === 'ACCOUNT_SUSPENDED' ? suspendedDetails(res.error.details) : null;
        if (suspended) setSuspension(suspended);
        return { message: describeError(res.error, t), code: res.error.code, details: res.error.details };
      }
      void setLastWayIn('email');
      await applyAuth(res.data);
      return null;
    },
    register: async (input) => {
      // Consent is versioned server-side; the register screen shows the terms and privacy notice next to the submit
      // button.
      const res = await client.post<AuthPayload>('/auth/register', {
        ...input,
        ...device,
        ...zone(),
        acceptTerms: true,
      });
      if (!res.ok) return { message: describeError(res.error, t), code: res.error.code, details: res.error.details };
      void setLastWayIn('email');
      noteCodeSent();
      await applyAuth(res.data);
      return null;
    },
    continueAsGuest: async () => {
      // The language chosen in the intro is the account's, as for a sign-up; a later claim keeps it.
      const res = await client.post<AuthPayload>('/auth/guest', { ...device, ...zone(), locale });
      if (!res.ok) return { message: describeError(res.error, t), code: res.error.code, details: res.error.details };
      // Start learning means a lesson, as a new account's first screen is.
      openFirstLessonNext();
      await applyAuth(res.data);
      lookUpFirstLesson(client, null);
      return null;
    },
    claimAccount: async (input) => {
      // Consent is versioned server-side, as at sign-up; the claim form shows the same notice.
      const res = await client.post<{ user: SessionUser }>('/auth/claim', { ...input, acceptTerms: true });
      if (!res.ok) return { message: describeError(res.error, t), code: res.error.code, details: res.error.details };
      // The same session: only who it belongs to has changed.
      void setLastWayIn('email');
      noteCodeSent();
      showUser(res.data.user);
      return null;
    },
    refreshUser: async () => {
      const me = await client.get<{ user: SessionUser }>('/me');
      if (me.ok) showUser(me.data.user);
    },
    keepRoad: (road) => setUser((u) => (u ? { ...u, road } : u)),
    ageStop,
    ageStopLine,
    suspension,
    ended,
    clearSuspension: () => setSuspension(null),
    stopForAge: async (kind, line = PLAIN_AGE_LINE) => {
      setAgeStop(kind);
      setAgeStopLine(line);
      await rememberAgeStop(kind, Date.now(), line);
      if (kind === 'closed') {
        // The account is gone and its tokens with it.
        await storage.clear();
        showUser(null);
        setStatus('signedOut');
      }
    },
    oauthSignIn: async (provider, idToken, apple) => {
      /*
       * Signed in as a guest, an OAuth sign-in claims the guest's own account (api/src/auth/oauth.ts), but only when it
       * carries the guest's session. This route does not renew an expired access token, so asking for the account first
       * renews it; otherwise a second account is made and the progress left behind.
       */
      if (user?.guest === true) await client.get('/me');
      const extras =
        provider === 'apple'
          ? {
              ...(apple?.authorizationCode ? { authorizationCode: apple.authorizationCode } : {}),
              ...(apple?.fullName ? { fullName: apple.fullName } : {}),
            }
          : {};
      const res = await client.post<AuthPayload & { created?: boolean }>('/auth/oauth', { provider, idToken, ...extras, ...device });
      if (!res.ok) {
        const suspended = res.error.code === 'ACCOUNT_SUSPENDED' ? suspendedDetails(res.error.details) : null;
        if (suspended) {
          setSuspension(suspended);
          return describeError(res.error, t);
        }
        // Only the reader's own language: the codes that name a cause each have their sentence, and anything else is
        // the plain "couldn't confirm that sign-in", never the server's English.
        return describeErrorOr(res.error, t, 'error.code.oauthFailed');
      }
      // A new account starts in its first lesson, once its birth month is asked.
      if (res.data.created === true) openFirstLessonNext();
      void setLastWayIn(provider);
      await applyAuth(res.data);
      return null;
    },
    verifyEmailCode: async (code) => {
      const res = await client.post<{ verified: boolean }>('/auth/verify-email-code', { code });
      if (!res.ok) return describeError(res.error, t);
      // Confirmed: the account's first screen is its first lesson, as on the website.
      openFirstLessonNext();
      lookUpFirstLesson(client, user);
      setUser((prev) => (prev ? { ...prev, emailVerified: true } : prev));
      return null;
    },
    resendVerificationCode: async () => {
      const res = await client.post<{ sent: boolean }>('/auth/resend-verification-code', {});
      if (!res.ok) return describeError(res.error, t);
      noteCodeSent();
      return null;
    },
    changePendingEmail: async (email) => {
      const res = await client.post<{ user: { email: string }; sent: boolean }>('/auth/change-pending-email', { email });
      if (!res.ok) return describeError(res.error, t);
      const address = res.data.user.email;
      setUser((prev) => (prev ? { ...prev, email: address } : prev));
      // Changed, but the day's limit of emails is reached: say so rather than promise a code.
      if (res.data.sent) noteCodeSent();
      return res.data.sent ? null : t('error.code.verificationEmailLimit');
    },
    requestPasswordReset: async (email, captchaToken) => {
      const res = await client.post('/auth/request-password-reset', { email, ...(captchaToken ? { captchaToken } : {}) });
      return res.ok ? null : describeError(res.error, t);
    },
    logout: async () => {
      // The phone off the account's notifications first, while the session can still say whose phone it is.
      await unregisterThisDevice(client);
      // End the session on the server too, not only on this phone.
      await client.endSession();
      await storage.clear();
      void dropAllVoices();
      forgetCodeSent();
      showUser(null);
      setEnded(null);
      setFromPhone(false);
      setStatus('signedOut');
    },
    childSignIn: async (code) => {
      const res = await client.post<AuthPayload>('/auth/child/pair', { code });
      if (!res.ok) return { message: describeError(res.error, t), code: res.error.code, details: res.error.details };
      await applyAuth(res.data);
      return null;
    },
    switchToChild: async (childId) => {
      // The parent's phone off their notifications first, while their session can still say whose phone it is.
      await unregisterThisDevice(client);
      const res = await client.post<AuthPayload>(`/me/family/children/${encodeURIComponent(childId)}/switch`, {});
      if (!res.ok) return { message: describeError(res.error, t), code: res.error.code, details: res.error.details };
      await applyAuth(res.data);
      return null;
    },
    returnToParent: async (pin) => {
      const res = await client.post<AuthPayload>('/auth/child/return', { pin });
      if (!res.ok) return { message: describeError(res.error, t), code: res.error.code, details: res.error.details };
      await applyAuth(res.data);
      return null;
    },
    deleteAccount: async () => {
      // Before the deletion, which ends every session the account has; after it, nothing could say whose phone this is.
      await unregisterThisDevice(client);
      const res = await client.delete<{ deletionScheduled: boolean; graceDays: number }>('/me');
      if (!res.ok) return { ok: false, message: describeError(res.error, t) };
      // And the session ends on the server as signing out ends it, whatever the deletion did with it.
      await client.endSession();
      await storage.clear();
      void dropAllVoices();
      showUser(null);
      setEnded(null);
      setStatus('signedOut');
      return { ok: true, graceDays: res.data.deletionScheduled ? res.data.graceDays : 0 };
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
