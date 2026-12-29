import type { ColorScheme } from '../../theme/appearance';
import { DARK, LIGHT } from '../../theme/palette';

/**
 * What the native splash shows, so the launch screen can open on exactly the same picture and the hand-off does not
 * jump. app.json names the splash's colour and picture and a test keeps them in step with these; the native splash is
 * dark in both modes, as the app opens dark until someone chooses otherwise. The splash-screen
 * config plugin draws the picture `imageWidth` points wide, centred, which is what `SPLASH_IMAGE_WIDTH` is.
 */

/** The splash's colour: the first stop of the page's gradient, so the gradient can fade in over it with no seam. */
export const SPLASH_BACKGROUND: Record<ColorScheme, string> = { light: LIGHT.gradient[0], dark: DARK.gradient[0] };

/** How wide the splash picture is drawn, in points, centred in the window. */
export const SPLASH_IMAGE_WIDTH = 280;
/** How much of the splash picture's width its icon tile takes. */
export const SPLASH_TILE = 0.46;
/** The tile's round corner, as a share of its side: the picture is cut to it, so the launch can draw the same tile. */
export const SPLASH_CORNER = 0.225;
/** Hevalo's own layer of the tile, as a share of its side: more of his neck than the tile shows. */
export const SPLASH_DEER = 1.0625;
/** How far Hevalo leans in the tile, in degrees from upright: his neck runs out of its lower right corner. */
export const SPLASH_LEAN = 32;

/** The launch's own beats beside the scene's (orchard.ts), in milliseconds. */
export const LAUNCH = {
  /** On one of the logo's own days the picture takes on that day's face, which stays to be seen before the scene starts. */
  faceInMs: 260,
  faceMs: 1150,
  /** The longest the scene waits for its picture under the native splash. */
  drawMs: 3000,
  /** The gradient starts to come in over the flat colour. */
  groundMs: 60,
  /** How long an opening that is not the day's first waits for the app before its scene starts. */
  waitMs: 500,
  /** How long the scene stays without motion. */
  stillMs: 1100,
  /** From the scene's start, when what the launch waits on takes the place of the line under the name. */
  loaderMs: 2400,
  /** The launch giving way to the app. */
  leaveMs: 420,
} as const;
