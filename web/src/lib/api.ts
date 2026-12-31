import { API_URL } from './config';
import type { ApiError, ApiResult, TokenPair } from './types';
import { createTokenStorage, type TokenStorage } from './tokenStorage';
import type { MessageKey } from '../i18n/en';
import {
  ACCOUNT_HELD,
  BRIEF_OUTAGE_CODE,
  briefOutageWaitMs,
  DAILY_PLAY_USED,
  isMissingRoute,
  isPictureRejection,
  isPlainPath,
  MAINTENANCE_CODE,
  maintenanceNoticeOf,
  MIN_SIGNUP_AGE,
  REGION_UNAVAILABLE,
  signupRefusalOf,
  type MaintenanceNotice,
  type SuspendedErrorDetails,
} from '@kurda/shared';
import { restrictionOf, restrictionText, suspensionOf } from '../reports/restriction';
import { limitErrorText } from './limits';
import { deviceId } from './deviceId';
import { takeEarlyAnswer } from './earlyAnswers';
import { durationInWords } from './timeWords';
import { usernameRefusalText } from './usernameText';
import { rejectionText } from '../pictures/words';
import { SUPPORT_EMAIL } from '../settings/catalogue';
import { markRegionClosed } from '../region/closed';
import type { Translate } from '../i18n/I18nProvider';

/**
 * Browser API client, speaking the same protocol as the phone's (mobile/src/api/client.ts): it attaches the access
 * token, refreshes once on a 401 (single-flight) and replays, reuses one Idempotency-Key per mutating call across the
 * replay, returns network failures and 429s as typed results instead of throwing, and sends `X-Device-Id`
 * (lib/deviceId.ts) for sign-in protection and the devices list. The server stays authoritative for everything.
 */

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Whether a request carries the device id: when signed in, or when signing in, signing up or switching family profiles.
 * A visitor who only reads the public pages is never given one, so nothing is stored for them.
 */
export function forAccount(path: string, signedIn: boolean): boolean {
  return signedIn || /^\/(auth|family)\//.test(path);
}

type ParentalRefusal = (code: 'PARENTAL_PAUSED' | 'PARENTAL_BLOCKED' | 'CLOSED_HERE', details: unknown) => void;
const parentalListeners = new Set<ParentalRefusal>();

/**
 * Hears every refusal from a supervised teen's limits or from the rule of the country a teen is using Hevalo from, so
 * the app learns of a pause or a closed part the moment a write meets it rather than at the next usage beat or read of
 * the account (parental/Supervision.tsx). Returns the way to stop hearing.
 */
export function onParentalRefusal(listener: ParentalRefusal): () => void {
  parentalListeners.add(listener);
  return () => {
    parentalListeners.delete(listener);
  };
}

/** Shows the short check the bot scoring can ask for (auth/HumanCheck.tsx) and answers whether it was passed. */
type HumanCheck = () => Promise<boolean>;
let humanCheck: HumanCheck | null = null;
let humanCheckShown: Promise<boolean> | null = null;
let humanCheckArrived: (() => void) | null = null;
/** How long a refused start waits for the sheet, which comes with the members' bundle and can still be loading on a fresh visit. */
export const HUMAN_CHECK_WAIT_MS = 4_000;

/**
 * Lets the app show the check when a lesson, review or download start meets HUMAN_CHECK_REQUIRED, after which that
 * request goes again. Returns the way to stop.
 */
export function onHumanCheck(handler: HumanCheck): () => void {
  humanCheck = handler;
  humanCheckArrived?.();
  return () => {
    if (humanCheck === handler) humanCheck = null;
  };
}

function sheetReady(): Promise<HumanCheck | null> {
  if (humanCheck) return Promise.resolve(humanCheck);
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      humanCheckArrived = null;
      resolve(humanCheck);
    };
    const timer = setTimeout(done, HUMAN_CHECK_WAIT_MS);
    humanCheckArrived = done;
  });
}

