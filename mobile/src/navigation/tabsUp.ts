import { Platform } from 'react-native';
import type { InitialState } from '@react-navigation/native';

/**
 * A page put on the tabs in the same moment as the tabs themselves, by a link or a notification that starts the app,
 * gets its title bar too high on an iPhone, and keeps it there. So such a page waits until the tabs are on the screen.
 * Elsewhere it need not, and Android never says that the first screen of a stack has come.
 */

/** The tabs are up well within this; past it the page opens anyway. */
const LIMIT_MS = Platform.OS === 'ios' ? 1000 : 0;

let up = false;
const waiting = new Set<() => void>();

/** The tabs are on the screen. */
export function tabsAreUp(): void {
  up = true;
  for (const run of [...waiting]) run();
}

/** The screens they stood on are gone; the next ones say so again. */
export function tabsAreGone(): void {
  up = false;
}

/** Runs `open` once the tabs are on the screen, and returns its cancel. */
export function whenTabsUp(open: () => void): () => void {
  const cancel = (): void => {
    clearTimeout(timer);
    waiting.delete(run);
  };
  const run = (): void => {
    cancel();
    open();
  };
  const timer = setTimeout(run, LIMIT_MS);
  if (up) run();
  else waiting.add(run);
  return cancel;
}

/** The start of a stack that is opened again as it was: its tabs alone, when pages stood on them. */
export function tabsOf(state: InitialState | undefined): InitialState | undefined {
  const first = state?.routes[0];
  return first?.name === 'Tabs' && state!.routes.length > 1 ? { index: 0, routes: [first] } : state;
}
