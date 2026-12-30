/**
 * The words in the clouds. Each is written once onto a small picture and laid into its cloud, in the cloud's own place and
 * measure, so that the two are one thing: it nears, sways and is torn open with it, and the pigeon flies in front of it.
 */
import { clamp } from '../paint';
import { buffer, lay, program, shape, type GL } from './gl';
import type { Frame, Mat4, Vec3 } from './math';
import { TORN, tear, type Hole, type Rgb } from './puffs';

export interface Name {
  lines: readonly string[];
  /** the height of its letters, in the page's units */
  size: number;
  family: string;
  rtl: boolean;
}

/** What a name's room on the picture spans, in the page's units, and how many dots it has for each of them. */
const ROOM = { w: 160, h: 80 } as const;
const DOTS = 2.4;
const COLUMNS = 2;
const ROWS = 4;
const STRIDE = 32;

const VERTEX = `
layout(location=0) in vec2 corner; layout(location=1) in vec4 at; layout(location=2) in vec2 room; layout(location=3) in vec4 ink; layout(location=4) in vec4 more;
uniform mat4 uLens; uniform vec3 uRight, uUp, uEye;
out vec2 vUv, vOver; out vec3 vRel; out vec4 vInk; out float vOpen;
void main() {
  vec3 p = at.xyz + (uRight * corner.x + uUp * corner.y * ${(ROOM.h / ROOM.w).toFixed(3)}) * at.w;
  vRel = p - uEye; vInk = ink; vOpen = more.x; vOver = corner * .5 + .5;
  vUv = room + (vec2(corner.x, -corner.y) * .496 + .5) * vec2(${(1 / COLUMNS).toFixed(4)}, ${(1 / ROWS).toFixed(4)});
  gl_Position = uLens * vec4(p, 1.);
}`;
const FRAGMENT = `
in vec2 vUv, vOver; in vec3 vRel; in vec4 vInk; in float vOpen; out vec4 ink; uniform sampler2D uNames, uPictures;
${TORN}
void main() {
  // the cloud's own grain runs through the letters, so that they come apart as it does
  float grain = clamp((texture(uPictures, vec2(.06, .05) + vOver * vec2(.38, .21)).b - .5) * 2.4 + .5, 0., 1.);
  float a = texture(uNames, vUv).r * vInk.a * smoothstep(vOpen * 1.35 - .35, vOpen * 1.35, grain) * smoothstep(.55, .95, torn(vRel, grain).x);
  if (a < .004) discard;
  ink = vec4(vInk.rgb, a);
}`;

/** One word to lay into its cloud: its middle, how much of the flight one unit of the page is there, and its colour. */
export interface Laid {
  of: object;
  name: Name;
  at: Vec3;
  unit: number;
  ink: Rgb;
  alpha: number;
  open: number;
}

export function makeNames(gl: GL): (lensView: Mat4, cam: Frame, list: readonly Laid[], hole: Hole, picture: WebGLTexture) => void {
  const paint = program(gl, VERTEX, FRAGMENT, []);
  const corners = buffer(gl, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
  const f = new Float32Array((COLUMNS * ROWS * STRIDE) / 4);
  const data = buffer(gl, f.byteLength);
  const all = shape(gl, () => {
    lay(gl, corners, 8, [[0, 2, 'float', 0]]);
    lay(gl, data, STRIDE, [[1, 4, 'float', 0], [2, 2, 'float', 16], [3, 4, 'byte', 24], [4, 4, 'byte', 28]], 0, 1);
  });
  const b = new Uint8Array(f.buffer);
  const w = ROOM.w * DOTS;
  const h = ROOM.h * DOTS;
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  const pen = sheet.getContext('2d', { willReadFrequently: true });
  const names = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, names);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w * COLUMNS, h * ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);

  /** Whose word stands in each room, and the word as it was written there. */
  const rooms: Array<{ of: object; name: Name } | null> = Array.from({ length: COLUMNS * ROWS }, () => null);
  function write(i: number, name: Name): void {
    if (!pen) return;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, w, h);
    pen.setTransform(DOTS, 0, 0, DOTS, w / 2, h / 2);
    pen.fillStyle = '#fff';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.direction = name.rtl ? 'rtl' : 'ltr';
    pen.font = `750 ${name.size.toFixed(2)}px ${name.family}`;
    name.lines.forEach((line, k) => pen.fillText(line, 0, (k - (name.lines.length - 1) / 2) * name.size * 1.15));
    gl.bindTexture(gl.TEXTURE_2D, names);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (i % COLUMNS) * w, Math.floor(i / COLUMNS) * h, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  }
  /** The room of a word: its own, or one whose cloud is gone. */
  function roomOf(l: Laid, list: readonly Laid[]): number {
    let i = rooms.findIndex((r) => r?.of === l.of);
    if (i < 0) i = rooms.findIndex((r) => !r || !list.some((o) => o.of === r.of));
    if (i >= 0 && rooms[i]?.name !== l.name) {
      rooms[i] = { of: l.of, name: l.name };
      write(i, l.name);
    }
    return i;
  }

  return (lensView, cam, list, hole, picture) => {
    let n = 0;
    gl.activeTexture(gl.TEXTURE0);
    for (const l of list) {
      const i = roomOf(l, list);
      if (i < 0 || l.alpha < 0.01 || n >= rooms.length) continue;
      const o = n * STRIDE;
      f[o / 4] = l.at[0];
      f[o / 4 + 1] = l.at[1];
      f[o / 4 + 2] = l.at[2];
      f[o / 4 + 3] = (ROOM.w / 2) * l.unit;
      f[o / 4 + 4] = (i % COLUMNS) / COLUMNS;
      f[o / 4 + 5] = Math.floor(i / COLUMNS) / ROWS;
      for (let k = 0; k < 3; k++) b[o + 24 + k] = l.ink[k]!;
      b[o + 27] = clamp(l.alpha, 0, 1) * 255;
      b[o + 28] = clamp(l.open, 0, 1) * 255;
      n += 1;
    }
    if (!n) return;
    paint.use();
    paint.m('uLens', lensView);
    paint.v('uRight', cam.right);
    paint.v('uUp', cam.up);
    paint.v('uEye', cam.at);
    tear(paint, cam, hole);
    paint.tex('uPictures', 1, picture);
    paint.tex('uNames', 0, names);
    gl.bindVertexArray(all);
    gl.bindBuffer(gl.ARRAY_BUFFER, data);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, b, 0, n * STRIDE);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };
}
