import * as Notifications from 'expo-notifications';
import { Linking, Platform } from 'react-native';
import { PUSH_UNAVAILABLE, toPermissionState, type PushPermissionState } from './permission';

/**
 * The phone's side of notification permission: reading it, asking for it, and opening the phone's settings. When
 * to ask is decided in permission.ts.
 */

/** The Android channel every push but a message lands in; the API names it on each push (push/provider.ts). */
export const ANDROID_CHANNEL_ID = 'default';
/** Messages have a channel of their own: hidden on a locked screen, and silenced apart from the rest in the phone's settings. */
export const ANDROID_MESSAGES_CHANNEL_ID = 'messages';

/** What the phone's settings call this app's two Android channels, in the reader's language. */
export interface ChannelNames {
  all: string;
  messages: string;
}

/** Push exists on the phone builds only; the web build has no token to give. */
export function pushSupported(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export async function readPermission(): Promise<PushPermissionState> {
  if (!pushSupported()) return PUSH_UNAVAILABLE;
  try {
    return toPermissionState(await Notifications.getPermissionsAsync());
  } catch {
    return PUSH_UNAVAILABLE;
  }
}

/**
 * The Android notification channels, named in the reader's language (the phone's settings list them). Android 13
 * shows no permission prompt until an app has a channel, so they are created before asking. Default importance: a
 * sound and a place in the shade, never a heads-up banner.
 */
export async function ensureChannel(names: ChannelNames): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: names.all,
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    await Notifications.setNotificationChannelAsync(ANDROID_MESSAGES_CHANNEL_ID, {
      name: names.messages,
      importance: Notifications.AndroidImportance.DEFAULT,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
  } catch {
    // Without it the system's own fallback channel is used; nothing to tell anyone.
  }
}

const granted = new Set<() => void>();

/** Called when this app has just been allowed to notify; PushRegistration then registers the phone. */
export function onPermissionGranted(listener: () => void): () => void {
  granted.add(listener);
  return () => {
    granted.delete(listener);
  };
}

/** Show the system prompt, and say what came of it. Only ever called from a tap. */
export async function requestPermission(channels: ChannelNames): Promise<PushPermissionState> {
  if (!pushSupported()) return PUSH_UNAVAILABLE;
  await ensureChannel(channels);
  let state: PushPermissionState;
  try {
    state = toPermissionState(await Notifications.requestPermissionsAsync());
  } catch {
    state = await readPermission();
  }
  if (state.status === 'granted') for (const listener of [...granted]) listener();
  return state;
}

/** This app's page in the phone's settings, where a "no" to the system prompt can be changed. */
export function openPhoneSettings(): void {
  void Linking.openSettings().catch(() => undefined);
}
