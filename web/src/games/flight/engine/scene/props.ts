/**
 * What stands on the land: poplars along the water, oaks on the slopes, villages of flat-roofed houses climbing them roof
 * above roof, flocks, and the old stone bridge. Trees were grown leaf by leaf beforehand (scripts/flight-art/trees.ts) and
 * stand facing the pigeon, thousands of them from one sheet, each with its shadow on the field; houses and the bridge are solid.
 */
import { clamp, clamp01, rng } from '../paint';
import { buffer, lay, program, shape, type GL, type Part } from './gl';
import { LIGHT, shine, type Light } from './light';
import type { Frame, Mat4 } from './math';
import type { Pictures } from './pictures';
import { CHUNKS, chunkAt, chunkOf } from './terrain';
import { LAND, groundAt, noise, riverHalf, riverX, valleyHalf } from './valley';

/** The first picture of each kind on the sheet, and how many there are of it. */
const POPLAR = [0, 8] as const;
const OAK = [8, 3] as const;
const WALNUT = [11, 2] as const;
const ALMOND = [13, 1] as const;
const BUSH = [14, 1] as const;
const SHEEP = [15, 1] as const;

interface Sprite {
  u: number;
  s: number;
  tall: number;
  cell: number;
  tint: number;
  /** on level ground it throws a whole shadow */
  shade: number;
}

/** Everything that grows or grazes, over one length of the land. */
function sprites(): Sprite[] {
  const r = rng(812);
  const out: Sprite[] = [];
  const add = (u: number, s: number, tall: number, [first, count]: readonly [number, number], shade = 1): void => {
    out.push({ u, s: ((s % LAND) + LAND) % LAND, tall, cell: first + Math.floor(r() * count), tint: r(), shade });
  };
  // poplars in loose groups along the banks, willows and brush between them, with room to see the water
  for (const side of [-1, 1]) {
    let s = 0;
    while (s < LAND) {
      const group = 2 + Math.floor(r() * 9);
      const age = 0.62 + r() * 0.5;
      for (let i = 0; i < group && s < LAND; i++) {
        add(side * (riverHalf(s) + 5 + r() * 5), s, (10 + r() * 6) * age, POPLAR);
        s += 2.6 + r() * 5;
      }
      s += 10 + r() * 46;
    }
    for (s = 0; s < LAND; s += 1.6 + r() * 6) add(side * (riverHalf(s) + 2.8 + r() ** 2 * 9), s, 0.9 + r() * r() * 4.4, BUSH);
  }
  // rows between some of the fields, and walnuts, almonds and brush along the rest
  for (let s = 30; s < LAND; s += 26 + r() * 44) {
    const side = r() < 0.5 ? -1 : 1;
    const from = riverHalf(s) + 16;
    const to = valleyHalf(s, side) - 2;
    const way = (r() - 0.5) * 0.3;
    if (r() < 0.3) for (let u = from + r() * 12; u < to; u += 3 + r() * 5) add(side * u, s + (u - from) * way + (r() - 0.5) * 2, 7 + r() * 6, POPLAR);
    else for (let u = from + r() * 9; u < to; u += 4 + r() * 15) add(side * u, s + (u - from) * way + (r() - 0.5) * 7, 2 + r() * 6.5, r() < 0.5 ? BUSH : r() < 0.2 ? ALMOND : WALNUT);
  }
  // oaks thick in the folds of the lower slopes and thinner toward the rock
  for (let i = 0; i < 15000; i++) {
    const s = r() * LAND;
    const side = r() < 0.5 ? -1 : 1;
    const u = side * (valleyHalf(s, side) + r() ** 1.4 * 260);
    const g = groundAt(u, s);
    if (g.past < 3 || g.y > 125) continue;
    const thick = clamp01((noise(u + 900, s, 60, 91) * 0.7 + noise(u + 500, s, 170, 59) * 0.5 - 0.5) * 3.4) * (1 - clamp01((g.y - 55) / 70)) + 0.05;
    if (r() > thick * 0.8) continue;
    add(u, s, 2.6 + r() * 5, r() < 0.2 ? BUSH : r() < 0.06 ? WALNUT : OAK, 0);
  }
  for (const [s, side] of [[420, 1], [1260, -1], [2010, 1], [2700, -1]] as const) {
    const u = side * (valleyHalf(s, side) - 4);
    for (let i = 0; i < 44; i++) add(u + (r() + r() - 1) * 26, s + (r() + r() - 1) * 34, 1.15 + r() * 0.3, SHEEP, 0);
  }
  return out;
}

