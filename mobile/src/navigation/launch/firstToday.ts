import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { localDay } from '../../garden/visits';
import { deviceStore } from '../../keyboard/deviceStore';
import { pushSupported } from '../../push/device';

const KEY = 'hevalo_opened_v1';

/** How long the phone has to answer, so an answer that never comes cannot keep the app shut. */
const ANSWER_MS = 400;

/** Whether someone came for something of their own: a link or a notification they tapped. */
async function broughtHere(): Promise<boolean> {
  // A browser always has an address, which says nothing about how someone came.
  if (Platform.OS !== 'web' && (await Linking.getInitialURL())) return true;
  return pushSupported() && Notifications.getLastNotificationResponse() !== null;
}

async function read(now: Date): Promise<boolean> {
  const today = localDay(now);
  if ((await deviceStore.get(KEY)) === today) return false;
  await deviceStore.set(KEY, today);
  return !(await broughtHere());
}

/**
 * Whether this is the day's first opening, the one that is shown to its end, and notes it. Any other opening makes way
 * as soon as the app is ready, and so does one that follows a link or a notification, or whose answer comes too late.
 */
export function firstOpenToday(now = new Date()): Promise<boolean> {
  return new Promise((answer) => {
    const say = (first: boolean): void => {
      clearTimeout(late);
      answer(first);
    };
    const late = setTimeout(() => say(false), ANSWER_MS);
    read(now).then(say, () => say(false));
  });
}
