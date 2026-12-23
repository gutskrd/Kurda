// Drawing square things square to the garden's grid: blocks and faces laid along the same two slants as the squares, so
// a thing's corners point where its square's corners do. Coordinates are a square's own: x along u and y along v from its
// middle (a square is 1 by 1), z straight up in scene units.
import { dense, gouache } from './painter.js';
import { HW, HH } from './ground.js';

/** Where a thing standing on its ground has its square's middle, from its foot; the apps stand it half a unit up. */
export const MIDDLE_BELOW_FOOT = 0.5;

/** A point of a square, as drawn about a thing's foot. */
export const iso = (x, y, z = 0) => [(x - y) * HW, (x + y) * HH + MIDDLE_BELOW_FOOT - z];

/** Paint for a block: its top in the light, the face toward the low sun on the left lit, the right face in shade. */
export function material(o) {
  const edge = { rim: o.rim, rimWidth: o.rimWidth ?? 0.9, rimSoft: 0.35, rimAlpha: 0.65 };
  const face = (base, light, extra) => ({ base, light, lightAt: [0.25, 0.2], lightSize: 0.9, lightAlpha: 0.55, ...edge, ...extra });
  const mottle = o.mottle ? { mottle: o.mottle, mottleSize: o.mottleSize ?? 4, seed: o.seed ?? 1 } : {};
  return {
    top: face(o.top, o.glint ?? o.top, mottle),
    left: face(o.left, o.top, mottle),
    right: face(o.right, o.left, { ...mottle, lightAlpha: 0.3 }),
  };
}

/** A face as gouache with its corners kept nearly sharp. */
export function face(ctx, pts, paint) {
  gouache(ctx, dense(pts, 5), paint);
}

/**
 * A box from x0 to x1, y0 to y1 and z0 to z1, its three faces toward the viewer painted far to near: the right face,
 * the left, then the top over both.
 */
export function block(ctx, [x0, x1], [y0, y1], [z0, z1], paint) {
  face(ctx, [iso(x1, y0, z1), iso(x1, y1, z1), iso(x1, y1, z0), iso(x1, y0, z0)], paint.right);
  face(ctx, [iso(x0, y1, z1), iso(x1, y1, z1), iso(x1, y1, z0), iso(x0, y1, z0)], paint.left);
  face(ctx, [iso(x0, y0, z1), iso(x1, y0, z1), iso(x1, y1, z1), iso(x0, y1, z1)], paint.top);
}

/**
 * Draws onto a face: the face's own flat space, from -1 to 1 across and up, is mapped onto it, so a ring painted there
 * lies on the face the way a carving would.
 */
export function onFace(ctx, middle, across, up, draw) {
  const [mx, my] = middle;
  ctx.save();
  ctx.transform(across[0] - mx, across[1] - my, up[0] - mx, up[1] - my, mx, my);
  draw(ctx);
  ctx.restore();
}