interface House {
  u: number;
  s: number;
  y: number;
  w: number;
  d: number;
  h: number;
  turn: number;
  ink: number;
  seed: number;
}

/** Five villages on the first rise above the fields, each house standing a step higher than the one before it. */
function houses(): House[] {
  const r = rng(99);
  const out: House[] = [];
  for (const [at, side] of [[250, -1], [840, 1], [1500, -1], [2130, 1], [2790, -1]] as const) {
    for (let step = 0; step < 7; step++) {
      const wide = 62 - step * 6 + r() * 10;
      let s = at - wide / 2 + r() * 8;
      while (s < at + wide / 2) {
        const w = 6 + r() * 5;
        const d = 7 + r() * 3;
        const u = side * (valleyHalf(s, side) + 5 + step * 8.6 + r() * 2);
        const g = groundAt(u, s);
        if (r() < 0.93) out.push({ u, s: s + w / 2, y: g.y, w, d, h: 3.6 + r() * 1.4 + (r() < 0.22 ? 2.8 : 0), turn: (r() - 0.5) * 0.24, ink: Math.floor(r() * 4), seed: Math.floor(r() * 250) });
        s += w + (r() < 0.25 ? 3.4 : 0.5);
      }
    }
  }
  return out;
}

/** What stands in each stretch of the land, side by side in one buffer: `sets` of it, so a slow phone can leave some out. */
function byChunk<T extends { s: number }>(list: readonly T[], sets = 1): { sorted: T[]; from: number[] } {
  // within a stretch the farthest comes first, so soft edges lie over what is behind them
  const placed = list.map((x, i) => ({ x, key: chunkAt(x.s) * sets + (i % sets) })).sort((a, b) => a.key - b.key || b.x.s - a.x.s);
  const from = Array.from({ length: CHUNKS * sets + 1 }, (_, k) => placed.findIndex((p) => p.key >= k)).map((i) => (i < 0 ? placed.length : i));
  return { sorted: placed.map((p) => p.x), from };
}

