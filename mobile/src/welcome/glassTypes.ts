/** What the welcome's glass components take (Glass.tsx, its web twin and the tests' stand-in all share these). */
import type { SkImage } from '@shopify/react-native-skia';

/** A picture of a view, taken to be drawn in the glass. */
export interface Snapshot {
  readonly image: SkImage;
}

export interface SkinProps {
  size: number;
  /** Which way the film swirls, so bubbles side by side do not match. */
  seed: number;
  /** 0 for clear glass, 1 for the dark glass the welcome's words stand in. */
  dark?: number;
}

export interface LensProps {
  x: number;
  y: number;
  radius: number;
  seed: number;
  dark: number;
  /** The name the bubble rises through: its picture, where it stands (left, top, width, height), its fade and growth. */
  mark: { picture: Snapshot; at: readonly [number, number, number, number]; opacity: number; grow: number } | null;
}
