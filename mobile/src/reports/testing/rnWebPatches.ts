import { AccessibilityInfo } from 'react-native';

/** Whoever listens for Reduce Motion at the moment. */
const hearing = new Set<(on: boolean) => void>();

/**
 * Where react-native-web differs from the phone in a way a component relies on: `AccessibilityInfo.addEventListener`
 * may return no subscription on the web, and a screen reader counts as on there unless it is said to be off.
 * `reduceMotion` and `screenReader` are what the "device" is set to. Call it at the top of a component test, after the
 * mocks; called again in the middle of one, in `act`, it is the setting being changed while the app is open.
 */
export function patchReactNativeWeb({ reduceMotion = false, screenReader }: { reduceMotion?: boolean; screenReader?: boolean } = {}): void {
  const info = AccessibilityInfo as unknown as Record<string, unknown>;
  info.addEventListener = (event: string, hear: (on: boolean) => void) => {
    if (event === 'reduceMotionChanged') hearing.add(hear);
    return { remove: () => void hearing.delete(hear) };
  };
  info.isReduceMotionEnabled = async () => reduceMotion;
  if (screenReader !== undefined) info.isScreenReaderEnabled = async () => screenReader;
  info.announceForAccessibility = () => undefined;
  for (const hear of [...hearing]) hear(reduceMotion);
}
