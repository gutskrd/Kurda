/** The keyboard for component tests, which have none until a test moves it (`moveKeyboard`). */
import { useEffect, type ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

interface Moves {
  onStart?: (e: { height: number }) => void;
  onMove?: (e: { height: number }) => void;
  onInteractive?: (e: { height: number }) => void;
  onEnd?: (e: { height: number }) => void;
}

const followers = new Set<Moves>();

/** The keyboard comes up to `height`, or goes away at 0, each step told as a phone tells it; `by` a finger, or by itself. */
export function moveKeyboard(height: number, by: 'itself' | 'finger' = 'itself'): void {
  for (const f of [...followers]) {
    if (by === 'finger') f.onInteractive?.({ height });
    else {
      f.onStart?.({ height });
      f.onMove?.({ height });
    }
    f.onEnd?.({ height });
  }
}

export function useKeyboardHandler(moves: Moves): void {
  useEffect(() => {
    followers.add(moves);
    return () => void followers.delete(moves);
  });
}

export function useReanimatedKeyboardAnimation(): { height: SharedValue<number>; progress: SharedValue<number> } {
  return { height: useSharedValue(0), progress: useSharedValue(0) };
}

export function KeyboardProvider({ children }: { children: ReactNode }): React.JSX.Element {
  return <>{children}</>;
}

export function KeyboardGestureArea({ style, children }: ViewProps): React.JSX.Element {
  return <View style={style}>{children}</View>;
}

export const KeyboardController = { preload: (): void => undefined };
