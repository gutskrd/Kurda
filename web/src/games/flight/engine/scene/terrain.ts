/** The land itself: hills of rock and grass, the painted floor of the valley laid along the river, and the river. */
import { FLOOR, FLOOR_HALF, LAND, groundAt, noise, riverX } from './valley';
import { buffer, lay, program, shape, type GL, type Program } from './gl';
import { LIGHT, shine, type Light } from './light';
import type { Mat4, Vec3 } from './math';
import type { Pictures } from './pictures';
import { clamp } from '../paint';

const ROW = 8;
const CHUNK = 48;
const CHUNKS = LAND / (ROW * CHUNK);
/** Across: close together where the pigeon flies, wider apart on the far slopes. */
const ACROSS: readonly number[] = (() => {
  const half = [0, 4, 7, 10, 14, 20, 28, 36, 44, 51, 58, 65, 72, 79, 86, 93, 100, 108, 116, 125, 134, 144, 154, 165, 177, 190, 204, 220, 237, 256, 277, 296, 315, 334, 353, 373, 393, 413, 434, 455, 477, 500, 524, 549, 576, 606, 640, 680];
  return [...half.slice(1).reverse().map((v) => -v), ...half];
})();
const STRIDE = 28;
/** The way to the sun over the ground, as light.ts has it. */
const ASIDE = 0.27;