/** One sheet for every request that met the check at once; each goes again once it is passed. */
function passHumanCheck(): Promise<boolean> {
  humanCheckShown ??= sheetReady()
    .then((handler) => (handler ? handler() : false))
    .catch(() => false)
    .finally(() => {
      humanCheckShown = null;
    });
  return humanCheckShown;
}
const TIMEOUT_MS = 30_000; // Render's free tier can take 20–40 s to cold-start.
/** How long a tab that lost a refresh race waits for the winner's tokens, and how often it looks. */
const RACE_WAIT_MS = 2_000;
const RACE_POLL_MS = 100;
/** What asking for a new access token came to: a new one, a refusal that ends the session, or no answer at all. */
type Refresh = 'renewed' | 'refused' | 'unanswered';

/** The answer for a path that would reach another endpoint than it names (shared `isPlainPath`); nothing is sent. */
const OFF_PATH = { ok: false, error: { kind: 'client', status: 404, code: 'NOT_FOUND', message: 'not found' } } as const satisfies ApiResult<never>;

export function requestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface RequestOptions {
  body?: unknown;
  headers?: Record<string, string>;
  /** Aborts the request from outside, e.g. a long-poll whose screen closed; it answers as a network failure and is never replayed. */
  signal?: AbortSignal;
}

export class ApiClient {
  private refreshInFlight: Promise<Refresh> | null = null;
  private readonly writeListeners = new Set<(path: string) => void>();

  constructor(
    private readonly baseUrl: string,
    private readonly storage: TokenStorage,
    private readonly onLogout: () => void,
    /**
     * The account was suspended while signed in: requests answer a bare ACCOUNT_DISABLED, and only the refresh's
     * ACCOUNT_SUSPENDED carries the reasons and appeal token the suspension screen needs.
     */
    private readonly onSuspended: (details: SuspendedErrorDetails) => void = () => undefined,
    /**
     * Requests other than sign-in, sign-out and `/status` answer 503 MAINTENANCE with the notice to show
     * (maintenance/MaintenanceGate.tsx).
     */
    private readonly onMaintenance: (notice: MaintenanceNotice) => void = () => undefined,
    /** A refusal said the account is held, so every place that posts or messages can show it before the next try. */
    private readonly onHeld: () => void = () => undefined,
  ) {}

  get isAuthenticated(): boolean {
    return this.storage.get() !== null;
  }

