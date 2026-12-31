import { AccessibilityInfo, Platform } from 'react-native';
import { phoneSetting, usePhoneSetting } from './phoneSetting';

/**
 * The system's ask for stronger contrast: Increase Contrast on iPhone, high-contrast text on Android; none elsewhere.
 * Read only where the build has the reader, as with Reduce Transparency, so an older runtime simply never asks.
 */
const SETTING =
  Platform.OS === 'ios'
    ? { read: () => AccessibilityInfo.isDarkerSystemColorsEnabled?.() ?? Promise.resolve(false), event: 'darkerSystemColorsChanged' as const }
    : Platform.OS === 'android'
      ? { read: () => AccessibilityInfo.isHighTextContrastEnabled?.() ?? Promise.resolve(false), event: 'highTextContrastChanged' as const }
      : null;

const MORE = phoneSetting(
  false,
  (tell) => void SETTING?.read().then(tell, () => undefined),
  (tell) => (SETTING ? AccessibilityInfo.addEventListener?.(SETTING.event, tell) : undefined),
);

/** The live setting, updated if it changes while the app is open. */
export function useIncreasedContrast(): boolean {
  return usePhoneSetting(MORE);
}
