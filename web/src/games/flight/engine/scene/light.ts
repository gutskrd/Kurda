/**
 * The light of the flight, from a low morning sun to the last of the afternoon. Nothing in it is a chosen colour: the sky
 * is worked out from how air scatters the sun's light (blue most of all, so what is left near a low sun is gold), and the
 * sun's own colour, the light the sky throws on the land and the haze over far hills are all taken from that same sky.
 */
import { clamp01, mix } from '../paint';
import type { GL, Program } from './gl';
import { type Vec3, unit } from './math';

export interface Light {
  /** toward the sun */
  sun: Vec3;
  sunColour: Vec3;
  /** the light of the whole sky on a face that looks up */
  sky: Vec3;
  /** what the land throws back */
  bounce: Vec3;
  /** how far the shutter is open */
  shine: number;
  /** how far the windows are lit */
  lamps: number;
}

/** The sky as a small picture: across, how far a direction is turned from the sun; up, how high it looks. */
const ACROSS = 32;
const UP = 32;
/** The sun stands this far left of the way the valley runs. */
const ASIDE = 0.27;

/** Per kilometre of air at sea level, for red, green and blue: the air itself, the dust in it, and ozone, which only takes. */
const AIR: Vec3 = [0.0058, 0.0135, 0.0331];
const DUST = 0.0085;
const OZONE: Vec3 = [0.00065, 0.00188, 0.000085];
const AIR_HIGH = 8;
const DUST_HIGH = 1.3;
const LEAN = 0.78;

/** How many times as much air lies along a slanted way as straight up; `up` is the sine of how high it looks. */
const slant = (up: number): number => {
  const e = (Math.asin(Math.max(0, up)) * 180) / Math.PI;
  return 1 / (Math.max(0, up) + 0.50572 * (e + 6.07995) ** -1.6364);
};
/** What is left of the sun's light, `k` a colour of it, after its way through the air down to height `h`. */
const left = (k: number, h: number, thick: number): number => Math.exp(-thick * (AIR[k]! * AIR_HIGH * Math.exp(-h / AIR_HIGH) + DUST * 1.1 * DUST_HIGH * Math.exp(-h / DUST_HIGH) + OZONE[k]! * 22));

function skyOf(sunUp: number): Float32Array {
  const out = new Float32Array(ACROSS * UP * 4);
  const sunSlant = slant(sunUp);
  const sunFlat = Math.sqrt(1 - sunUp * sunUp);
  // an eye and a camera both get used to a low sun, and see all it colours paler than it is
  const used = mix(0.26, 0.04, clamp01((sunUp - 0.06) / 0.2));
  const STEPS = 14;
  for (let j = 0; j < UP; j++) {
    const up = Math.max(0.004, ((j + 0.5) / UP) ** 2);
    const flat = Math.sqrt(1 - up * up);
    const far = Math.min(320, 60 * slant(up) * 0.72);
    for (let i = 0; i < ACROSS; i++) {
      const half = (i + 0.5) / ACROSS;
      const c = up * sunUp + flat * sunFlat * (1 - 2 * half * half);
      const byAir = (3 / (16 * Math.PI)) * (1 + c * c);
      const byDust = ((3 / (8 * Math.PI)) * (1 - LEAN * LEAN) * (1 + c * c)) / ((2 + LEAN * LEAN) * (1 + LEAN * LEAN - 2 * LEAN * c) ** 1.5);
      const sum = [0, 0, 0];
      let air = 0;
      let dust = 0;
      let last = 0;
      for (let n = 1; n <= STEPS; n++) {
        const to = far * (n / STEPS) ** 2;
        const step = to - last;
        const at = (to + last) / 2;
        last = to;
        // the ground falls away under a level look
        const h = at * up + (at * at * flat * flat) / (2 * 6360);
        const a = Math.exp(-h / AIR_HIGH) * step;
        const d = Math.exp(-h / DUST_HIGH) * step;
        air += a;
        dust += d;
        for (let k = 0; k < 3; k++) {
          const eye = Math.exp(-(AIR[k]! * air + DUST * 1.1 * dust + OZONE[k]! * at * 0.12));
          const sun = left(k, h, sunSlant);
          // light that has been turned more than once comes from everywhere alike
          const round = 0.055 * Math.sqrt(sun) * (0.35 + sunUp);
          sum[k]! += eye * (sun * (AIR[k]! * a * byAir + DUST * d * byDust) + round * (AIR[k]! * a + DUST * d));
        }
      }
      const o = (j * ACROSS + i) * 4;
      // near the sun the sky is far brighter than any picture can show: it is held back, and keeps its colour
      const most = (sum[0]! * 0.3 + sum[1]! * 0.55 + sum[2]! * 0.15) * 20;
      const hold = 20 / (1 + 0.52 * Math.max(0, most - 0.6));
      for (let k = 0; k < 3; k++) out[o + k] = mix(sum[k]! * hold, (most / 20) * hold, used);
      out[o + 3] = 1;
    }
  }
  return out;
}

