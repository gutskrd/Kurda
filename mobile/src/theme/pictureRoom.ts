import { AppState, Platform } from 'react-native';
import { Image } from 'expo-image';

/**
 * How many pictures from the internet an iPhone keeps ready in memory. The picture library keeps each one it has shown at
 * its full size, without a limit and also while Hevalo is not looked at, and an app that holds much in the background is the
 * first a phone ends: it then opens from nothing the next time. They all stay on the phone, so one that was let go is only
 * read again, and those on the page that stands are never taken from it. Android's side of the library does both by itself.
 */

/** Room for the fullest page, the shop, one and a half times. */
const ROOM_BYTES = 64 * 1024 * 1024;

export function keepRoomForPictures(): void {
  if (Platform.OS !== 'ios') return;
  Image.configureCache({ maxMemoryCost: ROOM_BYTES });
  AppState.addEventListener('change', (state) => {
    if (state === 'background') void Image.clearMemoryCache().catch(() => false);
  });
}
