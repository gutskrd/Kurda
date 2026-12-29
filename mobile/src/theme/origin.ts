import { useCallback, useRef, type RefObject } from 'react';
import type { View } from 'react-native';

/**
 * Where the last press was, so a menu can open beside the button that asked for it (theme/PlusMenu). Pressable cards,
 * tiles and header controls (`PressableScale`, `HeaderButton`) record their place as a press begins (`usePressOrigin`).
 */

/** A position on screen, in window points. */
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** How long after a press what opens still counts as opened by it; something arriving much later (after a request) was not. */
export const FRESH_MS = 600;

let pressed: { rect: Rect; at: number } | null = null;

/** Records a press here. Something with no size has no place and is ignored. */
export function notePress(rect: Rect, now: number = Date.now()): void {
  if (rect.width > 0 && rect.height > 0) pressed = { rect, at: now };
}

/** Where the last press was, if it was just now. */
export function lastPress(now: number = Date.now()): Rect | null {
  return pressed && now - pressed.at <= FRESH_MS ? pressed.rect : null;
}

/** For tests: nothing pressed. */
export function resetOrigins(): void {
  pressed = null;
}

type Measurable = View & { getBoundingClientRect?: () => { x: number; y: number; width: number; height: number } };

/** How tall a view is in the layout just made, for a layout effect; null where the platform cannot say at once. */
export const tallNow = (view: View | null): number | null => (view as Measurable | null)?.getBoundingClientRect?.().height || null;

/**
 * For anything pressed that may open a menu beside itself: `ref` on the pressed view and `note()` as the press begins.
 * The place is read synchronously where the platform allows, since the menu opens within the same turn.
 */
export function usePressOrigin(): { ref: RefObject<View | null>; note: () => void } {
  const ref = useRef<View>(null);
  const note = useCallback(() => {
    const node = ref.current as Measurable | null;
    if (!node) return;
    const box = node.getBoundingClientRect?.();
    if (box) notePress({ x: box.x, y: box.y, width: box.width, height: box.height });
    else node.measureInWindow?.((x, y, width, height) => notePress({ x, y, width, height }));
  }, []);
  return { ref, note };
}
