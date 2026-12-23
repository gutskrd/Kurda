import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { pushSupported } from '../../push/device';

const KEY = 'kurda_opened_v1';

interface Store {
  getItem(key: string): Promise<string | null> | string | null;
  setItem(key: string, value: string): Promise<void> | void;
}

function store(): Store | null {
  if (Platform.OS === 'web') return globalThis.localStorage ?? null;
  // Loaded on the phone only: the web build never evaluates the native module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@react-native-async-storage/async-storage').default as Store;
}

const dayOf = (now: Date): string => `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

/** Whether someone came for something of their own: a link or a notification they tapped. */
async function broughtHere(): Promise<boolean> {
  if (await Linking.getInitialURL()) return true;
  return pushSupported() && Notifications.getLastNotificationResponse() !== null;
}

/**
 * Whether this is the day's first opening, the one that is shown to its end, and notes it. Any other opening makes way
 * as soon as the app is ready, and so does one that follows a link or a notification, or whose answer cannot be read.
 */
export async function firstOpenToday(now = new Date()): Promise<boolean> {
  try {
    const kept = store();
    const today = dayOf(now);
    if (!kept || (await kept.getItem(KEY)) === today) return false;
    await kept.setItem(KEY, today);
    return !(await broughtHere());
  } catch {
    return false;
  }
}
