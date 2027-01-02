import {
  ACCOUNT_HELD,
  APP_VERSION_HEADER,
  BRIEF_OUTAGE_CODE,
  UPDATE_REQUIRED_CODE,
  appUpdateOf,
  briefOutageWaitMs,
  isPictureRejection,
  isPlainPath,
  maintenanceNoticeOf,
  type AppUpdate,
  type MaintenanceNotice,
  type SuspendedErrorDetails,
} from '@kurda/shared';
import { suspendedDetails } from '../reports/suspension';
import { lifeOf } from './accessToken';
import { GUEST_ACCOUNT_CODE } from './errors';
import type { ApiResult, PendingLogouts, TokenPair, TokenStorage } from './types';

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export interface ApiClientOptions {
  baseUrl: string;
  storage: TokenStorage;
  /** Where a sign-out the server has not heard waits to be sent again (`sendPendingLogouts`). */
  pendingLogouts?: PendingLogouts;
  /** Called when the session is unrecoverable (refresh failed). */
  onLogout: () => void;
  /**
   * Called before `onLogout` when the refresh is refused because the account is suspended or banned (403
   * ACCOUNT_SUSPENDED). A ban revokes the session, so the next refresh is where the phone learns of it, and it
   * must land on the suspension screen with its reasons rather than the sign-in form.
   */
  onSuspended?: (details: SuspendedErrorDetails) => void;
  /** Called before `onLogout` when the server has ended the session, which nobody on this phone asked for. */
  onEnded?: () => void;
  /**
   * Called when a response says Hevalo is under maintenance (503 MAINTENANCE, shared maintenance.ts), with the
   * notice to show. The session is untouched: the screen goes up over the app (maintenance/maintenance.ts) and
   * the call returns as a server error.
   */
  onMaintenance?: (notice: MaintenanceNotice) => void;
  /**
   * What this app names itself as (`ios/1.4.0`, feedback/appInfo.ts `appVersionTag`), sent on every request so the
   * server can ask an old one to update. Null sends none, as on the web preview.
   */
  appVersion?: string | null;
  /**
   * Called when a response says this app is too old to be used (426 UPDATE_REQUIRED, shared app-update.ts), with the
   * update to show. The session is untouched: the update screen goes up over the app (update/appUpdate.ts).
   */
  onUpdateRequired?: (update: AppUpdate) => void;
  /**
   * Called when a guest is refused something only a full account may do (403 GUEST_ACCOUNT). The app gates those
   * places before requesting, so this is the safety net for a route the gate missed or a new server refusal: it
   * opens the account offer instead of an alert. The call still returns the refusal.
   */
  onGuestRefused?: () => void;
  /**
   * Called when a refusal says the account is held while a person checks it (403 ACCOUNT_HELD), so every place that
   * posts or messages shows it before the next try, without waiting for `/me`. The call still returns the refusal.
   */
  onHeld?: () => void;
  /**
   * Called when a refusal says a parent switched this off, Hevalo is resting for a supervised teen (403
   * PARENTAL_BLOCKED or PARENTAL_PAUSED) or the country keeps this part closed at the account's age (403 CLOSED_HERE),
   * so the app reads the limits again. The call still returns the refusal.
   */
  onParental?: (code: 'PARENTAL_BLOCKED' | 'PARENTAL_PAUSED' | 'CLOSED_HERE') => void;
  /**
   * Called for every request with whether it reached Hevalo, so what failed on a weak connection can be asked again as
   * soon as anything gets through (net/backOnline.ts `noteReach`).
   */
  onReach?: (reached: boolean) => void;
  /**
   * Whether the phone counts as connected. With it, a request lost at once although the phone does is asked once more
   * before it fails, as on a weak connection or just after the app is opened again.
   */
  online?: () => Promise<boolean>;
  fetchFn?: FetchLike;
  /** Injectable for tests. */
  idGenerator?: () => string;
  /**
   * This install's id (auth/deviceId.ts), sent as `x-device-id` on every request, refresh and sign-out included:
   * the server budgets failed sign-ins per known device and alerts the owner about unknown ones. Null sends none.
   */
  deviceId?: () => Promise<string | null>;
  /**
   * Per-request timeout in ms, instead of READ_WAIT_MS and CHANGE_WAIT_MS. Without one, a request to an unreachable API
   * hangs and the UI spins forever. On timeout the request aborts and returns a `network` failure, which the offline
   * banner and retry recover from.
   */
  timeoutMs?: number;
}