const VERTEX = `
layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in vec4 kind; layout(location=3) in vec2 floorAt;
uniform mat4 uLens; uniform float uShift;
out vec3 vRel, vNormal, vWorld; out vec4 vKind; out vec2 vFloor;
uniform vec3 uEye;
void main() {
  vec3 p = at + vec3(0., 0., uShift);
  vRel = p - uEye; vNormal = normal; vKind = kind; vFloor = floorAt; vWorld = at;
  gl_Position = uLens * vec4(p, 1.);
}`;
/** How often the grain is laid along one length of the land: whole numbers, so it meets itself. */
const turns = (n: number): string => (n / LAND).toFixed(8);
/** The same laid at a slant, so that no two sizes of grain line up into a weave. */
const slant = (a: number, b: number): string => `mat2(${turns(a)}, ${turns(b)}, ${turns(-b)}, ${turns(a)})`;
const FRAGMENT = `
${LIGHT}
in vec3 vRel, vNormal, vWorld; in vec4 vKind; in vec2 vFloor; out vec4 ink;
uniform sampler2D uFloor, uDetail; uniform float uTime;
void main() {
  float d = length(vRel);
  vec3 eye = -vRel / d;
  vec2 su = vec2(vWorld.x, -vWorld.z);
  float near = exp(-d * .0035);
  vec3 broad = texture(uDetail, su * ${turns(23)}).rgb - .5;
  vec3 fine = texture(uDetail, ${slant(139, 58)} * su).rgb - .5;
#ifdef PLAIN
  vec3 grit = vec3(0.);
#else
  vec2 speck = ${slant(-262, 357)} * su;
  vec3 grit = texture(uDetail, speck).rgb - .5;
  // only its small marks: the large ones would show how often it is laid
  grit.b -= (textureLod(uDetail, speck, 5.).b - .5) * .85;
#endif
  float hills = smoothstep(.35, .65, vKind.z + broad.b * .5 + fine.b * .3);

  // ── the hills: grass and earth where the soil holds, bare rock where it is too steep, oaks in the folds, snow on top
  vec2 slope = broad.rg * .95 + fine.rg * (.3 + .6 * near) + grit.rg * .35 * near;
  vec3 g = normalize(vNormal);
  vec3 n = normalize(g - vec3(slope.x, 0., -slope.y) * mix(.5, 1.5, hills));
  float steep = 1. - g.y;
  float high = vWorld.y;
  float stuff = broad.b * .6 + fine.b * .45 + grit.b * .3 * near;
  float damp = clamp(vKind.w * 1.2 - .1 - high * .0035 + broad.b * .7, 0., 1.);
  vec3 grass = mix(vec3(.165, .135, .062), vec3(.062, .078, .024), damp);
  vec3 earth = vec3(.15, .108, .066);
  vec3 rock = mix(vec3(.21, .185, .152), vec3(.105, .093, .082), clamp(steep * 1.7 - .25 - stuff, 0., 1.));
  vec3 c = mix(grass, earth, smoothstep(.1, .3, steep + stuff * .28));
  c = mix(c, rock, smoothstep(.2, .36, steep + stuff * .3 + high * .0011 - .04));
  // far off, a wood is only a darker grain on the slope
  float wood = smoothstep(.02, .16, fine.b + broad.b * .7 + (vKind.w - .5) * .7 - high * .0022) * smoothstep(.5, .34, steep) * smoothstep(120., 420., d);
  c = mix(c, vec3(.034, .042, .017), wood * .8);
  c *= 1. + stuff * .9;
  float snow = smoothstep(128., 190., high + broad.b * 60. + fine.b * 20. - steep * 70.);
  c = mix(c, vec3(.74, .77, .82), snow);

  // ── the floor of the valley
  // close by, the picture is finer than it was painted: its edges are broken up by the grain
  vec2 at = vFloor + (grit.rg * 1.5 + fine.rg * .8) * exp(-d * .012);
  vec3 field = .62 * linear(texture(uFloor, vec2(at.x / ${(FLOOR_HALF * 2).toFixed(1)} + .5, at.y / ${FLOOR.toFixed(1)})).rgb);
  field *= 1. + (fine.b * .5 + grit.b * 1.7 + (grit.r + grit.g) * 1.1) * near + broad.b * .4;
  c = mix(field, c, hills);

  // ── light: the sun where no hill stands before it, clouds drifting under it, and the sky from wherever it is open
  float sunUp = uSun.y / length(uSun.xz);
  float open = smoothstep(-.035, .05, sunUp - vKind.x);
#ifdef PLAIN
  float cloud = 1.;
#else
  float cloud = mix(.5, 1., smoothstep(-.12, .1, texture(uDetail, su * ${turns(2)} + vec2(uTime * .0016, 0.)).b - .5));
#endif
  float sun = open * cloud;
  float ao = vKind.y * (1. - clamp(length(slope) - .2, 0., 1.) * .35);
  vec3 light = uSunColour * max(dot(n, uSun), 0.) * sun + (uSky * (.5 + .5 * n.y) + uBounce * (1. - n.y)) * ao;
  // blades with the sun behind them let it through
  float blade = (1. - smoothstep(.12, .3, steep)) * (1. - snow) * pow(max(dot(-eye, uSun), 0.), 3.);
  light += uSunColour * vec3(.5, .55, .22) * blade * sun * .4;
  c *= light;

  // ── the river: the sky and the hills in it, broken by its ripples, and the sun in quick small glints
  float half_ = 7.5 + 1.4 * sin(18.8496 * vFloor.y / ${FLOOR.toFixed(1)} + .6) + .8 * sin(43.9823 * vFloor.y / ${FLOOR.toFixed(1)});
  float water = smoothstep(half_ + .5, half_ - .3, abs(vFloor.x) + fine.b * 2.2) * (1. - hills);
  if (water > 0.) {
    vec2 flow = vec2(vFloor.x, vFloor.y + uTime * 3.4);
    vec2 a = texture(uDetail, flow * vec2(.045, .028)).rg - .5;
#ifdef PLAIN
    vec2 b = a.yx;
#else
    vec2 b = texture(uDetail, flow.yx * vec2(.081, .113) + vec2(uTime * .02, .37)).rg - .5;
#endif
    vec2 rip = (a * .8 + b * .7) * (.5 + .5 * exp(-d * .006));
    vec3 wn = normalize(vec3(rip.x, 1.5, rip.y));
    float face = .02 + .98 * pow(1. - max(dot(eye, wn), 0.), 5.);
    vec3 r = reflect(-eye, wn);
    r.y = abs(r.y);
    vec3 hill = vec3(.07, .072, .045) * (uSky + uBounce + uSunColour * .12);
    vec3 above = mix(mix(hill, hazeAt(r), .35), skyAt(r), smoothstep(.04, .16, r.y + abs(a.x) * .1));
    // the sky round the sun is far brighter than the page can show: held back, or the river turns to one white sheet
    float full = dot(above, vec3(.3, .4, .3));
    above *= full > .6 ? (.6 + (full - .6) * .1) / full : 1.;
    float shallow = smoothstep(half_ * .55, half_, abs(vFloor.x) + a.y * 3.);
    vec3 bed = mix(vec3(.018, .062, .06), vec3(.1, .115, .075), shallow * .75);
    vec3 wet = mix(bed * (uSky * 1.6 + uSunColour * uSun.y * 1.6 * sun) * (1. + (a.x + b.y) * 1.4), above, clamp(face * 1.6, 0., 1.));
    vec3 h = normalize(eye + uSun);
    float gleam = pow(max(dot(wn, h), 0.), 900.) * 7. + pow(max(dot(wn, h), 0.), 90.) * .12;
    wet += uSunColour * gleam * (.02 + .98 * pow(1. - max(dot(eye, h), 0.), 5.)) * sun * 1.5;
    // white water where it runs over stones at the banks
    float foam = smoothstep(.2, .34, b.x + a.y * .8 + shallow * .16) * .5 * near;
    wet = mix(wet, vec3(.55) * (uSky + uSunColour * uSun.y * sun), foam);
    c = mix(c, wet, water);
  }
  ink = vec4(screen(air(c, vRel)), 1.);
}`;

