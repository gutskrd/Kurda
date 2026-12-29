import { hide, preventAutoHideAsync, setOptions } from 'expo-splash-screen';

/** The longest the native splash stays when nothing takes over from it. */
const LONGEST_MS = 6000;

/**
 * Keeps the native splash until the opening's own picture can be drawn (useLaunch.ts). Pictures are read beside the
 * screen's work, so an opening shown at once would begin with an empty tile. Called as the app's code starts.
 */
export function holdSplash(): void {
  void preventAutoHideAsync().catch(() => undefined);
  // Android fades it off, briefly, as the same picture stands under it.
  setOptions({ duration: 120 });
  setTimeout(hide, LONGEST_MS);
}

export { hide as letSplashGo };