  get<T>(path: string, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.request('GET', path, options);
  }
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.request('POST', path, { ...options, body });
  }
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.request('PUT', path, { ...options, body });
  }
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.request('PATCH', path, { ...options, body });
  }
  delete<T>(path: string, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.request('DELETE', path, options);
  }

  /** Sends raw bytes (a profile photo) with their own content type instead of JSON; no auto-refresh, the caller retries. */
  async uploadBytes<T>(path: string, blob: Blob): Promise<ApiResult<T>> {
    if (!isPlainPath(path)) return OFF_PATH;
    const tokens = this.storage.get();
    try {
      const res = await this.timedFetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'content-type': blob.type || 'application/octet-stream',
          'idempotency-key': requestId(),
          ...(tokens ? { authorization: `Bearer ${tokens.accessToken}`, 'x-device-id': deviceId() } : {}),
        },
        body: blob,
      });
      return this.toResult<T>(res);
    } catch {
      return { ok: false, error: { kind: 'network', message: 'network request failed' } };
    }
  }

  /** `uploadBytes` with upload progress (0–1), which fetch cannot report, so this uses XMLHttpRequest. */
  uploadWithProgress<T>(path: string, blob: Blob, onProgress: (fraction: number) => void): Promise<ApiResult<T>> {
    if (typeof XMLHttpRequest === 'undefined' || !isPlainPath(path)) return this.uploadBytes<T>(path, blob);
    const tokens = this.storage.get();
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${this.baseUrl}${path}`);
      xhr.timeout = TIMEOUT_MS * 4;
      xhr.setRequestHeader('content-type', blob.type || 'application/octet-stream');
      xhr.setRequestHeader('idempotency-key', requestId());
      if (tokens) {
        xhr.setRequestHeader('authorization', `Bearer ${tokens.accessToken}`);
        xhr.setRequestHeader('x-device-id', deviceId());
      }
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
      };
      const failed = () => resolve({ ok: false, error: { kind: 'network', message: 'network request failed' } });
      xhr.onerror = failed;
      xhr.ontimeout = failed;
      xhr.onload = () => {
        const headers = new Headers();
        const retryAfter = xhr.getResponseHeader('retry-after');
        if (retryAfter) headers.set('retry-after', retryAfter);
        headers.set('content-type', 'application/json');
        const body = xhr.status === 204 ? null : xhr.responseText || null;
        void this.toResult<T>(new Response(body, { status: xhr.status, headers })).then(resolve);
      };
      xhr.send(blob);
    });
  }

  private async timedFetch(url: string, init: RequestInit, outside?: AbortSignal): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const abort = (): void => controller.abort();
    if (outside?.aborted) controller.abort();
    else outside?.addEventListener('abort', abort, { once: true });
    try {
      return await fetch(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      outside?.removeEventListener('abort', abort);
    }
  }

  /** Calls `listener` with the path of every write the server accepted; returns the way to stop. */
  onWrite(listener: (path: string) => void): () => void {
    this.writeListeners.add(listener);
    return () => this.writeListeners.delete(listener);
  }

  async request<T>(method: string, path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
    const result = await this.send<T>(method, path, options);
    if (result.ok && MUTATING.has(method)) for (const listener of this.writeListeners) listener(path);
    return result;
  }

  private async send<T>(method: string, path: string, options: RequestOptions): Promise<ApiResult<T>> {
    if (!isPlainPath(path)) return OFF_PATH;
    const headers: Record<string, string> = { ...options.headers };
    if (forAccount(path, this.storage.get() !== null)) headers['x-device-id'] = deviceId();
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    if (MUTATING.has(method)) headers['idempotency-key'] = requestId();

    const ask = async (): Promise<ApiResult<T>> => {
      const tokens = this.storage.get();
      // A credential the caller passed (the suspension screen's appeal token) wins over a stored session.
      const withAuth = tokens && !headers.authorization ? { ...headers, authorization: `Bearer ${tokens.accessToken}` } : headers;
      let res: Response;
      try {
        // A plain GET may already have been asked while the session was being checked (lib/earlyAnswers.ts).
        const early = method === 'GET' && !options.headers && !options.signal ? takeEarlyAnswer(path, tokens?.accessToken) : null;
        // Awaited only when there is one, so a request with none starts in the same turn, as it always has.
        res =
          (early && (await early)) ??
          (await this.timedFetch(
            `${this.baseUrl}${path}`,
            {
              method,
              headers: withAuth,
              body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
            },
            options.signal,
          ));
      } catch {
        return { ok: false, error: { kind: 'network', message: 'network request failed' } satisfies ApiError };
      }
      return this.toResult<T>(res);
    };

    // What is being read is asked for once more when the server's database was away for a moment.
    let waited = false;
    const attempt = async (): Promise<ApiResult<T>> => {
      const result = await ask();
      if (method !== 'GET' || waited || result.ok || result.error.code !== BRIEF_OUTAGE_CODE) return result;
      waited = true;
      await new Promise((resolve) => setTimeout(resolve, briefOutageWaitMs()));
      return options.signal?.aborted ? result : ask();
    };

    const first = await attempt();
    // A child's profile is the phone app's alone: the website never keeps one signed in, and says why.
    if (!first.ok && first.error.code === 'CHILD_PROFILE_PHONE_ONLY' && this.storage.get()) {
      this.storage.clear();
      this.onLogout();
      return first;
    }
    if (!first.ok && first.error.code === 'ACCOUNT_DISABLED' && this.storage.get()) {
      // Suspended mid-session: the refresh answers ACCOUNT_SUSPENDED with the reasons for onSuspended, or a fresh token
      // when the suspension has just ended.
      if ((await this.refreshOnce()) === 'renewed') return attempt();
      return first;
    }
    if (!first.ok && first.error.code === 'HUMAN_CHECK_REQUIRED' && this.storage.get() && !options.signal?.aborted) {
      return (await passHumanCheck()) ? attempt() : first;
    }
    if (first.ok || first.error.status !== 401 || options.signal?.aborted) return first;

    // A 401 without a stored session is an ordinary auth failure, such as a bad login, so its message is shown as is.
    if (!this.storage.get()) return first;

    const refreshed = await this.refreshOnce();
    // No answer is not a refusal: the session is kept, and this request fails as one that could not be sent.
    if (refreshed === 'unanswered') return { ok: false, error: { kind: 'network', message: 'network request failed' } };
    if (refreshed === 'refused') return this.loggedOut();

    const second = await attempt();
    if (second.ok || second.error.status !== 401) return second;
    return this.loggedOut();
  }

  /** Revokes the stored session on the server so copies of its refresh token stop working. Best effort; never throws. */
  async endSession(): Promise<void> {
    const tokens = this.storage.get();
    if (!tokens) return;
    try {
      await this.timedFetch(`${this.baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-device-id': deviceId() },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });
    } catch {
      // Offline: the session still ends locally.
    }
  }

  /** Swaps in a new access token, keeping the refresh token where it lives; a password change issues one for this session. */
  replaceAccessToken(accessToken: string): void {
    const tokens = this.storage.get();
    if (!tokens) return;
    this.keep({ accessToken, refreshToken: tokens.refreshToken });
  }

  private refreshOnce(): Promise<Refresh> {
    this.refreshInFlight ??= this.doRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  /** Tabs share the stored session, so they refresh one at a time and a tab that waited uses what the one before it got. */
  private async doRefresh(): Promise<Refresh> {
    const before = this.storage.get()?.refreshToken;
    if (!before) return 'refused';
    const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
    if (!locks) return this.refreshWith(before);
    return (await locks.request('hevalo-refresh', () => {
      const now = this.storage.get()?.refreshToken;
      if (!now) return 'refused';
      return now !== before ? 'renewed' : this.refreshWith(now);
    })) as Refresh;
  }

  private async refreshWith(refreshToken: string): Promise<Refresh> {
    let res: Response;
    try {
      res = await this.timedFetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-device-id': deviceId() },
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      return 'unanswered';
    }
    if (!res.ok) {
      // A server error or a busy server says nothing about the session, which may well still be good.
      if (res.status >= 500 || res.status === 429) return 'unanswered';
      if (res.status === 401) {
        const body = (await res.json().catch(() => ({}))) as { code?: string };
        if (body.code === 'REFRESH_RACED') return (await this.rotatedElsewhere(refreshToken)) ? 'renewed' : 'refused';
      }
      if (res.status === 403) {
        const body = (await res.json().catch(() => ({}))) as { code?: string; message?: string; details?: unknown };
        const suspended = suspensionOf({ kind: 'client', status: 403, code: body.code, message: body.message ?? '', details: body.details });
        if (suspended) {
          // The API has already ended every session of this account.
          this.storage.clear();
          this.onSuspended(suspended);
        }
      }
      return 'refused';
    }
    const next = (await res.json()) as TokenPair;
    this.keep(next);
    return 'renewed';
  }

  /** Keeps new tokens in whichever store the session already lives in, which is this client's own, never another's. */
  private keep(tokens: TokenPair): void {
    if (this.storage.renew) this.storage.renew(tokens);
    else this.storage.set(tokens);
  }

  /** A tab without the lock (an older page) won the race: its new tokens reach the shared storage a moment later. */
  private async rotatedElsewhere(sent: string): Promise<boolean> {
    for (let wait = 0; wait <= RACE_WAIT_MS; wait += RACE_POLL_MS) {
      const now = this.storage.get()?.refreshToken;
      if (now !== sent) return now !== undefined;
      await new Promise((resolve) => setTimeout(resolve, RACE_POLL_MS));
    }
    return false;
  }

  private loggedOut<T>(): ApiResult<T> {
    this.storage.clear();
    this.onLogout();
    return { ok: false, error: { kind: 'unauthorized', message: 'session expired', status: 401 } };
  }

  private async toResult<T>(res: Response): Promise<ApiResult<T>> {
    if (res.ok) {
      const data = res.status === 204 ? (undefined as T) : ((await res.json()) as T);
      return { ok: true, data };
    }
    let envelope: { code?: string; message?: string; requestId?: string; details?: unknown; reason?: unknown; reviewId?: unknown; problem?: unknown } = {};
    try {
      envelope = (await res.json()) as typeof envelope;
    } catch {
      // Non-JSON error body.
    }
    if (res.status === 503) {
      const notice = maintenanceNoticeOf(envelope);
      if (notice) this.onMaintenance(notice);
    }
    if (res.status === 403 && envelope.code === ACCOUNT_HELD) this.onHeld();
    if (res.status === 451 && envelope.code === REGION_UNAVAILABLE) markRegionClosed();
    if (res.status === 403 && (envelope.code === 'PARENTAL_PAUSED' || envelope.code === 'PARENTAL_BLOCKED' || envelope.code === 'CLOSED_HERE')) {
      for (const listener of parentalListeners) listener(envelope.code, envelope.details);
    }
    if (res.status === 429) {
      // No header is no countdown, not a wait of none: some refusals carry their wait in `details` instead.
      const header = res.headers.get('retry-after');
      const retryAfter = header === null || header.trim() === '' ? NaN : Number(header);
      return {
        ok: false,
        error: {
          kind: 'rate_limited',
          code: envelope.code ?? 'RATE_LIMITED',
          message: envelope.message ?? 'too many requests',
          retryAfterSec: Number.isFinite(retryAfter) ? retryAfter : undefined,
          requestId: envelope.requestId,
          status: 429,
          // E.g. a group's REQUEST_WAIT `until`, shown to the reader.
          ...(envelope.details !== undefined ? { details: envelope.details } : {}),
        },
      };
    }
    const kind: ApiError['kind'] = res.status === 401 ? 'unauthorized' : res.status >= 500 ? 'server' : 'client';
    return {
      ok: false,
      error: {
        kind,
        code: envelope.code,
        message: envelope.message ?? `request failed (${res.status})`,
        requestId: envelope.requestId,
        status: res.status,
        // A refused poll's reason sits beside the code too, and is kept as its details.
        ...(envelope.details !== undefined
          ? { details: envelope.details }
          : typeof envelope.problem === 'string'
            ? { details: { problem: envelope.problem } }
            : {}),
        // A refused picture's reason and review sit beside the code rather than in `details`.
        ...(isPictureRejection(envelope)
          ? {
              rejection: { code: envelope.code, message: envelope.message ?? '', reason: envelope.reason, reviewId: envelope.reviewId, decidedBy: envelope.decidedBy },
            }
          : {}),
      },
    };
  }
}