const SPRITE = 24;
const SPRITE_PARTS: readonly Part[] = [[1, 4, 'float', 0], [2, 4, 'byte', 16]];
const SPRITE_VERTEX = `
layout(location=0) in vec2 corner; layout(location=1) in vec4 at; layout(location=2) in vec4 kind;
uniform mat4 uLens; uniform float uShift; uniform vec3 uRight, uUp; uniform vec3 uSun, uEye;
out vec2 vUv; out vec3 vRel; flat out float vCell; out float vTint, vHigh, vOpen;
void main() {
  float cell = floor(kind.x * 255. + .5);
  bool slim = cell < 7.5;
  vec3 p = at.xyz + vec3(0., 0., uShift);
  float tall = at.w, wide = slim ? tall * .25 : tall;
  float rise = uSun.y / length(uSun.xz);
  vOpen = smoothstep(-.06, .08, rise - kind.w);
#ifdef SHADOW
  vec3 away = -normalize(vec3(uSun.x, 0., uSun.z));
  vec3 side = vec3(-away.z, 0., away.x);
  p += side * corner.x * wide * .92 + away * corner.y * tall * min(1. / max(rise, .1), 4.) + vec3(0., .12, 0.);
  if (kind.z < .5) p = vec3(0., -9999., 0.);
#else
  p += uRight * corner.x * wide + normalize(mix(vec3(0., 1., 0.), uUp, .35)) * corner.y * tall;
#endif
  vRel = p - uEye; vTint = kind.y; vHigh = corner.y; vCell = cell;
  float k = cell - 8.;
  vUv = slim ? vec2((cell + .5 + corner.x * .97) / 8., (1. - corner.y * .985 - .008) * .5) : vec2((mod(k, 4.) + .5 + corner.x * .98) * .25, .5 + (floor(k / 4.) + 1. - corner.y * .98 - .012) * .25);
  gl_Position = uLens * vec4(p, 1.);
#ifdef SHADOW
  // judged a little nearer than it is: ground that rises through a level shadow would cut it off along a hard line
  vec4 near = uLens * vec4(p - normalize(vRel) * min(6., length(vRel) * .5), 1.);
  gl_Position.z = near.z / near.w * gl_Position.w;
#endif
}`;
const TREE_FRAGMENT = `
${LIGHT}
in vec2 vUv; in vec3 vRel; flat in float vCell; in float vTint, vHigh, vOpen; out vec4 ink; uniform sampler2D uPictures;
void main() {
  vec4 t = texture(uPictures, vUv);
  float a = clamp((t.a - .36) / max(fwidth(t.a), .08) + .5, 0., 1.);
  // a bush or an oak meets the ground in tufts, never in a straight line
  a *= vCell < 7.5 ? 1. : smoothstep(.0, .05, vHigh - .035 * (.5 + .5 * sin(vUv.x * 610.) * sin(vUv.x * 1430.)));
  if (a < .06) discard;
  float sun = t.r * t.r, sky = t.g * t.g, hue = t.b * t.b;
  vec3 leaf = vCell < 7.5 ? vec3(.052, .078, .02) : vCell < 10.5 ? vec3(.047, .056, .021) : vCell < 12.5 ? vec3(.04, .064, .019) : vCell < 13.5 ? vec3(.4, .29, .27) : vCell < 14.5 ? vec3(.046, .062, .024) : vec3(.5, .46, .38);
  float wool = step(14.5, vCell);
  leaf *= mix(vec3(.72, .8, .8), vec3(1.42, 1.18, 1.), mix(hue, vTint, .55));
  leaf = mix(leaf, vec3(.085, .07, .056), smoothstep(.13, .08, hue));
  vec3 eye = normalize(vRel);
  float front = smoothstep(.2, -.6, dot(eye, uSun));
  // light that comes through a leaf is greener and more golden than the light it throws back
  vec3 through = mix(leaf * vec3(1.75, 1.95, .8), leaf, wool);
  vec3 c = leaf * (uSky * (.16 + .95 * sky) + uBounce * .6) + mix(through * sun, leaf * (.12 + .6 * sky), front) * uSunColour * vOpen * .62;
  ink = vec4(screen(air(c, vRel)), a);
}`;
const SHADOW_FRAGMENT = `
in vec2 vUv; in vec3 vRel; flat in float vCell; in float vTint, vHigh, vOpen; out vec4 ink; uniform sampler2D uPictures;
void main() {
  float a = texture(uPictures, vUv, 1.2).a * mix(.62, .4, vHigh) * vOpen * exp(-length(vRel) * .0014);
  ink = vec4(vec3(.03, .045, .06), a);
}`;