export interface Terrain {
  draw(lensView: Mat4, light: Light, eye: Vec3, time: number, chunks: readonly number[], plain: boolean, pictures: Pictures): void;
  /** How high the land ahead of a place stands before the sun: the rise over the run. */
  shadeAt(u: number, s: number): number;
}

/** Which stretches of the land are in sight from `s`: whole numbers that go on past one length of it. */
export function inSight(s: number, far: number): number[] {
  const size = ROW * CHUNK;
  const out: number[] = [];
  for (let i = Math.floor((s - 60) / size); i * size < s + far; i++) out.push(i);
  return out;
}
export const chunkOf = (i: number): readonly [chunk: number, shift: number] => {
  const lap = Math.floor(i / CHUNKS);
  return [i - lap * CHUNKS, -lap * LAND];
};
export const chunkAt = (s: number): number => Math.floor((((s % LAND) + LAND) % LAND) / (ROW * CHUNK));
export { CHUNKS };

export function makeTerrain(gl: GL): Terrain {
  const cols = ACROSS.length;
  const around = LAND / ROW;
  const rows = around + 1;
  const heights = new Float32Array(cols * around);
  const pasts = new Float32Array(cols * around);
  for (let j = 0; j < around; j++) {
    ACROSS.forEach((u, i) => {
      const g = groundAt(u, j * ROW);
      heights[j * cols + i] = g.y;
      pasts[j * cols + i] = g.past;
    });
  }
  const rowOf = (j: number): number => ((j % around) + around) % around;
  const colOf = (u: number): number => {
    let lo = 0;
    let hi = cols - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (ACROSS[mid]! <= u) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  const heightAt = (u: number, s: number): number => {
    if (u <= ACROSS[0]! || u >= ACROSS[cols - 1]!) return -99;
    const i = colOf(u);
    const j = Math.floor(s / ROW);
    const fu = (u - ACROSS[i]!) / (ACROSS[i + 1]! - ACROSS[i]!);
    const fs = s / ROW - j;
    const a = rowOf(j) * cols + i;
    const b = rowOf(j + 1) * cols + i;
    return (heights[a]! * (1 - fu) + heights[a + 1]! * fu) * (1 - fs) + (heights[b]! * (1 - fu) + heights[b + 1]! * fu) * fs;
  };
  const shadeFrom = (u: number, s: number, y: number): number => {
    const x = riverX(s) + u;
    let most = 0;
    for (let d = 14; d < 620; d *= 1.27) {
      const s2 = s + Math.cos(ASIDE) * d;
      most = Math.max(most, (heightAt(x - Math.sin(ASIDE) * d - riverX(s2), s2) - y) / d);
    }
    return most;
  };

  const data = new ArrayBuffer(cols * rows * STRIDE);
  const f = new Float32Array(data);
  const b = new Uint8Array(data);
  const n8 = new Int8Array(data);
  for (let j = 0; j < rows; j++) {
    const s = j * ROW;
    const x0 = riverX(s);
    for (let i = 0; i < cols; i++) {
      const o = ((j * cols + i) * STRIDE) / 4;
      if (j === around) {
        // the last row is the first one again, one length on
        b.copyWithin(o * 4, i * STRIDE, (i + 1) * STRIDE);
        f[o + 2] = -s;
        f[o + 6] = s;
        continue;
      }
      const u = ACROSS[i]!;
      const h = heights[j * cols + i]!;
      f[o] = x0 + u;
      f[o + 1] = h;
      f[o + 2] = -s;
      const l = Math.max(0, i - 1);
      const r = Math.min(cols - 1, i + 1);
      const left = heights[j * cols + l]!;
      const right = heights[j * cols + r]!;
      const dx = (right - left) / (ACROSS[r]! - ACROSS[l]!);
      const up = heights[rowOf(j + 1) * cols + i]!;
      const dn = heights[rowOf(j - 1) * cols + i]!;
      const ds = (up - dn) / (2 * ROW);
      const len = Math.hypot(dx, 1, ds);
      n8[o * 4 + 12] = (-dx / len) * 127;
      n8[o * 4 + 13] = (1 / len) * 127;
      n8[o * 4 + 14] = (ds / len) * 127;
      // before the sun; how open to the sky; how far into the hills; how much water the soil holds
      const hollow = clamp(0.86 + (h - (left + right + up + dn) / 4) / 16, 0.45, 1);
      b[o * 4 + 16] = clamp(shadeFrom(u, s, h + 0.6), 0, 1) * 255;
      b[o * 4 + 17] = hollow * 255;
      b[o * 4 + 18] = clamp((pasts[j * cols + i]! + 6) / 12, 0, 1) * 255;
      b[o * 4 + 19] = clamp(noise(u + 900, s, 60, 91) * 0.7 + (1 - hollow) * 1.2 + 0.1, 0, 1) * 255;
      f[o + 5] = u;
      f[o + 6] = s;
    }
  }
  const index = new Uint16Array((cols - 1) * CHUNK * 6);
  let q = 0;
  for (let j = 0; j < CHUNK; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = j * cols + i;
      index.set([a, a + 1, a + cols, a + 1, a + cols + 1, a + cols], q);
      q += 6;
    }
  }
  const all = buffer(gl, new Uint8Array(data));
  const order = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  const chunk = Array.from({ length: CHUNKS }, (_, i) =>
    shape(gl, () => {
      lay(gl, all, STRIDE, [[0, 3, 'float', 0], [1, 3, 'sbyte', 12], [2, 4, 'byte', 16], [3, 2, 'float', 20]], i * CHUNK * cols * STRIDE);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    }),
  );
  // a phone that needs the simpler land never has to make ready the finer one, nor the other way about
  const inks: Partial<Record<'plain' | 'full', Program>> = {};
  return {
    shadeAt: (u, s) => shadeFrom(u, s, heightAt(u, s) + 4),
    draw(lensView, light, eye, time, chunks, plain, pictures) {
      const kind = plain ? 'plain' : 'full';
      const ink = (inks[kind] ??= program(gl, VERTEX, plain ? `#define PLAIN\n${FRAGMENT}` : FRAGMENT, []));
      ink.use();
      shine(ink, light, eye);
      ink.m('uLens', lensView);
      ink.f('uTime', time);
      ink.tex('uFloor', 0, pictures.of('land'));
      ink.tex('uDetail', 1, pictures.of('detail'));
      for (const i of chunks) {
        const [c, shift] = chunkOf(i);
        ink.f('uShift', shift);
        gl.bindVertexArray(chunk[c]!);
        gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
      }
    },
  };
}
