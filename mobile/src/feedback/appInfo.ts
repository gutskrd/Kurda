import { appVersionHeader, type AppPlatform } from '@kurda/shared';
import appJson from '../../app.json';

/**
 * What the feedback inbox and store prompt need to know about the app, read from app.json. The phone has no
 * over-the-air updates (expo-updates is not installed), so that version is the one running, and "once per app
 * version" means once per store release.
 */
interface AppJson {
  expo: { version?: string; ios?: { appStoreUrl?: string }; android?: { package?: string; playStoreUrl?: string } };
}

const config = (appJson as AppJson).expo;

export const APP_VERSION: string = config.version ?? '0.0.0';

/**
 * The running binary's build number (CFBundleVersion on iOS, the version code on Android), or null. It is not in
 * app.json because store builds are numbered remotely. It is read from the Application native module, which every
 * build carries as a dependency of the notifications package, directly from the native module registry rather
 * than the package's JavaScript, which this app does not list. Where the module is missing (tests, the web
 * preview) it is null.
 */
export function nativeBuildNumber(
  modules: Record<string, unknown> | undefined = (globalThis as { expo?: { modules?: Record<string, unknown> } }).expo?.modules,
): string | null {
  try {
    const build = (modules?.ExpoApplication as { nativeBuildVersion?: unknown } | undefined)?.nativeBuildVersion;
    return typeof build === 'string' && build.trim() ? build.trim() : typeof build === 'number' ? String(build) : null;
  } catch {
    return null;
  }
}

export function appPlatform(os: string): AppPlatform {
  return os === 'ios' ? 'ios' : os === 'android' ? 'android' : 'web';
}

/**
 * Where "Rate Hevalo" goes: the store page at its review section (`action=write-review` on the App Store, the
 * reviews on Google Play). Null until the store addresses are set in app.json (`expo.ios.appStoreUrl`,
 * `expo.android.playStoreUrl`), and the row is hidden until then.
 */
export function rateUrl(
  os: string,
  urls: { ios?: string; android?: string } = { ios: config.ios?.appStoreUrl, android: config.android?.playStoreUrl },
): string | null {
  const add = (url: string, param: string) => `${url}${url.includes('?') ? '&' : '?'}${param}`;
  if (os === 'ios' && urls.ios?.startsWith('https://')) return add(urls.ios, 'action=write-review');
  if (os === 'android' && urls.android?.startsWith('https://')) return add(urls.android, 'showAllReviews=true');
  return null;
}

/** What the app names itself as on every request (shared app-update.ts), so the server can ask an old one to update; null on the web preview. */
export function appVersionTag(os: string, version: string = APP_VERSION): string | null {
  const platform = appPlatform(os);
  return platform === 'web' ? null : appVersionHeader(platform, version);
}

/**
 * Where "Update" goes: the store page set in app.json, or on Android the page its package names. Null on an iPhone
 * until `expo.ios.appStoreUrl` is filled in, since the App Store address carries an id only known once the app is listed.
 */
export function storeUrl(
  os: string,
  urls: { ios?: string; android?: string; androidPackage?: string } = {
    ios: config.ios?.appStoreUrl,
    android: config.android?.playStoreUrl,
    androidPackage: config.android?.package,
  },
): string | null {
  if (os === 'ios') return urls.ios?.startsWith('https://') ? urls.ios : null;
  if (os !== 'android') return null;
  if (urls.android?.startsWith('https://')) return urls.android;
  return urls.androidPackage ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(urls.androidPackage)}` : null;
}