const HOUSE = 32;
const HOUSE_PARTS: readonly Part[] = [[2, 4, 'float', 0], [3, 3, 'float', 16], [4, 4, 'byte', 28]];
const HOUSE_VERTEX = `
layout(location=0) in vec3 corner; layout(location=1) in vec3 face;
layout(location=2) in vec4 at; layout(location=3) in vec3 size; layout(location=4) in vec4 kind;
uniform mat4 uLens; uniform float uShift; uniform vec3 uEye;
out vec3 vRel, vNormal, vBox, vSize; flat out vec3 vFace; flat out vec4 vKind;
void main() {
  float c = cos(at.w), s = sin(at.w);
  vec3 q = vec3(corner.x * size.x, corner.y > .5 ? size.y : -7., corner.z * size.z);
  vBox = q; vSize = size; vFace = face; vKind = kind;
  vec3 p = vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x) + at.xyz + vec3(0., 0., uShift);
  vNormal = vec3(c * face.x + s * face.z, face.y, c * face.z - s * face.x);
  vRel = p - uEye;
  gl_Position = uLens * vec4(p, 1.);
}`;
const HOUSE_FRAGMENT = `
${LIGHT}
in vec3 vRel, vNormal, vBox, vSize; flat in vec3 vFace; flat in vec4 vKind; out vec4 ink;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + vKind.y * 91.7) * 43758.5453); }
void main() {
  vec3 walls[4] = vec3[4](vec3(.87, .8, .67), vec3(.8, .7, .55), vec3(.92, .88, .79), vec3(.74, .63, .5));
  vec3 c = linear(walls[int(vKind.x * 255. + .5)]) * .52;
  float glow = 0.;
  float ao = 1.;
  if (vFace.y > .5) {
    // a roof of rolled earth, with a low rim round it
    vec2 e = vSize.xz * .5 - abs(vBox.xz);
    float rim = step(min(e.x, e.y), .42);
    c = mix(c * vec3(.86, .82, .76), c * 1.12, rim);
    ao = mix(.86 + .14 * smoothstep(.42, 1.6, min(e.x, e.y)), 1., rim);
  } else {
    float along = vFace.x != 0. ? vBox.z : vBox.x;
    float wide = vFace.x != 0. ? vSize.z : vSize.x;
    float up = vBox.y;
    float n = max(1., floor(wide / 2.7));
    float g = (along / wide + .5) * n;
    vec2 q = vec2((fract(g) - .5) * wide / n, fract(up / 3.1) * 3.1);
    float pane = step(abs(q.x), .44) * step(1.1, q.y) * step(q.y, 2.25) * step(.0, up) * step(up, vSize.y - .5);
    float id = hash(vec2(floor(g) + vFace.x * 7. + vFace.z * 13., floor(up / 3.1)));
    c *= .93 + .07 * hash(floor(vec2(along, up) * 2.2));
    c = mix(c, c * .62, step(vSize.y - .28, up));
    c = mix(c, vec3(.03, .045, .06), pane);
    glow = pane * step(.38, id) * uLamps;
    ao = .62 + .38 * smoothstep(-.6, 2.4, up);
  }
  vec3 light = uSunColour * max(dot(normalize(vNormal), uSun), 0.) + (uSky * (.6 + .4 * vNormal.y) + uBounce * 1.4 * (1. - vNormal.y)) * ao;
  c = c * light + vec3(3.1, 1.35, .36) * glow;
  ink = vec4(screen(mix(air(c, vRel), c, glow * .55)), 1.);
}`;

/** The five faces of a house that can be seen, each corner with the way its face looks. */
function box(): Float32Array {
  const out: number[] = [];
  const face = (n: readonly [number, number, number], a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]): void => {
    for (const p of [a, b, c, a, c, d]) out.push(p[0]!, p[1]!, p[2]!, ...n);
  };
  const [l, h] = [-0.5, 0.5];
  face([0, 1, 0], [l, 1, l], [l, 1, h], [h, 1, h], [h, 1, l]);
  face([0, 0, 1], [l, 0, h], [h, 0, h], [h, 1, h], [l, 1, h]);
  face([0, 0, -1], [h, 0, l], [l, 0, l], [l, 1, l], [h, 1, l]);
  face([1, 0, 0], [h, 0, h], [h, 0, l], [h, 1, l], [h, 1, h]);
  face([-1, 0, 0], [l, 0, l], [l, 0, h], [l, 1, h], [l, 1, l]);
  return new Float32Array(out);
}

