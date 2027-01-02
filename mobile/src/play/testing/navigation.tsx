/**
 * @react-navigation/native for component tests. `useNavigation` returns a recorder; `useFocusEffect` runs on mount
 * and again on `refocus()` (a tab switch) or `backFromPage()` (a page pushed over the tabs and closed), and is cleaned
 * up on `cover()` (such a page while it stands there), inside `act`; `tapTab()` is a tap on the tab that is open. A screen using `usePreventRemove` is held as the navigator holds it:
 * `backOut()` hands it the action while it prevents removal, else goes back. Wire it with
 * `vi.mock('@react-navigation/native', () => import('…/play/testing/navigation'))`.
 */
import { createContext, useEffect, useLayoutEffect, useState } from 'react';
import { vi } from 'vitest';

/** Told when a page is pushed over the tabs, as the tabs' own screen blurs then. */
const tabsBlurred = new Set<() => void>();
const tabs = {
  addListener(type: string, listener: () => void): () => void {
    if (type !== 'blur') return () => undefined;
    tabsBlurred.add(listener);
    return () => {
      tabsBlurred.delete(listener);
    };
  },
};

/** Told when the tab the screen stands on is tapped. */
const tabTapped = new Set<() => void>();

/** Simulates a tap on the tab that is open. */
export function tapTab(): void {
  tabTapped.forEach((tell) => tell());
}

export const navigation = {
  navigate: vi.fn(),
  replace: vi.fn(),
  popTo: vi.fn(),
  goBack: vi.fn(),
  setParams: vi.fn(),
  setOptions: vi.fn(),
  dispatch: vi.fn(),
  getParent: () => tabs,
  isFocused: () => true,
  addListener(type: string, listener: () => void): () => void {
    if (type !== 'tabPress') return () => undefined;
    tabTapped.add(listener);
    return () => {
      tabTapped.delete(listener);
    };
  },
};

export function useNavigation() {
  return navigation;
}

/** The container's own ref, as a host outside any screen reads it: ready, on no screen, and moving as `navigation` does. */
export const NavigationContainerRefContext = createContext<unknown>({
  isReady: () => true,
  getCurrentRoute: () => undefined,
  navigate: (...args: unknown[]) => navigation.navigate(...args),
  dispatch: (...args: unknown[]) => navigation.dispatch(...args),
});

/** The route a screen is on: a screen under test always has one. */
export const NavigationRouteContext = createContext<unknown>({ key: 'screen', name: 'Screen' });

/** The stack's actions, as plain records a test can read back from `navigation.dispatch`. */
export const StackActions = {
  popTo: (name: string, params?: object) => ({ type: 'POP_TO', payload: { name, params } }),
  pop: (count = 1) => ({ type: 'POP', payload: { count } }),
};

/** Every screen under test with a focus effect, each told when a test returns to it, or covers it. */
const focused = new Set<(front: boolean) => void>();

export function useFocusEffect(effect: () => void | (() => void)): void {
  const [round, setRound] = useState({ front: true });
  useEffect(() => {
    const again = (front: boolean): void => setRound({ front });
    focused.add(again);
    return () => {
      focused.delete(again);
    };
  }, []);
  // Left and returned to: the cleanup runs, then the effect again, as blur and focus do.
  useEffect(() => (round.front ? effect() : undefined), [effect, round]);
}

/** Simulates leaving the screen and coming back, so its focus effects run again. Call inside `act`. */
export function refocus(): void {
  focused.forEach((again) => again(true));
}

/** Simulates a page pushed over the tabs and still there. Call inside `act`. */
export function cover(): void {
  tabsBlurred.forEach((blur) => blur());
  focused.forEach((again) => again(false));
}

/** Simulates a page pushed over the tabs and closed again: the tabs blur, then the screen comes back. Call inside `act`. */
export function backFromPage(): void {
  tabsBlurred.forEach((blur) => blur());
  refocus();
}

/** The screen under test is always in front. */
export function useIsFocused(): boolean {
  return true;
}

type Ask = (e: { data: { action: { type: string } } }) => void;
const held: { prevent: boolean; ask: Ask | null } = { prevent: false, ask: null };

export function usePreventRemove(prevent: boolean, ask: Ask): void {
  // Held from the first layout, so a press right after the screen appears finds it held.
  useLayoutEffect(() => {
    held.prevent = prevent;
    held.ask = ask;
    return () => {
      held.prevent = false;
      held.ask = null;
    };
  });
}

/** Back, as the navigator takes it: to the screen while it prevents removal, else away (`navigation.goBack`). */
export function backOut(type = 'GO_BACK', payload?: object): void {
  if (held.prevent && held.ask) held.ask({ data: { action: { type, ...(payload ? { payload } : {}) } } });
  else navigation.goBack();
}

/** The iOS edge swipe, finished, as the native stack reports it. */
export function swipeBack(): void {
  backOut('POP');
}
