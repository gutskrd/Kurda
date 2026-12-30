/**
 * What a film camera adds to the land behind the flock: things that rush past are drawn out along their way, the low sun
 * glows round the hills that stand before it, and the edges of the picture are a little darker. The land is drawn to one
 * side first and then laid on the page through this; the birds and the clouds with the words are drawn after it, sharp.
 */
import { program, shape, type GL } from './gl';

/** The land is drawn with this many points for each one of the page: its softness is a lens's, and it costs less. */
const SHARE = 0.8;

const VERTEX = `
layout(location=0) in float id; out vec2 vUv;
void main() { vec2 p = vec2(float(gl_VertexID & 1) * 4. - 1., float(gl_VertexID >> 1) * 4. - 1.); vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
const FRAGMENT = `
in vec2 vUv; out vec4 ink;
uniform sampler2D uPicture; uniform vec2 uWay; uniform vec4 uSunAt; uniform vec3 uGlow; uniform float uRush, uWide;
vec3 light(vec3 c) { return c * c; }
float bright(vec3 c) { return smoothstep(.62, .98, dot(c, vec3(.3, .55, .15))); }
void main() {
  // a different start at every point turns the steps of the blur into a fine grain
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec3 c = light(texture(uPicture, vUv).rgb);
  vec2 away = vUv - uWay;
  float far = length(away * vec2(uWide, 1.));
  // seen from the side, everything rushes across by about as much
  away /= max(1., far);
  float rush = uRush * smoothstep(.05, .55, far) * .16;
  if (rush > .002) {
    for (int i = 1; i < 9; i++) c += light(texture(uPicture, vUv - away * rush * (float(i) - grain) / 8.).rgb);
    c /= 9.;
  }
  // light spills over from whatever is brighter than the picture can show
  vec3 spill = vec3(0.);
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i & 1, i >> 1) * 2. - 1.;
    vec3 a = textureLod(uPicture, vUv + o * vec2(.012 / uWide, .012), 4.).rgb;
    vec3 b = textureLod(uPicture, vUv + o * vec2(.045 / uWide, .045), 5.6).rgb;
    spill += a * bright(a) * .6 + b * bright(b);
  }
  c += spill * .03;
  // the sun's own glow, held back by the hills that stand before it
  if (uSunAt.z > .001) {
    vec2 to = uSunAt.xy - vUv;
    float open = 0.;
    for (int i = 0; i < 6; i++) open += bright(textureLod(uPicture, vUv + to * (float(i) + .7) / 6.7, 3.6).rgb);
    float r = length(to * vec2(uWide, 1.));
    c += uGlow * uSunAt.z * (open / 6.) * (.2 * exp(-r * 4.2) + .05 * exp(-r * 1.3));
  }
  vec2 e = (vUv - .5) * vec2(.9, 1.);
  c *= 1. - .42 * dot(e, e);
  c = sqrt(clamp(c, 0., 1.));
  ink = vec4(c + (grain - .5) * .008, 1.);
}`;

export interface Finish {
  resize(width: number, height: number): void;
  /** From here on the land is drawn to one side. */
  begin(): void;
  /** And laid on the page: how fast it rushes by, from which point, and where the sun stands on the page (0 to 1, how strong). */
  end(rush: number, way: readonly [number, number], sun: readonly [x: number, y: number, strength: number], glow: ArrayLike<number>): void;
}

export function makeFinish(gl: GL): Finish | null {
  const ink = program(gl, VERTEX, FRAGMENT, []);
  const none = shape(gl, () => {});
  const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
  const fine = gl.createFramebuffer();
  const plain = gl.createFramebuffer();
  const colour = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  let picture: WebGLTexture | null = null;
  let w = 0;
  let h = 0;
  let W = 0;
  let H = 0;
  return {
    resize(width, height) {
      W = width;
      H = height;
      w = Math.max(2, Math.round(width * SHARE));
      h = Math.max(2, Math.round(height * SHARE));
      gl.bindRenderbuffer(gl.RENDERBUFFER, colour);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fine);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      gl.deleteTexture(picture);
      picture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, plain);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, picture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    begin() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fine);
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    end(rush, way, sun, glow) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fine);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, plain);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      ink.use();
      ink.tex('uPicture', 0, picture);
      gl.generateMipmap(gl.TEXTURE_2D);
      ink.f('uWay', way[0], way[1]);
      ink.f('uSunAt', sun[0], sun[1], sun[2], 0);
      ink.v('uGlow', glow);
      ink.f('uRush', rush);
      ink.f('uWide', W / H);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(none);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
    },
  };
}
