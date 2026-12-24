import { useMemo, useRef } from 'react';
import type { GestureResponderEvent, ViewProps } from 'react-native';
import { DRAG_SLOP } from './motion';

/**
 * For the view a finger drags when there are buttons in it: once the finger has gone as far as a drag takes to begin, the
 * button under it lets go, so lifting the finger is the end of the drag and not also a tap. The gesture engine sees to
 * that itself, except on the pages an iPhone presents over the app (a day, its editor, a new post), where it cannot
 * reach the app's own touches.
 */
export function useTakesTouch(
  /** The way the drag goes: only down, as a page pulled away, or anywhere. */
  along: 'down' | 'any',
  slop: number = DRAG_SLOP,
): Pick<ViewProps, 'onStartShouldSetResponderCapture' | 'onMoveShouldSetResponderCapture'> {
  /** Where the finger landed, or null once it has gone a way that is not this drag's. */
  const from = useRef<{ x: number; y: number } | null>(null);
  return useMemo(
    () => ({
      onStartShouldSetResponderCapture: ({ nativeEvent: e }: GestureResponderEvent) => {
        if (e.touches.length <= 1) from.current = { x: e.pageX, y: e.pageY };
        return false;
      },
      onMoveShouldSetResponderCapture: ({ nativeEvent: e }: GestureResponderEvent) => {
        if (!from.current) return false;
        const [x, y] = [e.pageX - from.current.x, e.pageY - from.current.y];
        if (along === 'any') return Math.hypot(x, y) > slop;
        if (Math.abs(x) > slop || y < -slop) from.current = null;
        return from.current !== null && y > slop;
      },
    }),
    [along, slop],
  );
}
