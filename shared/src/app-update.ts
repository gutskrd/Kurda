/**
 * Asking people to update the phone app. A superadmin sets, per store, the oldest version that may still be used and
 * the newest one in the store. The app names its own version on every request (`APP_VERSION_HEADER`); one older than
 * the oldest allowed is answered 426 UPDATE_REQUIRED and shows the update screen in place of everything, and one older
 * than the newest is offered the update once in a while and can carry on. Requests without the header (the website, an
 * app from before it) are never stopped.
 */

/** The stores the phone app comes from. */
export const APP_UPDATE_PLATFORMS = ['ios', 'android'] as const;
export type AppUpdatePlatform = (typeof APP_UPDATE_PLATFORMS)[number];

/** The request header the phone app names itself in, as `ios/1.4.0`. */
export const APP_VERSION_HEADER = 'x-app-version';

/** The error code of a request from an app too old to be used. */
export const UPDATE_REQUIRED_CODE = 'UPDATE_REQUIRED';

/** How long an app that was offered an update and said "Not now" waits before it is offered again. */
export const UPDATE_OFFER_AGAIN_DAYS = 7;

/** One store's versions; null leaves that part off. */
export interface AppVersionRule {
  /** the oldest version that may still be used */
  minimum: string | null;
  /** the newest version in the store */
  latest: string | null;
}

export type AppVersionSettings = Record<AppUpdatePlatform, AppVersionRule>;

/** What an app is told about updating: it must before going on, or it may. */
export interface AppUpdate {
  required: boolean;
  /** the newest version in the store, when set */
  latest: string | null;
}

const VERSION = /^\d{1,4}(\.\d{1,4}){0,2}$/;

/** A version as the stores number them: one to three whole numbers joined by dots, such as 1.4 or 1.4.2. */
export function isAppVersion(value: unknown): value is string {
  return typeof value === 'string' && VERSION.test(value);
}

/** Below zero when `a` is older than `b`, zero when the same, above zero when newer; 1.4 and 1.4.0 are the same. */
export function compareAppVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export function appVersionHeader(platform: AppUpdatePlatform, version: string): string {
  return `${platform}/${version}`;
}

/** The store and version an app named in `APP_VERSION_HEADER`; null for anything else. */
export function parseAppVersionHeader(value: unknown): { platform: AppUpdatePlatform; version: string } | null {
  if (typeof value !== 'string' || value.length > 32) return null;
  const [platform, version, ...rest] = value.split('/');
  if (rest.length || !(APP_UPDATE_PLATFORMS as readonly string[]).includes(platform ?? '') || !isAppVersion(version)) return null;
  return { platform: platform as AppUpdatePlatform, version };
}

/** What the app at `version` is told under `rule`: null when it is up to date or nothing is set. */
export function appUpdateFor(version: string, rule: AppVersionRule): AppUpdate | null {
  const latest = rule.latest && isAppVersion(rule.latest) ? rule.latest : null;
  if (rule.minimum && isAppVersion(rule.minimum) && compareAppVersions(version, rule.minimum) < 0) return { required: true, latest };
  if (latest && compareAppVersions(version, latest) < 0) return { required: false, latest };
  return null;
}

/** What is wrong with one store's versions, for the admin; null when they are fine. */
export function appVersionRuleProblem(rule: AppVersionRule): string | null {
  if (rule.minimum !== null && !isAppVersion(rule.minimum)) return 'the oldest allowed version needs to look like 1.4 or 1.4.2';
  if (rule.latest !== null && !isAppVersion(rule.latest)) return 'the newest version needs to look like 1.4 or 1.4.2';
  if (rule.minimum && rule.latest && compareAppVersions(rule.minimum, rule.latest) > 0) return 'the oldest allowed version cannot be newer than the newest';
  return null;
}

/** The update in an API answer (a 426 body, or `GET /status`); null when there is none or it is malformed. */
export function appUpdateOf(body: unknown): AppUpdate | null {
  if (typeof body !== 'object' || body === null) return null;
  const u = (body as { update?: unknown }).update as Partial<AppUpdate> | null | undefined;
  if (typeof u !== 'object' || u === null || typeof u.required !== 'boolean') return null;
  return { required: u.required, latest: isAppVersion(u.latest) ? u.latest : null };
}
