import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';

/**
 * The options every native stack in the app shares: no bar of its own, the
 * theme's background behind a transition so no white frame flashes, no slide
 * under Reduce Motion, and a screen that is covered or left letting go of its
 * own keyboard (iOS; Android does it by itself).
 */
export function stackOptions(reduceMotion: boolean, background: string): NativeStackNavigationOptions {
  return {
    headerShown: false,
    contentStyle: { backgroundColor: background },
    animation: reduceMotion ? 'none' : 'default',
    keyboardHandlingEnabled: true,
  };
}

/** The pages presented over the app, which close with an ✕. */
export const OVER_APP: ReadonlySet<string> = new Set([
  'Lesson',
  'NextLesson',
  'Practice',
  'JumpTest',
  'RoadBuilder',
  'Plus',
  'Quests',
  'Compose',
  'Roj',
  'RojMake',
  'JointStart',
  'Joint',
  'FriendCode',
  'ScanCode',
  'ClaimAccount',
  'SignIn',
]);

/** Where a page stands in its stack, as the stack tells a page's options. */
interface Place {
  route: { key: string };
  navigation: { getState(): { routes: readonly { key: string; name: string }[] } };
}

/**
 * A pushed page: the system's own slide, so a swipe from the edge carries the page under the finger and lets go of it
 * where the finger does. Opened from a page over the app it is presented over that one, since an iPhone would slide it
 * in underneath, out of sight.
 */
export function card({ route, navigation }: Place): NativeStackNavigationOptions {
  const { routes } = navigation.getState();
  const below = routes.slice(0, routes.findIndex((r) => r.key === route.key));
  return { presentation: below.some((r) => OVER_APP.has(r.name)) ? 'fullScreenModal' : 'card' };
}

/** A pushed page whose swipe back would leave a game or round under way. */
export const heldCard = (place: Place): NativeStackNavigationOptions => ({ ...card(place), gestureEnabled: false });
