/**
 * Everything soft in the air: the clouds that hold the answers, the ones that stand over the hills, wisps that stream past
 * in a dive, and feathers. Each is a picture turned to the eye that keeps not colours but how the light finds its way
 * through (scripts/flight-art/clouds.ts), so it is lit for the hour like everything else. Laid from the farthest to the nearest.
 */
import { clamp } from '../paint';
import { buffer, lay, program, shape, type GL, type Program } from './gl';
import { LIGHT, shine, type Light } from './light';
import { dot, type Frame, type Mat4, type Vec3 } from './math';

export type Rgb = readonly [number, number, number];

/** The first picture of each kind; there are four clouds and four wisps. */
export const CLOUD = 0;
export const WISP = 4;
export const MIST = 8;
export const FEATHER = 9;
export const SCRAP = 10;

export interface Puff {
  at: Vec3;
  /** half its width */
  r: number;
  look: number;
  turn: number;
  alpha: number;
  /** what it makes of the sun's light, and of the sky's */
  lit: Rgb;
  shade: Rgb;
  /** how much of the land's haze lies over it: none for what flies along with the pigeon */
  far?: number;
  /** drawn out, as air is at speed: which way, and half how far */
  long?: Vec3;
  /** how far it has come apart, from 0 to 1 */
  open?: number;
  /** part of the cloud the pigeon has shot through, and so torn open with it */
  holed?: boolean;
}

/** The hole the pigeon tears in a cloud: its middle, how wide it is (0 while there is none), and how much mist still hangs in it. */
export interface Hole {
  at: Vec3;
  r: number;
  veil: number;
}

/** What the hole leaves of a cloud, seen from the eye: how much of it is there, and how far into the hole's shaded wall it lies. */
export const TORN = `
uniform vec4 uHole; uniform vec3 uFront; uniform float uVeil;
vec2 torn(vec3 rel, float grain) {
  if (uHole.w <= 0.) return vec2(1., 0.);
  vec3 p = rel * (dot(uHole.xyz, uFront) / dot(rel, uFront)) - uHole.xyz;
  float d = length(p) / uHole.w + (grain - .5) * .9;
  return vec2(mix(uVeil, 1., smoothstep(.62, 1.3, d)), 1. - smoothstep(.9, 2.1, d));
}`;
export function tear(p: Program, cam: Frame, hole: Hole): void {
  p.f('uHole', hole.at[0] - cam.at[0], hole.at[1] - cam.at[1], hole.at[2] - cam.at[2], hole.r);
  p.f('uVeil', hole.veil);
  p.v('uFront', [-cam.back[0], -cam.back[1], -cam.back[2]]);
}

const STRIDE = 52;
const ROOM = 600;