/**
 * Server codes precise enough to translate. Codes that carry several different messages (FORBIDDEN has seven) are
 * left out and fall through to the server's message.
 */
export const CODE_COPY: Record<string, MessageKey> = {
  ACCOUNT_NOT_ACTIVATED: 'error.notActivated',
  LETTER_BIRD_MEMBERS: 'bundle.plus.locked',
  VERIFICATION_EMAIL_LIMIT: 'error.code.verificationEmailLimit',
  ACCOUNT_DISABLED: 'error.code.accountDisabled',
  CHILD_PROFILE_PHONE_ONLY: 'error.code.childPhoneOnly',
  FAMILY_LINK_INVALID: 'family.link.invalid',
  CODE_EXPIRED: 'error.code.codeExpired',
  INVALID_CODE: 'error.code.invalidCode',
  INVALID_CREDENTIALS: 'error.code.invalidCredentials',
  INVALID_TOKEN: 'error.code.invalidLink',
  LOCKED: 'error.code.locked',
  SIGNUP_REJECTED: 'error.code.signupRejected',
  TOO_MANY_ATTEMPTS: 'error.code.tooManyAttempts',
  USERNAME_TAKEN: 'error.code.usernameTaken',
  // Worded so it does not reveal whether the address is registered.
  REGISTRATION_FAILED: 'error.code.registrationFailed',
  LOGIN_VERIFICATION_REQUIRED: 'error.code.loginCheck',
  // Any reason the server has for refusing a refresh.
  INVALID_REFRESH: 'error.sessionExpired',
  REFRESH_EXPIRED: 'error.sessionExpired',
  REFRESH_REUSED: 'error.sessionExpired',
  REFRESH_RACED: 'error.sessionExpired',
  UNDER_MINIMUM_AGE: 'error.code.underMinimumAge',
  INVALID_BIRTH_MONTH: 'error.code.invalidBirthMonth',
  BIRTH_DATE_ALREADY_SET: 'error.code.birthDateAlreadySet',
  VISIBILITY_NOT_ALLOWED: 'error.code.visibilityNotAllowed',
  // Below 16 a profile is for friends; the settings page says the same sentence.
  VISIBILITY_UNDER_16: 'settings.visibility.under16Hint',
  // A sensitive tag (age, gender, ethnicity) for someone not known to be 16 or over.
  AGE_16_REQUIRED: 'error.code.age16Required',
  LEARN_FIRST: 'error.code.learnFirst',
  // Sign-up, reset and change.
  PASSWORD_BREACHED: 'error.code.passwordBreached',
  // The same for every reason, and whether or not the address has an account.
  CAPTCHA_REQUIRED: 'error.code.captchaRequired',
  // A lesson, review or download start, when the short check was closed before it passed.
  HUMAN_CHECK_REQUIRED: 'humanCheck.needed',
  // Changing the password while signed in.
  WRONG_PASSWORD: 'error.code.wrongPassword',
  NO_PASSWORD: 'error.code.noPassword',
  SESSION_NOT_FOUND: 'error.code.sessionNotFound',
  // The maintenance screen says the rest, so no generic server error is shown beside it.
  [MAINTENANCE_CODE]: 'maintenance.title',
  // A sign-up from a country Hevalo is not offered in; the notice that replaces the app says the rest (region/).
  [REGION_UNAVAILABLE]: 'region.title',
  // Messaging, inviting or opening the profile of an account that is suspended or banned: the same calm words everywhere.
  ACCOUNT_UNAVAILABLE: 'account.unavailable',
  // Adding a held account to a group, which waits until a person has checked it.
  CANNOT_JOIN_YET: 'error.code.cannotJoinYet',
  // A group with someone under 18 in it holds only their friends.
  GROUP_FRIENDS_ONLY: 'error.code.groupFriendsOnly',
  // A phone number, address, link or handle in a private chat with someone under 18 in it.
  CHAT_CONTACT: 'error.code.chatContact',
  // A copy of one's data, while there is nowhere private to keep it.
  EXPORT_NOT_AVAILABLE: 'error.code.exportNotAvailable',
  // Parental controls: a part of Hevalo a teen's parent switched off, the rest it is taking, and connecting a parent.
  PARENTAL_BLOCKED: 'parental.off',
  // A part the law of the country a teen is using Hevalo from keeps from their age; detailedCopy names the age.
  CLOSED_HERE: 'here.closedSoon',
  PARENTAL_PAUSED: 'error.code.parentalPaused',
  // Unknown, used, run out or replaced: one answer for all, since a code is a short secret.
  PARENT_CODE_INVALID: 'error.code.parentCodeInvalid',
  PARENTAL_NOT_TEEN: 'error.code.parentalNotTeen',
  PARENTAL_TOO_MANY_PARENTS: 'error.code.parentalTooManyParents',
  PARENTAL_PARENT_FULL: 'error.code.parentalParentFull',
  PARENTAL_ALREADY_CONNECTED: 'error.code.parentalAlreadyConnected',
  PARENTAL_SELF: 'error.code.parentalSelf',
  PARENTAL_NOT_PARENT: 'error.code.parentalNotParent',
  // Only the first parent connected may turn something back on or loosen it.
  PARENTAL_FIRST_PARENT_ONLY: 'error.code.parentalFirstParentOnly',
  // A parent corrects a teen's birth month once; later ones go through support.
  PARENTAL_BIRTH_ALREADY_CORRECTED: 'error.code.parentalBirthAlreadyCorrected',
};
/** Sentences for `WEAK_PASSWORD`'s `details.reason` (api/src/auth/password-policy.ts); the numbers are the policy's. */
const PASSWORD_REASON: Record<string, [MessageKey, Record<string, number>?]> = {
  'too-short': ['error.code.passwordTooShort', { count: 8 }],
  'too-long': ['error.code.passwordTooLong', { count: 128 }],
  'needs-letter': ['error.code.passwordNeedsLetter'],
  'needs-number': ['error.code.passwordNeedsNumber'],
};

