import { Easing, LinearTransition } from 'react-native-reanimated';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { curve, duration } from './motion';

const OVER = LinearTransition.duration(duration.base).easing(Easing.bezier(...curve.out));

/**
 * For a `Moving.View`'s `layout`: what stays when a neighbour comes or goes moves over to its new place instead of
 * jumping there. Under Reduce Motion it is simply there.
 */
export function useCloseUp(): typeof OVER | undefined {
  return useReducedMotion() ? undefined : OVER;
}
