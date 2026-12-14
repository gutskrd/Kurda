import { createPacer } from '@kurda/shared';
import { PRESSABLE } from './press';

/**
 * Touch feedback on the website: a soft tick for a press, and the three moments that carry meaning on their own (a
 * right answer, a wrong one, a celebration). Android browsers drive the motor with `navigator.vibrate`; Safari on an
 * iPhone has no such call but plays the system's light tick when a switch is flipped, so a hidden switch is flipped
 * there instead, which only works inside a press. Felt only on a touch screen, with the page in front and Settings →
 * Vibration on, paced as on the phone app (shared haptics.ts), whose finer taps live in mobile/src/feedback/haptics.ts.
 */
export type WebHapticEvent = 'tap' | 'correct' | 'wrong' | 'celebrate';

/** Milliseconds on, off, on; short, because the motor runs at full strength. A tap is the shortest a motor still feels. */
export const PATTERNS: Readonly<Record<WebHapticEvent, number | number[]>> = {
  tap: 8,
  correct: 14,
  wrong: [10, 70, 14],
  celebrate: [18, 60, 26],
};

const KEY = 'hevalo_vibration';
const pacer = createPacer();
/** True while the hidden switch is flipped, so its own click is never taken for a press. */
let ticking = false;

function coarse(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;
}

/** Whether this device can buzz: a touch screen with a browser that offers it. */
export function canVibrate(): boolean {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
    return coarse();
  } catch {
    return false;
  }
}

/** Safari's switch control, whose flip the iPhone answers with a tick; nowhere else needs it. */
function canTick(): boolean {
  try {
    return !canVibrate() && typeof HTMLInputElement !== 'undefined' && 'switch' in HTMLInputElement.prototype && coarse();
  } catch {
    return false;
  }
}

/** Whether a press can be felt here at all, by either way; Settings shows its switch only then. */
export function canFeel(): boolean {
  return canVibrate() || canTick();
}

/** Settings → Vibration; on unless turned off on this device. */
export function vibrationOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setVibration(on: boolean): void {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, 'off');
  } catch {
    // Private browsing without storage: the choice lasts as long as the page.
  }
}

/** Flips a switch nobody sees, out of the page's own event handling, for the iPhone's tick. */
function tick(): void {
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.tabIndex = -1;
  input.setAttribute('switch', '');
  const stop = (e: Event): void => e.stopPropagation();
  label.addEventListener('click', stop);
  input.addEventListener('click', stop);
  label.append(input);
  document.head.append(label);
  ticking = true;
  try {
    label.click();
  } finally {
    ticking = false;
    label.remove();
  }
}

/** Buzzes for `event` if this device can and the reader has not turned it off. */
export function haptic(event: WebHapticEvent): void {
  const vibrates = canVibrate();
  if ((!vibrates && !canTick()) || !vibrationOn()) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  if (!pacer.allow(event, Date.now())) return;
  try {
    if (vibrates) navigator.vibrate(PATTERNS[event]);
    else tick();
  } catch {
    // A browser may refuse (no user gesture yet, a policy); that is not an error.
  }
}

const TYPED = 'textarea, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"])';

/**
 * A soft tick for every press of something pressable, as a native app gives, felt as the press lands: heard while the
 * click is still on its way down, so a control that keeps its click to itself is felt too. A press that also buzzes for
 * what it meant (a right answer) outweighs the tick in the pacing, and a label's second click on its own box is paced
 * away. Presses on a disabled control, into a text field, or under `data-no-tick` are left still. Returns the way to
 * stop listening.
 */
export function listenForPresses(root: Document = document): () => void {
  if (!canFeel()) return () => undefined;
  const onClick = (e: MouseEvent): void => {
    if (ticking || !(e.target instanceof Element)) return;
    // Clicking into a field to type is not a press.
    if (e.target.closest(TYPED)) return;
    const pressed = e.target.closest(PRESSABLE);
    if (!pressed || pressed.closest('[data-no-tick]')) return;
    if (pressed.matches(':disabled, [aria-disabled="true"]')) return;
    haptic('tap');
  };
  root.addEventListener('click', onClick, { capture: true });
  return () => root.removeEventListener('click', onClick, { capture: true });
}

/** Forgets the pacing so far, for tests. */
export function resetHaptics(): void {
  pacer.reset();
}
