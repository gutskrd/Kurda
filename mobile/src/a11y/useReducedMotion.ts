import { AccessibilityInfo } from 'react-native';
import { phoneSetting, usePhoneSetting } from './phoneSetting';

const REDUCED = phoneSetting(
  false,
  (tell) => void AccessibilityInfo.isReduceMotionEnabled().then(tell, () => undefined),
  // react-native-web returns no subscription where the browser has no matchMedia.
  (tell) => AccessibilityInfo.addEventListener('reduceMotionChanged', tell),
);

/** Reads the setting as the app starts (index.ts), so the first screens already know it rather than animating in full. */
export const readReducedMotion = (): void => REDUCED.ask();

/** The live Reduce Motion setting, updated if it changes while the app is open. */
export function useReducedMotion(): boolean {
  return usePhoneSetting(REDUCED);
}

/** How a Modal page comes up: sliding from the bottom, or fading in under Reduce Motion. */
export function useModalSlide(): 'slide' | 'fade' {
  return useReducedMotion() ? 'fade' : 'slide';
}
