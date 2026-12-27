/**
 * A bundled image, as a module.
 *
 * Metro resolves an image import to an asset reference — a number on a phone,
 * an object on the web export — and `ImageSourcePropType` is the union that
 * covers both, which is exactly what an `<Image source>` takes.
 *
 * Without this the only way to reach a bundled picture is `require()`, which
 * the lint config forbids, and which is untyped anyway: `require('./a.png')`
 * and `require('./a.pdf')` have the same type, which is `any`.
 *
 * Expo ships declarations for stylesheets in `expo/types/global.d.ts` and none
 * for images, so this is ours.
 */
declare module '*.png' {
  import type { ImageSourcePropType } from 'react-native';

  const asset: ImageSourcePropType;
  export default asset;
}

declare module '*.jpg' {
  import type { ImageSourcePropType } from 'react-native';

  const asset: ImageSourcePropType;
  export default asset;
}

declare module '*.webp' {
  import type { ImageSourcePropType } from 'react-native';

  const asset: ImageSourcePropType;
  export default asset;
}

/**
 * A bundled sound (assets/sounds, AAC made by scripts/generate-sounds.mjs):
 * Metro hands back an asset id that expo-audio plays, as it does for a picture.
 */
declare module '*.m4a' {
  const asset: number;
  export default asset;
}

/** Kevok's page, read as a file. */
declare module '*.html' {
  const asset: number;
  export default asset;
}

/**
 * A bundled face (assets/fonts), for the web preview, which loads the faces the
 * phone has built in (src/writing/faceFiles.web.ts): an asset id, as for a sound.
 */
declare module '*.ttf' {
  const asset: number;
  export default asset;
}

/** The drawing engine the web preview loads for the welcome's glass (src/welcome/Glass.web.tsx): an asset id. */
declare module '*.wasm' {
  const asset: number;
  export default asset;
}
