import { useState } from 'react';
import { Animated } from 'react-native';

/** A number a part moves with, made once and kept for as long as the part is on the page. */
export function useAnimated(from: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(from));
  return value;
}
