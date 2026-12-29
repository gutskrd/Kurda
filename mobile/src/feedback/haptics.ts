import { AppState, Platform } from 'react-native';
import { PRESS_GAP_MS, createPacer, type HapticEvent } from './hapticPacing';
import { loadVibrationPref, vibrationOn } from './vibrationPref';

export type { HapticEvent } from './hapticPacing';

/**
 * The phone's haptics, by meaning: screens say what happened (`haptic('correct')`) and the feel is chosen here.
 *
 *   press      a soft thud for any press with no meaning of its own; theme/Pressable adds it after the handler
 *   strike     a typewriter key's crisp knock, while writing in its face (writing/typewriterFeel.ts)
 *   select     a selection tick: a choice changing (segment, chip, radio, picker, stepper, switch, tab)
 *   hold       a soft thud as something held gives: its menu opens, or it comes up under the finger; theme/Pressable adds it
 *   tap        a light impact: something landing or sent (a sheet settling, a banner arriving, a message, post or like)
 *   correct    system success: a right answer, an outcome
 *   wrong      system warning (Android's reject): a wrong answer, never the harsh error, since learners miss to learn
 *   celebrate  system success, once: a lesson finished, a goal met, a streak kept, a new level, rank or badge
 *   error      system error (Android's reject): something asked for failed and is in the way
 *
 * Scrolling, typing and anything that happens by itself stay still. A buzz is dropped when paced out (`hapticPacing.ts`),
 * while backgrounded, or with Settings → Vibration off; without the native module (web, tests) every call is a no-op.
 */

type Driver = (event: HapticEvent) => void;

interface ExpoHaptics {
  selectionAsync(): Promise<void>;
  impactAsync(style: string): Promise<void>;
  notificationAsync(type: string): Promise<void>;
  performAndroidHapticsAsync(type: string): Promise<void>;
}

let module: ExpoHaptics | null | undefined;
function expoHaptics(): ExpoHaptics | null {
  if (module !== undefined) return module;
  module = null;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return module;
  try {
    // Required rather than imported: the web bundle and tests must never evaluate a native module, and an old
    // binary has none.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    module = require('expo-haptics') as ExpoHaptics;
  } catch {
    module = null;
  }
  return module;
}

/** A native promise that may reject (no module in this binary, or a type this Android lacks). */
function quietly(run: () => Promise<void> | undefined, fallback?: () => Promise<void> | undefined): void {
  try {
    const p = run();
    p?.catch(() => {
      try {
        fallback?.()?.catch(() => undefined);
      } catch {
        // Nothing to feel, and nothing worth saying about it.
      }
    });
  } catch {
    // as above
  }
}

/**
 * On Android the light ones use the view's haptic feedback rather than the vibration motor: it is crisper,
 * matches the system controls and follows the "touch feedback" setting. Notification patterns are the same on
 * both platforms.
 */
const nativeDriver: Driver = (event) => {
  const h = expoHaptics();
  if (!h) return;
  const android = Platform.OS === 'android';
  switch (event) {
    case 'press':
    case 'hold':
      // The softest impact iOS has; Android's context click, or a key's click where that type is missing. Android's own
      // long press is its heavy click, too hard for something people do all day.
      return android
        ? quietly(() => h.performAndroidHapticsAsync('context-click'), () => h.performAndroidHapticsAsync('virtual-key'))
        : quietly(() => h.impactAsync('soft'));
    case 'strike':
      // iOS's rigid impact is its shortest and sharpest, as a type bar's knock is; Android has a keyboard key's own
      // feedback, which matches the keys under the finger, and a light knock where a view cannot give it.
      return android
        ? quietly(() => h.performAndroidHapticsAsync('keyboard-tap'), () => h.impactAsync('light'))
        : quietly(() => h.impactAsync('rigid'));
    case 'select':
      return android ? quietly(() => h.performAndroidHapticsAsync('clock-tick')) : quietly(() => h.selectionAsync());
    case 'tap':
      return android ? quietly(() => h.performAndroidHapticsAsync('virtual-key')) : quietly(() => h.impactAsync('light'));
    case 'correct':
      // "confirm" is Android 11 and later; before that, the plain key click.
      return android
        ? quietly(() => h.performAndroidHapticsAsync('confirm'), () => h.performAndroidHapticsAsync('virtual-key'))
        : quietly(() => h.notificationAsync('success'));
    case 'wrong':
      // Android's own "reject" (11 and later) is crisp where the motor's warning pattern buzzes; older phones keep that.
      return android
        ? quietly(() => h.performAndroidHapticsAsync('reject'), () => h.notificationAsync('warning'))
        : quietly(() => h.notificationAsync('warning'));
    case 'celebrate':
      // The one rich pattern, kept for the rare big moment on both platforms.
      return quietly(() => h.notificationAsync('success'));
    case 'error':
      return android
        ? quietly(() => h.performAndroidHapticsAsync('reject'), () => h.notificationAsync('error'))
        : quietly(() => h.notificationAsync('error'));
  }
};