/** How long a change waits for its answer: the server may still be doing it, and asking again could do it twice. */
const CHANGE_WAIT_MS = 30_000;
/** How long something read waits: it may be asked again, and a connection that went silent is only left by asking anew. */
export const READ_WAIT_MS = 15_000;
/** What stands in front of Hevalo answers with these while Hevalo itself does not. */
const NOBODY_THERE: ReadonlySet<number> = new Set([502, 503, 504]);
/** A request failing sooner than this was lost on its way, rather than waited out. */
export const LOST_WITHIN_MS = 4000;
/** The moment a connection is given before a lost request goes again. */
const LOST_PAUSE_MS = 600;
/** The same after an answer that never came: the phone's network library takes a second to find its connection dead. */
export const SILENT_PAUSE_MS = 1200;
/** A pass this close to its end counts as run out. */
const RENEWED_BEFORE_MS = 60_000;
/** An early answer older than this when the screen asks is left, and the screen asks for itself. */
const EARLY_STALE_MS = 5000;

/** What came back, read to its end: a connection can be lost between an answer's first line and its last. */
interface Answer {
  ok: boolean;
  status: number;
  headers: Headers;
  body: unknown;
}

/** A GET asked before the screen that wants it exists (`ApiClient.prefetch`). */
interface Early {
  token: string;
  response: Promise<Answer | null>;
  /** When the answer arrived, once it has. */
  arrived: number | null;
}

/** The questions to ask beside the session check, for the pass they go out with. */
type Beside = (accessToken: string) => readonly string[];

const UNREACHED: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'network request failed' } };

interface RequestOptions {
  body?: unknown;
  /**
   * Send these bytes as the body verbatim instead of JSON, for endpoints that take a file (a recording, a
   * picture). The caller sets `content-type`, which the server uses to choose a parser before checking the bytes.
   */
  rawBody?: ArrayBuffer;
  headers?: Record<string, string>;
  /**
   * Send with the session as it stands and never renew it, for the last request a session makes as it signs out:
   * a renewal finishing after sign-out would write a session back onto the phone. A 401 returns as the refusal it
   * is.
   */
  once?: boolean;
  /** For a POST that only sets something, such as a like, so it may arrive twice: when lost, it is asked once more like every other method. */
  repeatable?: boolean;
}

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Shows the short check the bot scoring can ask for (auth/HumanCheck.tsx) and answers whether it was passed. */
type HumanCheck = () => Promise<boolean>;
let humanCheck: HumanCheck | null = null;
let humanCheckShown: Promise<boolean> | null = null;

/**
 * Lets the app show the check when a lesson, review or download start meets HUMAN_CHECK_REQUIRED, after which that
 * request goes again. Returns the way to stop.
 */
export function onHumanCheck(handler: HumanCheck): () => void {
  humanCheck = handler;
  return () => {
    if (humanCheck === handler) humanCheck = null;
  };
}

/** One sheet for every request that met the check at once; each goes again once it is passed. */
function passHumanCheck(): Promise<boolean> {
  const handler = humanCheck;
  if (!handler) return Promise.resolve(false);
  humanCheckShown ??= handler()
    .catch(() => false)
    .finally(() => {
      humanCheckShown = null;
    });
  return humanCheckShown;
}

/** The result of asking for a new access token: a token, the session refused, Hevalo not able to just now, or no answer at all. */
type Refresh = 'fresh' | 'refused' | 'unreachable' | 'lost';

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A unique id for the Idempotency-Key header. Uses `crypto.randomUUID` where available, but React Native/Hermes
 * has no global `crypto` and would throw before every mutating request, so it falls back to a Math.random UUID:
 * the key needs uniqueness for server-side dedup, not cryptographic strength.
 */
