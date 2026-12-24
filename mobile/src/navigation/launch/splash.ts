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
/** The round corner that stays just inside the icon tile's own, as a share of its side: what the deer is cut to as it ducks. */
export const SPLASH_CORNER = 0.26;
/** Where the deer's head drawing lies on the icon tile, as shares of its side. */
export const SPLASH_DEER_AT = { x: 0.0463, y: 0.0536, w: 0.9089 } as const;

/** The launch's own beats beside the scene's (show.ts), in milliseconds. */
export const LAUNCH = {
  /** The gradient starts to come in over the flat colour. */
  groundMs: 60,
  /** The loader comes in under the words, for a launch that is taking a while. */
  loaderMs: 2300,
  /** The launch giving way to the app. */
  leaveMs: 260,
} as const;