const VERTEX = `
layout(location=0) in vec2 corner; layout(location=1) in vec4 at; layout(location=2) in vec4 way; layout(location=3) in vec4 lit; layout(location=4) in vec4 shade; layout(location=5) in vec3 pull;
uniform mat4 uLens; uniform vec3 uRight, uUp, uEye;
out vec2 vUv; out vec3 vRel; out vec4 vLit; out vec4 vShade; out float vFar, vThick, vUp;
void main() {
  float cell = floor(way.y + .5);
  float tall = cell < 3.5 ? .625 : 1.;
  float c = cos(way.x), s = sin(way.x);
  vec2 k = corner * vec2(1., tall);
  vec2 q = vec2(c * k.x - s * k.y, s * k.x + c * k.y) * at.w;
  vec3 p = at.xyz + uRight * q.x + uUp * q.y;
  if (dot(pull, pull) > 0.) p = at.xyz + pull * corner.y + normalize(cross(pull, at.xyz - uEye)) * corner.x * at.w;
  vRel = p - uEye; vLit = lit; vShade = shade; vFar = way.z; vThick = cell < 7.5 ? 1. : 0.; vUp = cell < 3.5 ? corner.y : 1.;
  vec4 room = cell < 3.5 ? vec4(mod(cell, 2.) * .5, floor(cell * .5) * .3125, .5, .3125) : cell < 7.5 ? vec4((cell - 4.) * .25, .625, .25, .25) : vec4((cell - 8.) * .125, .875, .125, .125);
  vUv = room.xy + (vec2(corner.x, -corner.y) * .494 + .5) * room.zw;
  gl_Position = uLens * vec4(p, 1.);
}`;
const FRAGMENT = `
${LIGHT}
in vec2 vUv; in vec3 vRel; in vec4 vLit, vShade; in float vFar, vThick, vUp; out vec4 ink; uniform sampler2D uPictures; uniform float uNear;
${TORN}
void main() {
  vec4 t = texture(uPictures, vUv);
  float grain = clamp((t.b - .5) * 2.4 + .5, 0., 1.);
  float a = t.a * vLit.a * mix(1., smoothstep(vShade.a * 1.35 - .35, vShade.a * 1.35, grain), vThick);
  // marked by a depth of haze below 0: the cloud with the hole in it
  vec2 left = vFar < 0. ? torn(vRel, grain) : vec2(1., 0.);
  a *= left.x;
  // and its level foot frays as it parts
  if (vFar < 0.) a *= smoothstep(-.52, -.5 + min(vShade.a * 2.6, 1.) * .8, vUp + (grain - .5) * min(vShade.a * 2.6, 1.) * .7);
  if (a < .004) discard;
  float d = length(vRel);
  vec3 eye = vRel / d;
  float sun = t.r * t.r * (1. - .7 * left.y), sky = t.g * t.g * (1. - .5 * left.y);
  // with the sun behind the eye it falls on the side we see
  float front = smoothstep(.1, -.7, dot(eye, uSun));
  vec3 c = linear(vLit.rgb) * uSunColour * mix(sun * .62, .24 + .3 * sky, front) + linear(vShade.rgb) * (uSky * (.42 + .8 * sky) + uSunColour * .05);
  // what comes right up to the eye thins out before it is cut
  a *= smoothstep(uNear, uNear * 9., d);
  c = mix(c, air(c, vRel), max(vFar, 0.));
  ink = vec4(screen(c), a);
}`;

const ROUND: Vec3 = [0, 0, 0];
const WHOLE: Hole = { at: [0, 0, 0], r: 0, veil: 0 };

export function makePuffs(gl: GL): (lensView: Mat4, light: Light, cam: Frame, list: Puff[], picture: WebGLTexture, hole?: Hole) => void {
  const ink = program(gl, VERTEX, FRAGMENT, []);
  const corners = buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const bytes = new ArrayBuffer(ROOM * STRIDE);
  const f = new Float32Array(bytes);
  const b = new Uint8Array(bytes);
  const data = buffer(gl, bytes.byteLength);
  const all = shape(gl, () => {
    lay(gl, corners, 8, [[0, 2, 'float', 0]]);
    lay(gl, data, STRIDE, [[1, 4, 'float', 0], [2, 4, 'float', 16], [3, 4, 'byte', 32], [4, 4, 'byte', 36], [5, 3, 'float', 40]], 0, 1);
  });
  return (lensView, light, cam, list, picture, hole = WHOLE) => {
    const seen = list
      .map((p) => ({ p, deep: -(dot(p.at, cam.back) - dot(cam.at, cam.back)) }))
      .filter((x) => x.p.alpha > 0.01 && x.deep > -x.p.r - 3)
      .sort((a, c) => c.deep - a.deep)
      .slice(-ROOM);
    if (!seen.length) return;
    seen.forEach(({ p }, i) => {
      const o = i * STRIDE;
      f[o / 4] = p.at[0];
      f[o / 4 + 1] = p.at[1];
      f[o / 4 + 2] = p.at[2];
      f[o / 4 + 3] = p.r;
      f[o / 4 + 4] = p.turn;
      f[o / 4 + 5] = p.look;
      f[o / 4 + 6] = p.holed ? -1 : (p.far ?? 0);
      f.set(p.long ?? ROUND, o / 4 + 10);
      for (let k = 0; k < 3; k++) {
        b[o + 32 + k] = p.lit[k]!;
        b[o + 36 + k] = p.shade[k]!;
      }
      b[o + 35] = clamp(p.alpha, 0, 1) * 255;
      b[o + 39] = clamp(p.open ?? 0, 0, 1) * 255;
    });
    ink.use();
    shine(ink, light, cam.at);
    ink.m('uLens', lensView);
    ink.v('uRight', cam.right);
    ink.v('uUp', cam.up);
    ink.f('uNear', 0.35);
    tear(ink, cam, hole);
    ink.tex('uPictures', 0, picture);
    gl.bindVertexArray(all);
    gl.bindBuffer(gl.ARRAY_BUFFER, data);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, b, 0, seen.length * STRIDE);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, seen.length);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
