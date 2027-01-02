import { Platform, TurboModuleRegistry } from 'react-native';

/**
 * Wakes the phone's own part of the gesture library before the first page is drawn. On Android the view that holds the
 * whole app needs a number that part gives out, and ends the app without it. The library counts on the part being loaded
 * with the rest of it, while Hevalo loads everything only as it is first used.
 */
export function wakeGestures(): void {
  if (Platform.OS === 'android') TurboModuleRegistry.get('RNGestureHandlerModule');
}
