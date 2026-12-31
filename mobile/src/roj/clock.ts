import { useEffect, useEffectEvent, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { useAnimated } from '../theme/useAnimated';

/**
 * The time one Roj has on the screen, as a value from 0 to 1 that fills its bar. It waits while `running` is false (a
 * finger held down, a sheet open, the picture still coming) and goes on from where it stood; another `key` starts it
 * again. `onEnd` is called when it has run out by itself.
 */
export function useRojClock(key: string, ms: number, running: boolean, onEnd: () => void): Animated.Value {
  const value = useAnimated(0);
  const played = useRef(0);
  const ended = useEffectEvent(onEnd);

  useEffect(() => {
    played.current = 0;
    value.setValue(0);
  }, [key, value]);

  useEffect(() => {
    if (!running) return;
    const from = played.current;
    const since = Date.now();
    const run = Animated.timing(value, { toValue: 1, duration: Math.max(1, (1 - from) * ms), easing: Easing.linear, useNativeDriver: true });
    run.start(({ finished }) => {
      if (finished) ended();
    });
    return () => {
      run.stop();
      played.current = Math.min(1, from + (Date.now() - since) / ms);
      value.setValue(played.current);
    };
  }, [key, running, ms, value]);

  return value;
}
