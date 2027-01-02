import type { ReactNode } from 'react';
import type { StyleProp, ViewProps, ViewStyle } from 'react-native';
import { EndlessSteps } from './EndlessSteps';
import type { Round } from './round';

export interface EndlessProps extends Omit<ViewProps, 'style'> {
  /** What it does, over and over. Made once, outside the component or remembered: a new one starts from the beginning. */
  round: Round;
  /** Whether it moves now: somebody can see it, and has not asked for less motion. At rest it stands as it was laid out. */
  on: boolean;
  /** Where in the round it starts, from 0 to 1, so that two beside each other do not move alike. */
  phase?: number;
  /** The point it turns, leans and grows about, as shares of it across and down; its middle without one. */
  about?: readonly [number, number];
  /** How it is laid out. Its own place in the page, never a transform: that is the movement's. */
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/**
 * Something that moves for as long as its page is open, such as a breath or a plant in the wind. An iPhone is given the
 * whole round and draws it by itself (`Endless.ios`); elsewhere the app's own loop goes through it.
 */
export function Endless(props: EndlessProps): React.JSX.Element {
  return <EndlessSteps {...props} />;
}
