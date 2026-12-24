import { ROJ_CORNERS, type RojCorner } from '@kurda/shared';

/**
 * Two sides of one thing, one large and the other small in a corner over it: where each stands, in points, as rules
 * without a screen behind them. A Roj is one shape of it (roj/stage.ts) and a post another (feed/PostSides.tsx).
 */

/** The small side: its shape, with the white edge round it inside its own size. */
export interface SmallSide {
  width: number;
  height: number;
  radius: number;
  edge: number;
}

export interface Spot {
  x: number;
  y: number;
}

/** Where something stands in the frame. */
export interface Place {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface SidesFrame {
  width: number;
  height: number;
  small: SmallSide;
  /** Where the small one's own top left stands in each corner. */
  spots: Readonly<Record<RojCorner, Spot>>;
  /** Grown by this, the small one covers the whole frame, with its edge just outside it. */
  cover: number;
}

export function sidesFrame({ width, height, small, spots }: Omit<SidesFrame, 'cover'>): SidesFrame {
  return { width, height, small, spots, cover: Math.max(height / (small.height - 2 * small.edge), width / (small.width - 2 * small.edge)) };
}

/** The small one's frame at `grown` times its size. */
export const smallBox = ({ small }: Pick<SidesFrame, 'small'>, grown = 1): { width: number; height: number; borderRadius: number; borderWidth: number } => ({
  width: small.width * grown,
  height: small.height * grown,
  borderRadius: small.radius * grown,
  borderWidth: Math.max(1, small.edge) * grown,
});

/** The same frame grown over the large one, where it stands for as long as it is the large one. */
export function coverBox(frame: SidesFrame): ReturnType<typeof smallBox> & { left: number; top: number } {
  const box = smallBox(frame, frame.cover);
  return { ...box, left: (frame.width - box.width) / 2, top: (frame.height - box.height) / 2 };
}

/** The large frame's own place inside `coverBox`, for what is drawn at its size. */
export function insideCover(frame: SidesFrame): { position: 'absolute'; left: number; top: number; width: number; height: number } {
  const box = coverBox(frame);
  return { position: 'absolute', left: -box.left - box.borderWidth, top: -box.top - box.borderWidth, width: frame.width, height: frame.height };
}

/** Takes a frame laid out by `coverBox` back to the small one's place at `x`, `y`, for as long as it has not `grown`. */
export function awayFrom(x: number, y: number, grown: number, { width, height, small, cover }: SidesFrame): [{ translateX: number }, { translateY: number }, { scale: number }] {
  'worklet';
  const left = 1 - grown;
  return [{ translateX: left * (x + (small.width - width) / 2) }, { translateY: left * (y + (small.height - height) / 2) }, { scale: 1 / cover + (1 - 1 / cover) * grown }];
}

const CORNERS: readonly RojCorner[] = ROJ_CORNERS;

/** The corner nearest to where the small one's middle was let go, other than those that are `shut`. */
export function cornerNear(middle: Spot, { spots, small }: Pick<SidesFrame, 'spots' | 'small'>, shut: readonly RojCorner[] = []): RojCorner {
  'worklet';
  const far = (corner: RojCorner): number => {
    'worklet';
    const at = spots[corner];
    return shut.includes(corner) ? Infinity : Math.hypot(at.x + small.width / 2 - middle.x, at.y + small.height / 2 - middle.y);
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

/** Whether what is beside the small one stands under it: the small one is at the top, or there is none. */
export const isUnder = (corner: RojCorner | null): boolean => corner === null || corner.startsWith('top');