let driver: Driver = nativeDriver;
const pacer = createPacer();
const listeners = new Set<(event: HapticEvent) => void>();
let started = false;
// Every buzz asked for, felt or not, so a press can tell whether its handler already said something (`pressFelt`).
let asked = 0;
// Presses keep a pace of their own, out of the shared rules, so a press never holds back a buzz that means more.
let lastPress = Number.NEGATIVE_INFINITY;
let lastFelt = Number.NEGATIVE_INFINITY;

function forgetPacing(): void {
  pacer.reset();
  lastPress = Number.NEGATIVE_INFINITY;
  lastFelt = Number.NEGATIVE_INFINITY;
}

function start(): void {
  if (started) return;
  started = true;
  void loadVibrationPref().catch(() => undefined);
}

function inForeground(): boolean {
  // Unknown (very early, or a platform that does not say) counts as in front.
  const state = AppState.currentState as string | null | undefined;
  return state == null || state === 'active' || state === 'unknown';
}

// Read the stored switch as soon as this loads, which index.ts makes the app's start, so the first buzz already knows.
start();

/** Feel `event`, if it may be felt now. */
export function haptic(event: HapticEvent): void {
  start();
  asked += 1;
  if (!vibrationOn() || !inForeground()) return;
  const now = Date.now();
  if (event === 'press') {
    if (now - lastPress < PRESS_GAP_MS || now - lastFelt < PRESS_GAP_MS) return;
    lastPress = now;
  } else {
    if (!pacer.allow(event, now)) return;
    lastFelt = now;
  }
  for (const l of listeners) l(event);
  driver(event);
}

/** Runs a press's handler, then a soft `press` unless the handler asked for a haptic of its own, so nothing buzzes twice. */
export function pressFelt(run: () => void): void {
  const before = asked;
  run();
  if (asked === before) haptic('press');
}

/** Runs a hold's handler as `pressFelt` does a press's, with the soft thud of something held. */
export function holdFelt(run: () => void): void {
  const before = asked;
  run();
  if (asked === before) haptic('hold');
}

/** Said by a handler whose press or hold is felt otherwise, or not at all (the end of a drag), so that nothing is added for it. */
export function stayStill(): void {
  asked += 1;
}

/** Notified of every buzz that was felt, after the rules above; for tests only. */
export function onHaptic(listener: (event: HapticEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Replace what a buzz does and reset the pacing; returns a function that restores it. For tests. */
export function setHapticDriver(next: Driver | null): () => void {
  const before = driver;
  driver = next ?? nativeDriver;
  forgetPacing();
  return () => {
    driver = before;
    forgetPacing();
  };
}

/** Forget the pacing so far — between tests, which each start with a quiet phone. */
export function resetHaptics(): void {
  forgetPacing();
}

/**
 * A pull-to-refresh `onRefresh` with a haptic when the list is pulled past its release point. Not on iOS, whose
 * refresh control already ticks there; Android's is silent, so the tick is ours.
 */
export function refreshFelt(refresh: () => void): () => void {
  return () => {
    if (Platform.OS !== 'ios') haptic('tap');
    refresh();
  };
}
