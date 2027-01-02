import type { ReactNode } from 'react';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export interface GradientProps extends Omit<ViewProps, 'style'> {
  /** The colours on the way, at least two. */
  colors: readonly [string, string, ...string[]];
  /** Where each of them stands on it, from 0 to 1; evenly spread without. */
  locations?: readonly [number, number, ...number[]];
  /** Which way it runs: downwards without one. `across` is from the corner at the top left to the one at the foot, for a whole page. */
  way?: GradientWay;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

export type GradientWay = 'down' | 'right' | 'left' | 'across';

const ENDS = {
  down: { start: { x: 0.5, y: 0 }, end: { x: 0.5, y: 1 } },
  right: { start: { x: 0, y: 0.5 }, end: { x: 1, y: 0.5 } },
  left: { start: { x: 1, y: 0.5 }, end: { x: 0, y: 0.5 } },
  across: { start: { x: 0, y: 0 }, end: { x: 1, y: 1 } },
} as const;

/** Colours running into each other, behind whatever stands on them. */
export function Gradient({ way = 'down', ...rest }: GradientProps): React.JSX.Element {
  return <LinearGradient {...rest} {...ENDS[way]} />;
}
