import { AccessibilityInfo } from 'react-native';
import { phoneSetting, usePhoneSetting } from './phoneSetting';

const LESS = phoneSetting(
  false,
  (tell) => void AccessibilityInfo.isReduceTransparencyEnabled?.().then(tell, () => undefined),
  (tell) => AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', tell),
);

/** Whether the reader asked for less transparency (iOS): glass is then drawn solid, and nothing lenses what is under it. */
export function useReduceTransparency(): boolean {
  return usePhoneSetting(LESS);
}