function reasonOf(details: unknown): string | null {
  return details && typeof details === 'object' && typeof (details as { reason?: unknown }).reason === 'string'
    ? (details as { reason: string }).reason
    : null;
}

/** A country's own line, naming its age; ahead of the code's plain sentence, which it narrows. Null for any other refusal. */
function countryCopy(error: ApiError, t: Translate): string | null {
  if (error.code === 'CLOSED_HERE') {
    const d = (error.details ?? {}) as { opensAt?: unknown; parentOpens?: unknown };
    // no age opens it: the state makes Hevalo learning only for everyone
    if (d.opensAt === null) return t('here.learningOnly');
    if (typeof d.opensAt !== 'number') return null;
    return t(d.parentOpens === true ? 'here.closedParent' : 'here.closed', { age: d.opensAt });
  }
  // A country that asks more than 13 for an account of one's own names its age.
  if (error.code === 'UNDER_MINIMUM_AGE') {
    const line = signupRefusalOf(error.details);
    if (line.minimumAge === MIN_SIGNUP_AGE) return null;
    return t(line.parentMakes ? 'age.here.refusedParent' : 'age.here.refused', { age: line.minimumAge });
  }
  return null;
}

/** The sentence for a refusal whose code alone is not enough (password and username rules, form fields), or null. */
function detailedCopy(error: ApiError, t: Translate): string | null {
  if (error.code === 'WEAK_PASSWORD') {
    const found = PASSWORD_REASON[reasonOf(error.details) ?? ''];
    return found ? t(found[0], found[1]) : t('auth.passwordHint');
  }
  // The same words the username field's own check uses (lib/usernameText.ts).
  if (error.code === 'INVALID_USERNAME') return usernameRefusalText(reasonOf(error.details) ?? '', (error.details as { chars?: unknown } | null)?.chars, t);
  if (error.code === 'VALIDATION_ERROR') {
    // Name the field; the email address is the one most often mistyped.
    const issues = Array.isArray(error.details) ? (error.details as Array<{ path?: unknown }>) : [];
    const email = issues.some((i) => Array.isArray(i.path) && i.path.includes('email'));
    return t(email ? 'error.code.badEmail' : 'error.code.checkDetails');
  }
  return null;
}

