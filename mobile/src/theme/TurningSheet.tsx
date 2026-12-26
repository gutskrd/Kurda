/** The page in the air while a post's pages are swiped, drawn with Skia from its picture (turnShader.ts). The browser has no picture to draw from (TurningSheet.web.tsx). */
import { Canvas, Fill, Group, ImageShader, Shader, Skia, makeImageFromView } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { PixelRatio, Platform, StyleSheet, type View } from 'react-native';
import Moving, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';
import { decorative } from '../a11y/a11y';
import { foldAt } from './pageTurn';
import { TURN_SKSL } from './turnShader';
import type { PagePicture, TurningSheetProps } from './turningTypes';

const TURN = Skia.RuntimeEffect.Make(TURN_SKSL);

/**
 * A page's picture as it stands; none where the phone cannot take one. Android keeps photos in the graphics card's own
 * memory, and drawing a view that shows one into a picture stops the app there, so its pages slide.
 */
export async function pictureOf(view: View): Promise<PagePicture | null> {
  if (!TURN || Platform.OS !== 'ios') return null;
  try {
    return await makeImageFromView({ current: view });
  } catch {
    return null;
  }
}

/** A sheet lying free on its page hangs over its head and foot as it turns, by this many of its side margins. */
const HANGS_OVER = 3;

/** The four parts of a colour, as the shader takes them. */
const parts = (colour: string): number[] => Array.from(Skia.Color(colour));

export function TurningSheet({ width, height, gutter, pictures, air, held, look, mirrored }: TurningSheetProps): React.JSX.Element | null {
  const back = useMemo(() => parts(look.back), [look.back]);
  const sheen = useMemo(() => parts(look.sheen), [look.sheen]);
  const { shade } = look;
  const px = PixelRatio.get();
  const over = gutter * HANGS_OVER;
  const uniforms = useDerivedValue(() => {
    const { page, t } = air.get();
    // At rest the roll is past the far side, so nothing is drawn.
    const { n, c, r } = foldAt(page < 0 ? 1 : t, width, height, held.get());
    return { size: [width, height], n, c: page < 0 ? -10 * width : c, r, px, back, sheen, dark: shade, mirrored: mirrored ? 1 : 0 };
  });
  const front = useDerivedValue(() => {
    const all = pictures.get();
    return (all[Math.max(0, air.get().page)] ?? all.find((one) => one !== null)) as PagePicture;
  });
  // The sheet paints black without a picture, as in the frame when they have just been let go.
  const drawn = useDerivedValue(() => (front.get() ? 1 : 0));
  const seen = useAnimatedStyle(() => ({ opacity: air.get().page < 0 ? 0 : 1 }));
  if (!TURN) return null;
  return (
    <Moving.View style={[StyleSheet.absoluteFill, { top: -over, bottom: -over }, seen]} pointerEvents="none" {...decorative()}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Group opacity={drawn} transform={mirrored ? [{ translateX: gutter + width }, { translateY: over }, { scaleX: -1 }] : [{ translateX: gutter }, { translateY: over }]}>
          <Fill>
            <Shader source={TURN} uniforms={uniforms}>
              <ImageShader image={front} tx="decal" ty="decal" fit="fill" rect={{ x: 0, y: 0, width, height }} />
            </Shader>
          </Fill>
        </Group>
      </Canvas>
    </Moving.View>
  );
}