export function generateRequestId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Typed API client.
 *
 * - Attaches the access token and this install's device id to every request.
 * - A session whose pass has run out is renewed before anything is asked with it, and one renewal serves every request
 *   that waits for it.
 * - On 401: refreshes once (single-flight across concurrent requests), replays the request, and logs out if the
 *   refresh is refused or the replay 401s again; a refresh that cannot reach Hevalo keeps the session and returns a
 *   network failure.
 * - Every mutating request gets an Idempotency-Key before its first attempt, reused by the post-refresh replay,
 *   so a
 *   call never applies twice.
 * - Network failures and 429s return typed results; nothing throws.
 * - A request lost at once is asked once more while the phone counts as connected, unless it is a POST that adds something.
 * - A 503 MAINTENANCE passes its notice to `onMaintenance`, and a 426 UPDATE_REQUIRED its update to `onUpdateRequired`;
 *   both keep the session.
 */
export class ApiClient {
  private readonly fetchFn: FetchLike;
  private readonly idGenerator: () => string;
  private refreshInFlight: Promise<Refresh> | null = null;
  private pendingSend: Promise<void> | null = null;
  private readonly early = new Map<string, Early>();
  /** The pass given last while the app runs, and when: how long it lasts is then counted here, not read from the phone's clock. */
  private given: { token: string; at: number } | null = null;
  /** What goes out beside the session check as soon as the pass is good (`open`). */
  private beside: Beside | null = null;

  constructor(private readonly opts: ApiClientOptions) {
    this.fetchFn = opts.fetchFn ?? ((url, init) => fetch(url, init));
    this.idGenerator = opts.idGenerator ?? generateRequestId;
  }