/** How long a lockout or a wait has left, from its header or, failing that, its details. */
function lockedForSec(error: ApiError): number | null {
  const fromDetails = (error.details as { retryAfterSec?: unknown } | undefined)?.retryAfterSec;
  const sec = error.retryAfterSec ?? (typeof fromDetails === 'number' ? fromDetails : undefined);
  return sec !== undefined && Number.isFinite(sec) && sec > 0 ? sec : null;
}

/**
 * A readable sentence for an ApiError. `t` is required so no call site can silently fall back to English; the server's
 * own message still shows where it is more specific than anything here.
 */
export function describeError(error: ApiError, t: Translate, locale?: string): string {
  // I18nProvider keeps <html lang> in step with the reader's language.
  const lang = (locale ?? (typeof document !== 'undefined' ? document.documentElement.lang : '')) || 'en';

  // An account restriction says what is limited and until when (reports/restriction.ts).
  const restriction = restrictionOf(error);
  if (restriction) return restrictionText(restriction, t, lang);

  // A refused picture says why in the owner's words (pictures/words.ts), never the server's English.
  const refused = rejectionText(error, t);
  if (refused) return refused;

  // A count limit (lib/limits.ts) comes before any countdown: a full list of drafts does not empty by waiting.
  const limit = limitErrorText(error, t);
  if (limit) return limit;

  // A sign-in lockout reads as "about 15 minutes" rather than seconds; without a number, CODE_COPY's sentence is used.
  if (error.code === 'LOCKED') {
    const sec = lockedForSec(error);
    if (sec !== null) return t('error.code.lockedFor', { duration: durationInWords(sec, t, lang) });
  }

  // Today's round of a game is played: when the next one comes, rather than "too many tries" (shared daily-play.ts).
  if (error.code === DAILY_PLAY_USED) return t('error.code.dailyPlayUsed', { duration: durationInWords(lockedForSec(error) ?? 0, t, lang) });

  // Every 429 carries a Retry-After, and a live countdown beats any sentence.
  if (error.kind === 'rate_limited' && error.retryAfterSec && error.retryAfterSec > 0) {
    const wait = Math.max(1, Math.ceil(error.retryAfterSec));
    return wait >= 90
      ? t('error.tooManyRetryInMin', { minutes: Math.ceil(wait / 60) })
      : t('error.tooManyRetryIn', { seconds: wait });
  }

  const country = countryCopy(error, t);
  if (country) return country;

  // Otherwise a precise code beats the generic sentence for the kind.
  const byCode = error.code ? CODE_COPY[error.code] : undefined;
  // The address goes into the sentences that name it, as on the phone (a switched-off account).
  if (byCode) return t(byCode, { email: SUPPORT_EMAIL });
  const detailed = detailedCopy(error, t);
  if (detailed) return detailed;
  // A route the server lacks: this build is newer than the server (@kurda/shared isMissingRoute).
  if (isMissingRoute(error)) return t('error.notOnServer');
  switch (error.kind) {
    case 'network':
      return t('error.offline');
    case 'rate_limited':
      // No countdown here; the branch above took those.
      return t('error.tooMany');
    case 'unauthorized':
      // INVALID_CREDENTIALS is answered by code above, so this is a failed mid-session refresh or an unknown 401.
      return error.message && error.message !== 'session expired' ? error.message : t('error.sessionExpired');
    case 'server':
      return t('error.server');
    default:
      return error.message || t('error.generic');
  }
}

const NO_SESSION: TokenStorage = { get: () => null, set: () => undefined, clear: () => undefined };
let anonymous: ApiClient | null = null;

/**
 * A client that never sends the session, for reads that are the same for everyone, so the browser may keep the answer
 * (http/cache-policy.ts on the server) and no token refresh can start beside the session's own.
 */
export function publicClient(): ApiClient {
  return (anonymous ??= new ApiClient(API_URL, NO_SESSION, () => undefined));
}

/** Build a client bound to browser storage. `onLogout` re-renders the app. */
export function createApiClient(
  onLogout: () => void,
  onSuspended?: (details: SuspendedErrorDetails) => void,
  onMaintenance?: (notice: MaintenanceNotice) => void,
  onHeld?: () => void,
): { client: ApiClient; storage: TokenStorage } {
  const storage = createTokenStorage();
  return { client: new ApiClient(API_URL, storage, onLogout, onSuspended, onMaintenance, onHeld), storage };
}