/** Where the old bridges stand: one high arch of cut stone, its road climbing to the middle and down again. */
const BRIDGES = [610, 1840, 2520] as const;
function bridge(): Float32Array {
  const out: number[] = [];
  const HALF = 30;
  const ARCH = 11.5;
  const DEEP = 2.6;
  const N = 40;
  const road = (x: number): number => 1.2 + 12 * Math.cos(clamp(Math.abs(x) / HALF, 0, 1) * Math.PI * 0.5) ** 1.25;
  const under = (x: number): number => (Math.abs(x) < ARCH ? Math.sqrt(Math.max(0, 1 - (x / ARCH) ** 2)) * 10.6 - 1 : -5);
  const quad = (n: readonly number[], ...p: ReadonlyArray<readonly number[]>): void => {
    for (const i of [0, 1, 2, 0, 2, 3]) out.push(...p[i]!, ...n);
  };
  const xs = [...Array.from({ length: N + 1 }, (_, i) => -HALF + (2 * HALF * i) / N), -ARCH, ARCH].sort((a, b) => a - b);
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i]!;
    const b = xs[i + 1]!;
    if (b - a < 1e-6) continue;
    const mid = (a + b) / 2;
    const inside = Math.abs(mid) < ARCH;
    const ua = inside ? under(a) : -5;
    const ub = inside ? under(b) : -5;
    const slope = (road(b) - road(a)) / (b - a);
    for (const z of [-DEEP, DEEP]) quad([0, 0, Math.sign(z)], [a, ua, z], [b, ub, z], [b, road(b) + 0.9, z], [a, road(a) + 0.9, z]);
    quad([-slope, 1, 0], [a, road(a), -DEEP], [b, road(b), -DEEP], [b, road(b), DEEP], [a, road(a), DEEP]);
    for (const z of [-DEEP + 0.5, DEEP - 0.5]) {
      quad([-slope, 1, 0], [a, road(a) + 0.9, z - 0.5], [b, road(b) + 0.9, z - 0.5], [b, road(b) + 0.9, z + 0.5], [a, road(a) + 0.9, z + 0.5]);
      quad([0, 0, -Math.sign(z)], [a, road(a), z - Math.sign(z) * 0.5], [b, road(b), z - Math.sign(z) * 0.5], [b, road(b) + 0.9, z - Math.sign(z) * 0.5], [a, road(a) + 0.9, z - Math.sign(z) * 0.5]);
    }
    if (inside) quad([-mid / ARCH, -0.5, 0], [a, ua, -DEEP], [b, ub, -DEEP], [b, ub, DEEP], [a, ua, DEEP]);
  }
  return new Float32Array(out);
}
const BRIDGE_VERTEX = `
layout(location=0) in vec3 at; layout(location=1) in vec3 normal;
uniform mat4 uLens; uniform vec4 uPlace; uniform vec3 uEye; out vec3 vRel, vNormal, vOwn;
void main() {
  float c = cos(uPlace.w), s = sin(uPlace.w);
  vec3 p = vec3(c * at.x + s * at.z, at.y, c * at.z - s * at.x) + uPlace.xyz;
  vNormal = vec3(c * normal.x + s * normal.z, normal.y, c * normal.z - s * normal.x); vOwn = at; vRel = p - uEye;
  gl_Position = uLens * vec4(p, 1.);
}`;
const BRIDGE_FRAGMENT = `
${LIGHT}
in vec3 vRel, vNormal, vOwn; out vec4 ink;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 n = normalize(vNormal);
  vec2 q = abs(n.z) > .5 ? vOwn.xy : vOwn.xz;
  // the ring of long stones round the arch, and courses of cut stone above it
  float r = length(vec2(vOwn.x / 11.5, (vOwn.y + 1.) / 10.6));
  bool ring = abs(n.z) > .5 && r > 1. && r < 1.16;
  vec2 cell = ring ? vec2(atan(vOwn.x, vOwn.y + 1.) * 9., 0.) : vec2(q.x / 1.5 + mod(floor(q.y / .8), 2.) * .5, q.y / .8);
  vec2 g = abs(fract(cell) - .5);
  float seam = smoothstep(.43, .49, ring ? g.x : max(g.x, g.y));
  vec3 c = linear(vec3(.8, .72, .6)) * .5 * (.78 + .4 * hash(floor(cell))) * (1. - seam * .45 * exp(-length(vRel) * .008));
  if (ring) c *= 1.18;
  vec3 light = uSunColour * max(dot(n, uSun), 0.) + uSky * (.62 + .38 * n.y) + uBounce * 1.6 * (1. - n.y);
  ink = vec4(screen(air(c * light, vRel)), 1.);
}`;

export interface Props {
  solid(lensView: Mat4, light: Light, cam: Frame, chunks: readonly number[]): void;
  /** `shaded` are the stretches near enough for their trees' shadows to be seen; `sparse` leaves every other tree out. */
  trees(lensView: Mat4, light: Light, cam: Frame, chunks: readonly number[], shaded: readonly number[], sparse: boolean, pictures: Pictures): void;
}

