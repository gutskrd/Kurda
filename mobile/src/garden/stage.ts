import { GARDEN_PLACES_LAID, GARDEN_SCENE_WIDTH, LANDING_ORDER, gardenCamera, isOpen, squareCorners, type GardenLevel } from '@kurda/shared';

/**
 * Where the garden's picture stands on its page. The hill hangs in a sky and a sea of clouds that fill the rest of the
 * page, so it can slide up and down freely, between what stands over the sky (`head`) and what stands over the clouds
 * (`foot`). It keeps the land with what grows on it in sight, and the places on the meadow too; while a square is being
 * chosen only the land matters, and it slides up no further than the tray asks.
 */

/** Room over the back of the land for what grows there, and under its front corner, in the scene's units. */
const GROWS_UP = 40;
const FRONT = 8;
/** The smallest the picture gets, in points, where a page is too short for the land at full width. */
export const LEAST_STAGE = 200;

/** From the top of what grows at the back of the open land to its front corner, in the scene's units. */
function landOf(level: GardenLevel): { from: number; to: number } {
  const ys = LANDING_ORDER.filter(([u, v]) => isOpen(u, v, level)).flatMap(([u, v]) => squareCorners(u, v).map(([, y]) => y));
  return { from: Math.min(...ys) - GROWS_UP, to: Math.max(...ys) + FRONT };
}

/** The bottom of the lowest place on the meadow, in the scene's units. */
const MEADOW_TO = Math.max(...GARDEN_PLACES_LAID.map((p) => p.box.top + p.box.height));

export interface GardenStage {
  /** the picture's width in points */
  side: number;
  /** its top edge on the page, above the page's own top where the page is short */
  top: number;
}

/** How the picture lies between `head` and `foot`, and, while a square is chosen over a tray, how far it slides up for it. */
export function layStage({
  width,
  height,
  head,
  foot,
  tray,
  level,
}: {
  width: number;
  height: number;
  /** what stands over the sky, from the page's top */
  head: number;
  /** what stands over the clouds, from the page's bottom */
  foot: number;
  /** the height of the tray in its place while a square is chosen, or null */
  tray: number | null;
  level: GardenLevel;
}): GardenStage {
  const view = gardenCamera(level);
  const land = landOf(level);
  // As close as the page is wide; on a short page further off, so the whole of it still shows, as long as the painting,
  // which is wider than a young garden's view, reaches both sides. A tray may ask for less than that.
  const fits = Math.max(width / GARDEN_SCENE_WIDTH, (height - head - foot) / (MEADOW_TO - land.from));
  const drawn = tray === null ? fits : Math.min(fits, (height - head - tray) / (land.to - land.from));
  const k = Math.max(LEAST_STAGE / view.width, Math.min(width / view.width, drawn));
  // Where the picture's top is when the back of the land comes right under the head, and when `y` rests on `under`.
  const highest = head - (land.from - view.top) * k;
  const rests = (y: number, under: number): number => height - under - (y - view.top) * k;
  const lowest = rests(MEADOW_TO, foot);
  // With room to spare it stands in the middle of it, its own sky starting under the head.
  const top = lowest > head ? head + (lowest - head) / 2 : Math.max(highest, lowest);
  return { side: k * view.width, top: tray === null ? top : Math.max(highest, Math.min(top, rests(land.to, tray))) };
}
