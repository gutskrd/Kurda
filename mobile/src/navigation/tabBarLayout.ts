import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../theme/tokens';
import { useMeasuredTabBarRoom } from './tabRoom';

/**
 * Tab bar geometry, in one place so the bar and the scrollable tab screens agree on how much bottom space to reserve.
 */
/** The bar's own height, as on the website: a glyph alone, with room round it for the capsule behind the tab you are on. */
export const TAB_BAR_HEIGHT = 56;

/** How far in from the screen's sides the bar floats: the page's own gutter, so it lines up with the cards above it. */
export const TAB_BAR_SIDE = 16;

/**
 * How far above the screen's bottom edge the bar floats: just over the home indicator where there is one (most of its
 * 34pt is empty and the bar may sit in it), and a small margin up from the edge where there is none.
 */
export function tabBarLift(bottomInset: number): number {
  return Math.max(bottomInset - 8, 12);
}

/**
 * Whether the tabs sit on the system's own tab bar (TabShell.native.tsx) rather than the app's floating one, which the
 * web build keeps (TabShell.tsx).
 */
export const SYSTEM_TAB_BAR = Platform.OS === 'ios' || Platform.OS === 'android';

/** The system bar's usual height over the home indicator, until a tab has measured the real one. */
export const SYSTEM_BAR_GUESS = Platform.OS === 'ios' ? 49 : 80;

/**
 * Bottom padding a scrollable tab screen needs so its last row clears the tab bar, with a little air over it. Each tab
 * on the system bar has a safe area of its own that already reaches over the bar.
 */
export function useTabBarInset(): number {
  const insets = useSafeAreaInsets();
  return (SYSTEM_TAB_BAR ? insets.bottom : tabBarLift(insets.bottom) + TAB_BAR_HEIGHT) + spacing.md;
}

/** How far up from the screen's bottom edge the tab bar reaches, for what floats over the tabs (gifts/BagNews.tsx). */
export function useTabBarRoom(): number {
  const insets = useSafeAreaInsets();
  const measured = useMeasuredTabBarRoom();
  if (!SYSTEM_TAB_BAR) return tabBarLift(insets.bottom) + TAB_BAR_HEIGHT;
  return measured ?? insets.bottom + SYSTEM_BAR_GUESS;
}

/** Top padding a custom-header screen needs so its header clears the status bar and the notch or Dynamic Island. */
export function useScreenTopInset(): number {
  const insets = useSafeAreaInsets();
  return insets.top + spacing.md;
}

/**
 * Bottom padding for the last thing on a screen the tab bar is not over (a lesson's Check button, a chat's composer),
 * so it clears the home indicator; never less than `min`. While the keyboard is up there is no inset, since the
 * indicator is under the keyboard.
 */
export function useScreenBottomInset(min: number): number {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardShown();
  return keyboard ? min : Math.max(insets.bottom, min);
}

/**
 * The same for a page that rises with the keyboard (theme/KeyboardFollow): `bottom` stays as it is, so nothing in the bar
 * moves within it, and `behind` is the part of it that goes behind the keyboard, leaving `min`.
 */
export function useBarRoom(min: number): { bottom: number; behind: number } {
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, min);
  return { bottom, behind: bottom - min };
}

/** How tall the on-screen keyboard stands, 0 while it is down; from the moment it starts to rise on iOS, once it is up on Android. */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setHeight(e?.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

/** Whether the on-screen keyboard is up — from the moment it starts to rise on iOS, once it is up on Android. */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setShown(true));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}
