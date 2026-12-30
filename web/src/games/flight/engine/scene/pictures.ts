/** The pictures the flight is laid out with, made by scripts/generate-flight-land.mjs. Each has a plain stand-in until it has arrived. */
import { texture, type GL } from './gl';

/** Across and up, whether a picture goes on past its edge; how it looks at a slant; and the plain colour that stands in for it. */
const LAID = {
  /** the valley's floor, seen from above */
  land: { wrap: [false, true], fine: 8, plain: [106, 104, 62, 255] },
  /** the far mountains: their slopes and how far away they are */
  ranges: { wrap: [true, false], fine: 1, plain: [128, 128, 128, 0] },
  /** the grain of rock and earth, and the ripples of water */
  detail: { wrap: [true, true], fine: 4, plain: [128, 128, 128, 255] },
  /** trees, and a sheep: how the light reaches each leaf */
  trees: { wrap: [false, false], fine: 1, plain: [0, 0, 0, 0] },
  /** clouds, wisps, mist, a feather and a scrap: how the light comes through */
  clouds: { wrap: [false, false], fine: 1, plain: [255, 255, 128, 0] },
} as const;
export type PictureName = keyof typeof LAID;
export const PICTURES = Object.keys(LAID) as readonly PictureName[];

export interface Pictures {
  of(name: PictureName): WebGLTexture;
  put(name: PictureName, picture: TexImageSource): void;
  /** How often a picture that lies at a slant may be read for one point of the page: less is quicker, and softer far off. */
  fine(most: number): void;
}

export function makePictures(gl: GL): Pictures {
  const plain = (name: PictureName): WebGLTexture => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(LAID[name].plain));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    return t;
  };
  const all = Object.fromEntries(PICTURES.map((n) => [n, plain(n)])) as Record<PictureName, WebGLTexture>;
  const slanted = gl.getExtension('EXT_texture_filter_anisotropic');
  let finest = 8;
  const lay = (name: PictureName): void => {
    if (!slanted || LAID[name].fine === 1) return;
    gl.bindTexture(gl.TEXTURE_2D, all[name]);
    gl.texParameterf(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(finest, LAID[name].fine));
  };
  return {
    of: (name) => all[name],
    put(name, picture) {
      gl.deleteTexture(all[name]);
      all[name] = texture(gl, picture, LAID[name].wrap);
      lay(name);
    },
    fine(most) {
      finest = most;
      for (const name of PICTURES) lay(name);
    },
  };
}
