import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

export interface EndlessViewProps extends ViewProps {
  /** Whether it moves; at rest it stands as it was laid out. */
  moving: boolean;
  /** It goes far in a short time, so the phone draws as many frames of it as it can. */
  quick: boolean;
  /** How long one round takes, in milliseconds. */
  ms: number;
  /** Where in the round it starts, from 0 to 1. */
  phase: number;
  /** Where it is at evenly spaced moments of a round: six numbers for each, the affine map in the phone's own order. */
  moves: readonly number[];
  /** How clear it is at the same moments, or none where it never fades. */
  fades: readonly number[];
  /** The point it turns and grows about, as shares of it across and down. */
  about: readonly [number, number];
}

/** A view the iPhone itself keeps moving (ios/HevaloEndlessModule.swift). Android moves the app's own views as cheaply. */
export const EndlessView: ComponentType<EndlessViewProps> | null = null;
