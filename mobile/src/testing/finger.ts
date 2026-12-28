/**
 * Fingers on the screen, for component tests: a drag, a flick, a pinch or a double tap on an element, in the small steps a
 * phone would send. A drag that is not a flick is held still a moment before it lifts, so it is let go of at no speed.
 */
import { act, fireEvent } from '@testing-library/react';

export type At = readonly [x: number, y: number];

const wait = (ms: number): Promise<void> => new Promise((go) => setTimeout(go, ms));
/** Longer than the tenth of a second a release's speed is taken over. */
const REST_MS = 130;

/** Gives the screen a size, which a test page otherwise has none of. Returns what takes it away again. */
export function screenSize(width = 390, height = 844): () => void {
  Object.defineProperty(document.documentElement, 'clientWidth', { value: width, configurable: true });
  Object.defineProperty(document.documentElement, 'clientHeight', { value: height, configurable: true });
  act(() => void window.dispatchEvent(new Event('resize')));
  return () => {
    for (const side of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(document.documentElement, side);
    act(() => void window.dispatchEvent(new Event('resize')));
  };
}

/** One finger down at `from`, held for `hold`, moved by `by` in `steps` `pace` milliseconds apart, and lifted; `lift: false` leaves it on the screen, and the answer lifts it. */
export async function drag(
  target: Element,
  by: At,
  { from = [100, 100], hold = 0, flick = false, steps = 6, pace = 4, lift = true }: { from?: At; hold?: number; flick?: boolean; steps?: number; pace?: number; lift?: boolean } = {},
): Promise<() => void> {
  const at = (k: number) => ({ clientX: from[0] + by[0] * k, clientY: from[1] + by[1] * k });
  fireEvent.mouseDown(target, at(0));
  if (hold > 0) await act(() => wait(hold));
  for (let i = 1; i <= steps; i += 1) {
    await wait(pace);
    fireEvent.mouseMove(target, at(i / steps));
  }
  if (!flick) await wait(REST_MS);
  const up = (): void => void fireEvent.mouseUp(target, at(1));
  if (lift) up();
  return up;
}

/** Fingers as a browser reports them. */
export function touch(target: Element, kind: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', fingers: readonly At[], lifted: readonly At[] = []): void {
  const of = ([x, y]: At, identifier: number) => ({ identifier, target, clientX: x, clientY: y, pageX: x, pageY: y });
  const event = new Event(kind, { bubbles: true, cancelable: true });
  const now = fingers.map(of);
  Object.assign(event, { touches: now, targetTouches: now, changedTouches: (kind === 'touchend' || kind === 'touchcancel' ? lifted : fingers).map(of) });
  act(() => void target.dispatchEvent(event));
}

/** Two fingers round `at`, from `start` points apart to `end`. */
export async function pinch(target: Element, start: number, end: number, at: At = [195, 400]): Promise<void> {
  const pair = (apart: number): At[] => [
    [at[0] - apart / 2, at[1]],
    [at[0] + apart / 2, at[1]],
  ];
  touch(target, 'touchstart', pair(start));
  for (let i = 1; i <= 5; i += 1) {
    await wait(4);
    touch(target, 'touchmove', pair(start + ((end - start) * i) / 5));
  }
  touch(target, 'touchend', [], pair(end));
}

/** Two taps, `apart` ms from the end of one to the start of the other. */
export async function doubleTap(target: Element, at: At = [195, 400], apart = 0): Promise<void> {
  for (let i = 0; i < 2; i += 1) {
    if (i > 0 && apart > 0) await wait(apart);
    fireEvent.mouseDown(target, { clientX: at[0], clientY: at[1] });
    await wait(4);
    fireEvent.mouseUp(target, { clientX: at[0], clientY: at[1] });
  }
}
