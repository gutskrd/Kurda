import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

/** The camera that sees what you see, and the one that sees you. */
export type LensSide = 'back' | 'front';

/** A photo as it was saved on the phone. */
export interface LensShot {
  uri: string;
  width: number;
  height: number;
}

/** How near a side can look, where one is the phone's usual lens: the steps worth a button, and how far a pinch goes. */
export interface LensZoom {
  steps: readonly number[];
  least: number;
  most: number;
}

export interface LensEvents {
  /** Whether it is too dark for a good photo without a light. */
  onDark: (event: { dark: boolean }) => void;
  /** A volume button was pressed, which takes the photo as it does in the phone's own camera. */
  onButton: () => void;
  /** The cameras stopped for good. */
  onLost: () => void;
}

export interface LensCamera {
  /** This phone runs both sides at the same moment. */
  readonly together: boolean;
  /** Runs these sides and no others; answers once each of them shows. */
  openAsync(sides: readonly LensSide[]): Promise<Partial<Record<LensSide, LensZoom>>>;
  closeAsync(): Promise<void>;
  /** One photo from every open side at the same moment, lit where it is dark when `light` is wanted. */
  takeAsync(options: { light: boolean }): Promise<Partial<Record<LensSide, LensShot>>>;
  zoom(side: LensSide, factor: number): void;
  /** Sharp and rightly lit at a point of the side's picture, from 0 to 1 across and down. */
  focus(side: LensSide, x: number, y: number): void;
  addListener<Name extends keyof LensEvents>(name: Name, listener: LensEvents[Name]): { remove(): void };
}

/** Hevalo's own camera (index.native.ts); a browser has none, and a build without it takes photos with expo-camera. */
export const lensCamera: LensCamera | null = null;
/** What one side sees, live. */
export const LensView: ComponentType<ViewProps & { side: LensSide }> | null = null;
