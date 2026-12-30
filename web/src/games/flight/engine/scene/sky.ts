/** The sky, the sun in it, and the far snow-topped mountains that close the valley, lit for the hour and seen through the air. */
import { program, shape, type GL } from './gl';
import { LIGHT, shine, type Light } from './light';
import type { Frame } from './math';

/** As scripts/flight-art/ranges.ts painted them: how a slope is written, and the angles the picture spans. */
const SLOPE = 0.16;
const RANGE_UP = 0.2;
const RANGE_DOWN = 0.012;

const VERTEX = `
layout(location=0) in float id; uniform vec3 uRight, uUp, uBack; uniform vec3 uLensShape; out vec3 vDir;
void main() {
  vec2 p = vec2(float(gl_VertexID & 1) * 4. - 1., float(gl_VertexID >> 1) * 4. - 1.);
  vDir = -uBack + uRight * p.x * uLensShape.x * uLensShape.y + uUp * (p.y - uLensShape.z) * uLensShape.x;
  gl_Position = vec4(p, 1., 1.);
}`;
const FRAGMENT = `
${LIGHT}
in vec3 vDir; out vec4 ink; uniform sampler2D uRanges;
void main() {
  vec3 dir = normalize(vDir);
  float h = max(dir.y, 0.);
  vec3 c = skyAt(vec3(dir.x, h, dir.z));
  float toSun = max(dot(dir, uSun), 0.);
  float disc = smoothstep(.99985, .99996, toSun);
  c += uSunColour * (disc * 9. + pow(toSun, 1800.) * .8 + pow(toSun, 220.) * .1);
  float az = atan(dir.x, -dir.z) / 6.2831853;
  float el = asin(clamp(dir.y, -1., 1.));
  float up = (el + ${RANGE_DOWN}) / ${(RANGE_UP + RANGE_DOWN).toFixed(3)};
  if (up < 1.) {
    // both sides of the turn are read by the same measure, so no line shows where it closes
    vec2 at = vec2(az * 3. + .62, 1. - max(up, .004));
    vec4 m = textureGrad(uRanges, at, dFdx(vec2(dir.x, -dir.y * 3.)) * .5, dFdy(vec2(dir.x, -dir.y * 3.)) * .5);
    vec2 slope = (m.rg - .5) / ${SLOPE};
    vec3 ahead = normalize(vec3(dir.x, 0., dir.z));
    vec3 aside = vec3(-ahead.z, 0., ahead.x);
    vec3 n = normalize(vec3(0., 1., 0.) - aside * slope.x - ahead * slope.y);
    float far = m.b;
    float steep = 1. - n.y;
    vec3 rock = mix(vec3(.2, .175, .15), vec3(.1, .09, .085), smoothstep(.3, .75, steep));
    vec3 wood = mix(vec3(.05, .062, .028), vec3(.12, .1, .06), smoothstep(.15, .4, steep));
    vec3 stuff = mix(wood, rock, smoothstep(.12, .4, far));
    float snow = smoothstep(.3, .5, far) * smoothstep(.36, .62, up + (.42 - steep) * .7);
    stuff = mix(stuff, vec3(.72, .75, .8), snow);
    vec3 land = stuff * (uSunColour * max(dot(n, uSun), 0.) + uSky * (.6 + .4 * n.y) + uBounce);
    // the farther a range the more air before it, and mist lies along its foot
    vec3 through = exp(-mix(.5, 1.05, smoothstep(.1, .6, far)) * (1. + 1.4 * exp(-max(up, 0.) * 7.)) * vec3(.78, .95, 1.22));
    land = land * through + hazeAt(dir) * (1. - through);
    c = mix(c, land, m.a);
  }
  ink = vec4(screen(c), 1.);
}`;

export function makeSky(gl: GL): (cam: Frame, lensShape: readonly [half: number, aspect: number, lift: number], light: Light, ranges: WebGLTexture) => void {
  const ink = program(gl, VERTEX, FRAGMENT, []);
  const none = shape(gl, () => {});
  return (cam, lensShape, light, ranges) => {
    ink.use();
    shine(ink, light, cam.at);
    ink.v('uRight', cam.right);
    ink.v('uUp', cam.up);
    ink.v('uBack', cam.back);
    ink.v('uLensShape', lensShape);
    ink.tex('uRanges', 0, ranges);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.bindVertexArray(none);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
  };
}