  /** Fetch that aborts on timeout, before the answer or in the middle of it, so an unreachable host fails as a network error. */
  private async timedFetch(url: string, init: RequestInit, wait = this.opts.timeoutMs ?? (init.method === 'GET' ? READ_WAIT_MS : CHANGE_WAIT_MS)): Promise<Answer> {
    const device = this.opts.deviceId ? await this.opts.deviceId().catch(() => null) : null;
    const headers: Record<string, string> = { ...(init.headers as Record<string, string> | undefined) };
    if (device) headers['x-device-id'] = device;
    if (this.opts.appVersion) headers[APP_VERSION_HEADER] = this.opts.appVersion;
    const controller = new AbortController();
    let timer = setTimeout(() => controller.abort(), wait);
    try {
      const res = await this.fetchFn(url, { ...init, headers, signal: controller.signal });
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), wait);
      // A refusal says enough by its status; anything else is only an answer once it can be read.
      const body = res.status === 204 ? undefined : await (res.ok ? res.json() : res.json().catch(() => null));
      return { ok: res.ok, status: res.status, headers: res.headers, body };
    } finally {
      clearTimeout(timer);
    }
  }

  /** Base URL, for calls that cannot go through `request()`, which JSON-encodes, such as binary uploads. */
  get baseUrl(): string {
    return this.opts.baseUrl;
  }

  /**
   * The access token for those calls, renewed first when it has run out, so that no file goes up only to be refused; null
   * when signed out. They cannot auto-refresh, so the caller retries on 401.
   */
  async getAccessToken(): Promise<string | null> {
    await this.renewSpent();
    return this.heldToken();
  }

  private async heldToken(): Promise<string | null> {
    return (await this.opts.storage.get())?.accessToken ?? null;
  }

  /** Continue with a new access token and the same refresh token, as a password change returns after ending every other session. */
  async replaceAccessToken(accessToken: string): Promise<void> {
    const tokens = await this.opts.storage.get();
    if (tokens) await this.opts.storage.set({ ...tokens, accessToken });
  }

  /**
   * The session check as the app opens, with the first screens' questions (`beside`) going out at the same moment: at once
   * where the pass still lasts, else with the renewed one, before anything that waited for it asks.
   */
  async open<T>(path: string, beside: Beside): Promise<ApiResult<T>> {
    const access = await this.heldToken();
    if (access && this.isSpent(access) === false) this.prefetch(beside(access), access);
    this.beside = beside;
    try {
      return await this.get<T>(path);
    } finally {
      this.beside = null;
    }
  }

  /** Whether a pass has run out; null when it does not say. A phone's clock may be wrong: it decides only about a pass from an earlier start. */
  private isSpent(accessToken: string): boolean | null {
    const life = lifeOf(accessToken);
    if (!life) return null;
    const ends = this.given?.token === accessToken ? this.given.at + life.ms : life.ends;
    return ends - Date.now() < RENEWED_BEFORE_MS;
  }

  /**
   * Renews a session whose pass has run out, rather than have Hevalo refuse whatever is asked with it: a journey there and
   * back saved each time the app is opened after a while. What it returns is the answer to the question, when it ends there.
   */
  private async renewSpent(): Promise<ApiResult<never> | null> {
    const access = await this.heldToken();
    if (!access || !this.isSpent(access)) return null;
    const refreshed = await this.refreshOnce();
    if (refreshed === 'refused') return this.loggedOut();
    if (refreshed !== 'lost') return null;
    this.opts.onReach?.(false);
    return UNREACHED;
  }

  /** Asks plain GETs a page about to open will want (`prefetch`), with the session as it is. */
  async askAhead(paths: readonly string[]): Promise<void> {
    const access = (await this.opts.storage.get())?.accessToken;
    if (access) this.prefetch(paths, access);
  }

  /**
   * Asks the first screens' plain GETs with the token the session check is about to use, before those screens exist.
   * A request for the same path with the same token then takes the answer once instead of asking again; one not taken
   * within a few seconds of arriving is left, and the screen asks for itself.
   */
  prefetch(paths: readonly string[], accessToken: string): void {
    for (const path of paths) {
      if (this.early.get(path)?.token === accessToken || !isPlainPath(path)) continue;
      const entry: Early = { token: accessToken, response: Promise.resolve(null), arrived: null };
      entry.response = this.timedFetch(`${this.opts.baseUrl}${path}`, { method: 'GET', headers: { authorization: `Bearer ${accessToken}` } }).then(
        (res) => {
          entry.arrived = Date.now();
          return res;
        },
        () => null,
      );
      this.early.set(path, entry);
    }
  }

  /** The early answer to `path` if it was asked with `accessToken` and is still fresh, handed over once. */
  private takeEarly(path: string, accessToken: string | undefined): Promise<Answer | null> | null {
    const entry = this.early.get(path);
    if (!entry) return null;
    this.early.delete(path);
    if (entry.token !== accessToken) return null;
    if (entry.arrived !== null && Date.now() - entry.arrived > EARLY_STALE_MS) return null;
    return entry.response;
  }

  get<T>(path: string, options?: RequestOptions): Promise<ApiResult<T>> {
    return this.request('GET', path, options);
  }
  /** POST a file's bytes as the body — the server sniffs what they really are. */
  postRaw<T>(path: string, bytes: ArrayBuffer, contentType: string): Promise<ApiResult<T>> {
    return this.request('POST', path, { rawBody: bytes, headers: { 'content-type': contentType } });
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

  async request<T>(method: string, path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
    const result = await this.send<T>(method, path, options);
    if (result.ok || result.error.code !== 'HUMAN_CHECK_REQUIRED' || !(await passHumanCheck())) return result;
    return this.send<T>(method, path, options);
  }

  private async countsAsOnline(): Promise<boolean> {
    return (await this.opts.online?.().catch(() => false)) ?? false;
  }

  private async send<T>(method: string, path: string, options: RequestOptions): Promise<ApiResult<T>> {
    // A link's parameter can turn a path into another endpoint's (shared `isPlainPath`); then nothing is sent.
    if (!isPlainPath(path)) return { ok: false, error: { kind: 'client', status: 404, code: 'NOT_FOUND', message: 'not found' } };
    const headers: Record<string, string> = { ...options.headers };
    // A raw body brings its own content-type; JSON is the default for everything else.
    if (options.body !== undefined && options.rawBody === undefined) {
      headers['content-type'] = 'application/json';
    }
    if (MUTATING.has(method)) headers['idempotency-key'] = this.idGenerator();

    const ended = options.once ? null : await this.renewSpent();
    if (ended) return ended;

    const ask = async (): Promise<ApiResult<T> | 'unauthorized'> => {
      const tokens = await this.opts.storage.get();
      const withAuth = tokens
        ? { ...headers, authorization: `Bearer ${tokens.accessToken}` }
        : headers;

      let res: Answer;
      try {
        // A plain GET may already have been asked beside the session check (`prefetch`).
        const early = method === 'GET' && !options.headers ? this.takeEarly(path, tokens?.accessToken) : null;
        res =
          (early && (await early)) ??
          (await this.timedFetch(`${this.opts.baseUrl}${path}`, {
            method,
            headers: withAuth,
            body:
              options.rawBody !== undefined
                ? options.rawBody
                : options.body !== undefined
                  ? JSON.stringify(options.body)
                  : undefined,
          }));
      } catch {
        this.opts.onReach?.(false);
        return UNREACHED;
      }

      this.opts.onReach?.(!NOBODY_THERE.has(res.status));
      // Only a request that carried a token can have an expired one. A 401 without one is the endpoint's answer
      // (usually a wrong password), and its body says which, so do not discard it for a refresh.
      if (res.status === 401 && tokens && !options.once) return 'unauthorized';
      return this.toResult<T>(res);
    };

    // Asked for once more: what was lost on its way, what is being read when no answer came, and when the server's database
    // was away for a moment.
    let waited = false;
    const mayRepeat = method !== 'POST' || options.repeatable === true;
    const attempt = async (): Promise<ApiResult<T> | 'unauthorized'> => {
      const sent = Date.now();
      const result = await ask();
      if (options.once || waited || result === 'unauthorized' || result.ok) return result;
      const soon = Date.now() - sent < LOST_WITHIN_MS;
      const lost = result.error.kind === 'network' && (method === 'GET' || (mayRepeat && soon)) && (await this.countsAsOnline());
      if (!lost && (method !== 'GET' || result.error.code !== BRIEF_OUTAGE_CODE)) return result;
      waited = true;
      await pause(!lost ? briefOutageWaitMs() : soon ? LOST_PAUSE_MS : SILENT_PAUSE_MS);
      return ask();
    };

    const first = await attempt();
    if (first !== 'unauthorized') return first;

    const refreshed = await this.refreshOnce();
    // A refresh that did not reach Hevalo, or that it could not answer, says nothing about the session: keep it
    // and return the network failure.
    if (refreshed === 'unreachable' || refreshed === 'lost') return UNREACHED;
    if (refreshed === 'refused') {
      return this.loggedOut();
    }

    // Replay reuses the identical headers (same Idempotency-Key).
    const second = await attempt();
    if (second !== 'unauthorized') return second;
    return this.loggedOut();
  }

  /**
   * Sign out on the server, revoking the stored refresh token's session so copies stop working. Resolves once the
   * token is put aside, without waiting on the network, and never throws: signing out locally must not depend on the
   * API. Until the server has answered, the token waits in `pendingLogouts` to be sent again.
   */
  async endSession(): Promise<void> {
    const tokens = await this.opts.storage.get();
    if (!tokens) return;
    await this.opts.pendingLogouts?.add(tokens.refreshToken).catch(() => undefined);
    void this.sendLogout(tokens.refreshToken);
  }

  /** Send again every sign-out the server has not heard: as the app starts, and when the phone is back online. */
  sendPendingLogouts(): Promise<void> {
    this.pendingSend ??= (async () => {
      const waiting = (await this.opts.pendingLogouts?.list().catch(() => [])) ?? [];
      for (const token of waiting) await this.sendLogout(token);
    })().finally(() => {
      this.pendingSend = null;
    });
    return this.pendingSend;
  }

  /** One sign-out; once the server has answered it, it stops waiting. */
  private async sendLogout(refreshToken: string): Promise<void> {
    try {
      const res = await this.timedFetch(`${this.opts.baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      // Down, busy or asking for an update has not heard it; any other answer has, as it is the same whatever was sent.
      if (res.status >= 500 || res.status === 429 || res.status === 426) return;
    } catch {
      return;
    }
    await this.opts.pendingLogouts?.remove(refreshToken).catch(() => undefined);
  }

  /** Single-flight: concurrent 401s wait on one refresh call. */
  private refreshOnce(): Promise<Refresh> {
    this.refreshInFlight ??= this.doRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  /** Renews the session. An answer lost on its way is asked for once more: the server makes it again for the token it was sent. */
  private async doRefresh(): Promise<Refresh> {
    let said = await this.renew();
    if (said === 'lost' && (await this.countsAsOnline())) {
      await pause(SILENT_PAUSE_MS);
      said = await this.renew();
    }
    return said;
  }

  private async renew(): Promise<Refresh> {
    const tokens = await this.opts.storage.get();
    if (!tokens) return 'refused';
    let res: Answer;
    try {
      // Everything asked meanwhile waits for this, and it may be asked again, so it waits no longer than a read.
      const init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: tokens.refreshToken }) };
      res = await this.timedFetch(`${this.opts.baseUrl}/auth/refresh`, init, this.opts.timeoutMs ?? READ_WAIT_MS);
    } catch {
      // No network, or no answer in time: tapping a notification offline must not sign anybody out.
      return 'lost';
    }
    // Hevalo down, busy or rate-limiting has not refused the session, nor has an app too old; only its answer about the token counts.
    if (res.status >= 500 || res.status === 429 || res.status === 426) return 'unreachable';
    if (!res.ok) {
      const body = res.body as { code?: string; details?: unknown } | null;
      // Two at once: the session itself is not refused.
      if (body?.code === 'REFRESH_RACED') return 'unreachable';
      const details = res.status === 403 && body?.code === 'ACCOUNT_SUSPENDED' ? suspendedDetails(body.details) : null;
      if (details) this.opts.onSuspended?.(details);
      // Signed out here while this was on its way, the refusal is what was asked for.
      else if ((await this.opts.storage.get())?.refreshToken === tokens.refreshToken) this.opts.onEnded?.();
      return 'refused';
    }
    if (!res.body) return 'unreachable';
    const pair = res.body as TokenPair;
    await this.opts.storage.set(pair);
    this.given = { token: pair.accessToken, at: Date.now() };
    if (this.beside) this.prefetch(this.beside(pair.accessToken), pair.accessToken);
    return 'fresh';
  }

  private async loggedOut<T>(): Promise<ApiResult<T>> {
    await this.opts.storage.clear();
    this.opts.onLogout();
    return {
      ok: false,
      error: { kind: 'unauthorized', message: 'session expired', status: 401 },
    };
  }

  private toResult<T>(res: Answer): ApiResult<T> {
    if (res.ok) return { ok: true, data: res.body as T };

    // Without a body that can be read, the envelope's fields stay undefined.
    const envelope = (res.body ?? {}) as { code?: string; message?: string; requestId?: string; details?: unknown; problem?: unknown; maintenance?: unknown; update?: unknown };

    // Maintenance: its notice goes up over the app. Only a 503 that carries one; a proxy's own 503 is an ordinary server error.
    if (res.status === 503) {
      const notice = maintenanceNoticeOf(envelope);
      if (notice) this.opts.onMaintenance?.(notice);
    }

    // This app too old to be used: the update screen goes up over the app.
    if (res.status === 426 && envelope.code === UPDATE_REQUIRED_CODE) {
      const update = appUpdateOf(envelope);
      if (update?.required) this.opts.onUpdateRequired?.(update);
    }

    // A guest at a door only an account opens: the offer to make one goes up (auth/AccountGate).
    if (res.status === 403 && envelope.code === GUEST_ACCOUNT_CODE) this.opts.onGuestRefused?.();
    if (res.status === 403 && envelope.code === ACCOUNT_HELD) this.opts.onHeld?.();
    if (res.status === 403 && (envelope.code === 'PARENTAL_BLOCKED' || envelope.code === 'PARENTAL_PAUSED' || envelope.code === 'CLOSED_HERE')) {
      this.opts.onParental?.(envelope.code);
    }

    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after'));
      return {
        ok: false,
        error: {
          kind: 'rate_limited',
          code: envelope.code ?? 'RATE_LIMITED',
          message: envelope.message ?? 'too many requests',
          retryAfterSec: Number.isFinite(retryAfter) ? retryAfter : undefined,
          requestId: envelope.requestId,
          status: 429,
          // A lock names its own wait here too (LOCKED's retryAfterSec).
          ...(envelope.details !== undefined ? { details: envelope.details } : {}),
        },
      };
    }

    return {
      ok: false,
      error: {
        kind: res.status >= 500 ? 'server' : 'client',
        code: envelope.code,
        message: envelope.message ?? `request failed (${res.status})`,
        requestId: envelope.requestId,
        status: res.status,
        ...(envelope.details !== undefined ? { details: envelope.details } : {}),
        ...(typeof envelope.problem === 'string' ? { problem: envelope.problem } : {}),
        // A refused picture's reason and review sit beside the code rather than in details.
        ...(res.status === 422 && isPictureRejection(envelope)
          ? {
              rejection: { code: envelope.code, message: envelope.message, reason: envelope.reason, reviewId: envelope.reviewId, decidedBy: envelope.decidedBy },
            }
          : {}),
      },
    };
  }
}
