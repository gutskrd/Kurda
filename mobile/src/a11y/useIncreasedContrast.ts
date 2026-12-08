import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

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

/** The live setting, updated if it changes while the app is open. */
export function useIncreasedContrast(): boolean {
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!SETTING) return undefined;
    let mounted = true;
    SETTING.read().then(
      (value) => {
        if (mounted) setOn(value);
      },
      () => undefined,
    );
    const subscription = AccessibilityInfo.addEventListener?.(SETTING.event, (value: boolean) => setOn(value));
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  return on;
}