export interface Hour extends Light {
  picture: Float32Array;
}
let kept: { day: number; hour: Hour } | null = null;

/** The light at `day`, from 0 to 1. The sky is worked out anew only when the sun has moved enough to be seen. */
export function lightAt(day: number): Hour {
  const t = Math.round(clamp01(day) * 40) / 40;
  if (kept?.day === t) return kept.hour;
  const high = t < 0.5 ? mix(0.36, 0.21, t * 2) : mix(0.21, 0.066, t * 2 - 1);
  const up = Math.sin(high);
  const picture = skyOf(up);
  const sky = [0, 0, 0];
  let whole = 0;
  for (let j = 0; j < UP; j++) {
    const s = ((j + 0.5) / UP) ** 2;
    // rows lie closer together near the horizon, and a level look lights the ground less
    const w = s * ((j + 0.5) / UP);
    for (let i = 0; i < ACROSS; i++) for (let k = 0; k < 3; k++) sky[k]! += picture[(j * ACROSS + i) * 4 + k]! * w;
    whole += w * ACROSS;
  }
  const thick = slant(up);
  const pure: Vec3 = [left(0, 0.6, thick) * 5.4, left(1, 0.6, thick) * 5.4, left(2, 0.6, thick) * 5.4];
  const grey = pure[0] * 0.3 + pure[1] * 0.55 + pure[2] * 0.15;
  const sunColour = pure.map((v) => mix(v, grey, mix(0.36, 0.26, clamp01((up - 0.06) / 0.2)))) as unknown as Vec3;
  const skyLight = sky.map((v) => (v / whole) * 1.5) as unknown as Vec3;
  const bounce: Vec3 = [(sunColour[0] * up + skyLight[0]) * 0.16, (sunColour[1] * up + skyLight[1]) * 0.13, (sunColour[2] * up + skyLight[2]) * 0.08];
  const hour: Hour = {
    sun: unit([-Math.sin(ASIDE) * Math.cos(high), up, -Math.cos(ASIDE) * Math.cos(high)]),
    sunColour,
    sky: skyLight,
    bounce,
    shine: t < 0.5 ? mix(0.5, 0.66, t * 2) : mix(0.66, 1.5, (t * 2 - 1) ** 1.4),
    lamps: clamp01((t - 0.55) / 0.3),
    picture,
  };
  kept = { day: t, hour };
  return hour;
}

/** The sky's picture keeps this place among the textures, for every shader. */
const SKY_UNIT = 7;
/** Lays the hour's sky where the shaders look for it. */
export function makeAir(gl: GL): (hour: Hour) => void {
  const t = gl.createTexture();
  let laid: Hour | null = null;
  return (hour) => {
    gl.activeTexture(gl.TEXTURE0 + SKY_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (laid === hour) return;
    laid = hour;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, ACROSS, UP, 0, gl.RGBA, gl.FLOAT, hour.picture);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
  };
}

export const LIGHT = `
uniform vec3 uSun, uSunColour, uSky, uBounce, uEye;
uniform float uLamps, uShine;
uniform highp sampler2D uAir;
vec3 linear(vec3 c) { return c * c; }
// to the screen on a film curve, so bright things roll off softly and keep their colour
vec3 screen(vec3 x) { x *= uShine; return sqrt(clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.)); }
vec3 skyAt(vec3 dir) {
  float c = dot(normalize(dir.xz + vec2(1e-5)), normalize(uSun.xz));
  return texture(uAir, vec2(sqrt(clamp(.5 - .5 * c, 0., 1.)), sqrt(clamp(dir.y, .0, 1.)))).rgb;
}
vec3 hazeAt(vec3 dir) { vec3 d = normalize(dir); return skyAt(vec3(d.x, max(d.y, .012), d.z)); }
// what lies between the eye and the land: it dims, blue first, and shines with the sky's own light, thickest low in the valley
vec3 air(vec3 c, vec3 rel) {
  float d = length(rel);
  float fall = rel.y * .0085;
  float low = abs(fall) < .001 ? 1. : (1. - exp(-fall)) / fall;
  float thick = d * low * exp(-max(uEye.y, 0.) * .0085);
  vec3 through = exp(-pow(thick * .00078, 1.25) * vec3(.8, .95, 1.2));
  return c * through + hazeAt(rel) * (1. - through) * .92;
}
vec3 lit(vec3 n) { return uSunColour * max(dot(n, uSun), 0.) + uSky * (.55 + .45 * n.y) + uBounce * (.5 - .5 * n.y); }
`;

export function shine(p: Program, l: Light, eye: Vec3): void {
  p.v('uSun', l.sun);
  p.v('uSunColour', l.sunColour);
  p.v('uSky', l.sky);
  p.v('uBounce', l.bounce);
  p.v('uEye', eye);
  p.f('uLamps', l.lamps);
  p.f('uShine', l.shine);
  p.i('uAir', SKY_UNIT);
}
