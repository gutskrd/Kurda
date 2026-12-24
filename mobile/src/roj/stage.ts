import { ROJ_CORNERS, ROJ_H, ROJ_W, type RojCorner, type RojDay } from '@kurda/shared';

/**
 * How a day is played on the screen, as rules without a screen behind them: where the picture stands, which side a tap
 * was on and what comes next. The viewer (RojPlayer.tsx) and the editor draw by them.
 */

/** Where the Roj frame stands on a screen: as wide as it fits, under the status bar, with what is left over below it. */
export interface Stage {
  left: number;
  top: number;
  width: number;
  height: number;
  /** points to one unit of the Roj frame */
  scale: number;
  /** the room under it, down to the screen's edge */
  below: number;
}

export function stageFor(screen: { width: number; height: number }, insetTop: number): Stage {
  const room = Math.max(1, screen.height - insetTop);
  const width = Math.min(screen.width, (room * ROJ_W) / ROJ_H);
  const height = (width * ROJ_H) / ROJ_W;
  return { left: (screen.width - width) / 2, top: insetTop, width, height, scale: width / ROJ_W, below: room - height };
}

/** Where someone is: a person, and one of their Roj. */
export interface Place {
  day: number;
  item: number;
}

/**
 * The place a step on or back leads to. A step back from a person's first goes to the person before, at their first not
 * seen; from the very first it stays. Past the very last there is nowhere, and the days are over: null.
 */
export function stepped(days: readonly Pick<RojDay, 'items'>[], at: Place, step: 1 | -1, opensAt: (day: number) => number): Place | null {
  const items = days[at.day]?.items ?? [];
  const next = at.item + step;
  if (next >= 0 && next < items.length) return { day: at.day, item: next };
  const day = at.day + step;
  if (day < 0) return { day: at.day, item: 0 };
  if (day >= days.length) return null;
  return { day, item: opensAt(day) };
}

/** What a tap at `x` asks for: the third nearest where reading starts goes back, the rest goes on. */
export function tapStep(x: number, width: number, rtl: boolean): 1 | -1 {
  const fromStart = rtl ? width - x : x;
  return fromStart < width / 3 ? -1 : 1;
}

/** The small side of two: its shape, and how far it stands from the frame's sides, in the frame's units. */
export const SMALL = { side: 44, end: 236, width: 290, height: 386, radius: 44, edge: 8 } as const;

/** Where the small side stands in `corner`, by its own top left; clear of the names above and the answer below. */
export function smallAt(corner: RojCorner = 'top-left'): { x: number; y: number } {
  'worklet';
  const [end, side] = corner.split('-') as ['top' | 'bottom', 'left' | 'right'];
  return { x: side === 'left' ? SMALL.side : ROJ_W - SMALL.width - SMALL.side, y: end === 'top' ? SMALL.end : ROJ_H - SMALL.height - SMALL.end };
}

const CORNERS: readonly RojCorner[] = ROJ_CORNERS;

/** The corner nearest to where the small side's middle was let go, in the frame's units, other than those that are `shut`. */
export function cornerAt(middle: { x: number; y: number }, shut: readonly RojCorner[] = []): RojCorner {
  'worklet';
  const far = (corner: RojCorner): number => {
    'worklet';
    const at = smallAt(corner);
    return shut.includes(corner) ? Infinity : Math.hypot(at.x + SMALL.width / 2 - middle.x, at.y + SMALL.height / 2 - middle.y);
  };
  let nearest = CORNERS[0]!;
  for (const corner of CORNERS) if (far(corner) < far(nearest)) nearest = corner;
  return nearest;
}

export type Beside = 'up' | 'down' | 'left' | 'right';

/** The corner one step that way from `corner`; the same one at the frame's edge. */
export function cornerBeside(corner: RojCorner, way: Beside): RojCorner {
  const [end, side] = corner.split('-') as ['top' | 'bottom', 'left' | 'right'];
  if (way === 'up' || way === 'down') return `${way === 'up' ? 'top' : 'bottom'}-${side}`;
  return `${end}-${way}`;
}
