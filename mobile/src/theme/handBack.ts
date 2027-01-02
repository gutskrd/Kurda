import type { SkImage } from '@shopify/react-native-skia';

/**
 * Hands pictures of the screen back to the phone, once nothing is drawn from them any more. One that is only let go of
 * stays: to the engine that runs the app's code 8 MB of page are an object like any other, and the one on the drawing
 * side hardly ever tidies up. Call it on the drawing side, in the same breath as what was drawn from them changes.
 */
export function handBack(pictures: readonly (SkImage | null | undefined)[]): void {
  'worklet';
  // What draws from them is drawn anew at the end of the next frame, or of the one after where one value waits for another.
  requestAnimationFrame(() =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        for (const picture of pictures) picture?.dispose();
      }),
    ),
  );
}
