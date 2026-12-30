/** The little geometry the flight's scene needs: vectors as plain triples, and column-major matrices for the pen. */
export type Vec3 = readonly [number, number, number];
export type Mat4 = Float32Array;

export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

/** Turns `v` about the unit axis `k` by `a`. */
export function turn(v: Vec3, k: Vec3, a: number): Vec3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = cross(k, v);
  const d = dot(k, v) * (1 - c);
  return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d];
}

/** Three axes and a place: how a bird stands in the world, or the camera. `back` points away from where it looks. */
export interface Frame {
  right: Vec3;
  up: Vec3;
  back: Vec3;
  at: Vec3;
}

/** Turned about its own axes: first its heading, then its climb, then its roll. */
export function turned(f: Frame, yaw: number, pitch: number, roll: number): Frame {
  let { right, up, back } = f;
  if (yaw) {
    right = turn(right, up, yaw);
    back = turn(back, up, yaw);
  }
  if (pitch) {
    up = turn(up, right, pitch);
    back = turn(back, right, pitch);
  }
  if (roll) {
    right = turn(right, back, roll);
    up = turn(up, back, roll);
  }
  return { right, up, back, at: f.at };
}

export const place = (f: Frame, x: number, y: number, z: number): Vec3 => add(add(add(f.at, f.right, x), f.up, y), f.back, z);

export function modelOf(f: Frame, k: number, out: Mat4): Mat4 {
  out.set([
    f.right[0] * k, f.right[1] * k, f.right[2] * k, 0,
    f.up[0] * k, f.up[1] * k, f.up[2] * k, 0,
    f.back[0] * k, f.back[1] * k, f.back[2] * k, 0,
    f.at[0], f.at[1], f.at[2], 1,
  ]);
  return out;
}

export function viewOf(cam: Frame, out: Mat4): Mat4 {
  const { right: r, up: u, back: b, at } = cam;
  out.set([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -dot(r, at), -dot(u, at), -dot(b, at), 1]);
  return out;
}

/** A lens of `half` = the tangent of half its height, its middle shifted `lift` of a half height up the picture. */
export function lens(half: number, aspect: number, lift: number, near: number, far: number, out: Mat4): Mat4 {
  const f = 1 / half;
  out.set([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, -lift, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
  return out;
}

export function times(a: Mat4, b: Mat4, out: Mat4): Mat4 {
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += a[k * 4 + r]! * b[c * 4 + k]!;
      out[c * 4 + r] = v;
    }
  }
  return out;
}
