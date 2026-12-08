import { Platform } from 'react-native';

/** The parts of the in-app browser the app uses. */
export interface InAppBrowser {
  openBrowserAsync: typeof import('expo-web-browser').openBrowserAsync;
  WebBrowserPresentationStyle: typeof import('expo-web-browser').WebBrowserPresentationStyle;
}

let browser: InAppBrowser | null | undefined;

/**
 * The phone's in-app browser, or null on the web. Required rather than imported: a build from before it was added has no
 * native side for it, and loading it there throws, so such a phone goes on opening pages in its own browser instead.
 */
export function inAppBrowser(): InAppBrowser | null {
  if (browser !== undefined) return browser;
  browser = null;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return browser;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    browser = require('expo-web-browser') as InAppBrowser;
  } catch {
    browser = null;
  }
  return browser;
}