export function makeProps(gl: GL, shadeAt: (u: number, s: number) => number): Props {
  const corners = buffer(gl, new Float32Array([-0.5, 0, 0.5, 0, -0.5, 1, 0.5, 1]));

  const trees = byChunk(sprites(), 2);
  const data = new ArrayBuffer(trees.sorted.length * SPRITE);
  const f = new Float32Array(data);
  const b = new Uint8Array(data);
  trees.sorted.forEach((t, i) => {
    const o = i * SPRITE;
    f[o / 4] = riverX(t.s) + t.u;
    // brush has no stem to see
    f[o / 4 + 1] = groundAt(t.u, t.s).y - t.tall * (t.cell === BUSH[0] ? 0.16 : 0.02);
    f[o / 4 + 2] = -t.s;
    f[o / 4 + 3] = t.tall;
    b[o + 16] = t.cell;
    b[o + 17] = t.tint * 255;
    b[o + 18] = t.shade * 255;
    b[o + 19] = clamp01(shadeAt(t.u, t.s)) * 255;
  });
  const treeData = buffer(gl, new Uint8Array(data));
  const treeShapes = Array.from({ length: CHUNKS * 2 }, (_, c) =>
    shape(gl, () => {
      lay(gl, corners, 8, [[0, 2, 'float', 0]]);
      lay(gl, treeData, SPRITE, SPRITE_PARTS, trees.from[c]! * SPRITE, 1);
    }),
  );

  const homes = byChunk(houses());
  const homeBytes = new ArrayBuffer(homes.sorted.length * HOUSE);
  const hf = new Float32Array(homeBytes);
  const hb = new Uint8Array(homeBytes);
  homes.sorted.forEach((t, i) => {
    const o = i * HOUSE;
    hf.set([riverX(t.s) + t.u, t.y, -t.s, t.turn, t.d, t.h, t.w], o / 4);
    hb[o + 28] = t.ink;
    hb[o + 29] = t.seed;
  });
  const homeData = buffer(gl, new Uint8Array(homeBytes));
  const cube = buffer(gl, box());
  const homeShapes = Array.from({ length: CHUNKS }, (_, c) =>
    shape(gl, () => {
      lay(gl, cube, 24, [[0, 3, 'float', 0], [1, 3, 'float', 12]]);
      lay(gl, homeData, HOUSE, HOUSE_PARTS, homes.from[c]! * HOUSE, 1);
    }),
  );
  const stones = bridge();
  const bridgeShape = shape(gl, () => lay(gl, buffer(gl, stones), 24, [[0, 3, 'float', 0], [1, 3, 'float', 12]]));

  const treeInk = program(gl, SPRITE_VERTEX, TREE_FRAGMENT, []);
  const shadowInk = program(gl, `#define SHADOW\n${SPRITE_VERTEX}`, SHADOW_FRAGMENT, []);
  const houseInk = program(gl, HOUSE_VERTEX, HOUSE_FRAGMENT, []);
  const bridgeInk = program(gl, BRIDGE_VERTEX, BRIDGE_FRAGMENT, []);

  return {
    solid(lensView, light, cam, chunks) {
      houseInk.use();
      shine(houseInk, light, cam.at);
      houseInk.m('uLens', lensView);
      for (const i of chunks) {
        const [c, shift] = chunkOf(i);
        const n = homes.from[c + 1]! - homes.from[c]!;
        if (!n) continue;
        houseInk.f('uShift', shift);
        gl.bindVertexArray(homeShapes[c]!);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, n);
      }
      bridgeInk.use();
      shine(bridgeInk, light, cam.at);
      bridgeInk.m('uLens', lensView);
      gl.bindVertexArray(bridgeShape);
      for (const i of chunks) {
        const [c, shift] = chunkOf(i);
        for (const s of BRIDGES) {
          if (chunkAt(s) !== c) continue;
          bridgeInk.f('uPlace', riverX(s), 0, -s + shift, -Math.atan((riverX(s + 4) - riverX(s - 4)) / 8));
          gl.drawArrays(gl.TRIANGLES, 0, stones.length / 6);
        }
      }
    },
    trees(lensView, light, cam, chunks, shaded, sparse, pictures) {
      for (const ink of [shadowInk, treeInk]) {
        const shadow = ink === shadowInk;
        ink.use();
        shine(ink, light, cam.at);
        ink.m('uLens', lensView);
        ink.v('uRight', cam.right);
        ink.v('uUp', cam.up);
        ink.tex('uPictures', 0, pictures.of('trees'));
        gl.enable(gl.BLEND);
        if (shadow) {
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);
        } else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        for (const i of [...(shadow ? shaded : chunks)].reverse()) {
          const [c, shift] = chunkOf(i);
          ink.f('uShift', shift);
          for (let k = c * 2; k < c * 2 + (sparse ? 1 : 2); k++) {
            gl.bindVertexArray(treeShapes[k]!);
            gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, trees.from[k + 1]! - trees.from[k]!);
          }
        }
        if (shadow) gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    },
  };
}

