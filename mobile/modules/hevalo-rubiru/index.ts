import type { ComponentType, Ref } from 'react';
import type { ViewProps } from 'react-native';

/** One photo of the two, as it was saved on the phone. */
export interface RubiruShot {
  uri: string;
  width: number;
  height: number;
}

/** Both, taken at the same moment: what the back camera saw and the face in front of it. */
export interface RubiruPair {
  view: RubiruShot;
  face: RubiruShot;
}

/** Where the face stands over the view, in points: its corner, its size, how round it is and how wide its white edge. */
export interface RubiruSmall {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  edge: number;
}

export interface RubiruHandle {
  /** Takes both. `bright` turns the screen up first, so its light falls on the face. */
  takeAsync(options: { bright: boolean }): Promise<RubiruPair>;
}

export type RubiruProps = ViewProps & {
  ref?: Ref<RubiruHandle>;
  small: RubiruSmall;
  flash: 'off' | 'auto' | 'on';
  /** Both cameras are showing. */
  onReady?: () => void;
  /** They could not start together, or stopped: one after the other still works. */
  onBroken?: () => void;
};

/** Whether this phone runs its two cameras at once (index.ios.ts, index.android.ts); a browser never does. */
export const TOGETHER: boolean = false;
export const RubiruCamera: ComponentType<RubiruProps> | null = null;
