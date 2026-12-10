/**
 * The welcome's glass drawn with Skia, through the one shader in glassShader.ts: the skin a bubble wears over its
 * picture, and the opening's great bubble, which may carry the name it rises through and bend it.
 */
import { Canvas, ColorShader, Fill, ImageShader, Shader, Skia, rect } from '@shopify/react-native-skia';
import { StyleSheet } from 'react-native';
import { GLASS_SKSL } from './glassShader';
import type { LensProps, SkinProps } from './glassTypes';

const GLASS = Skia.RuntimeEffect.Make(GLASS_SKSL);

/** A bubble's skin, `size` points across, over whatever is drawn under it; `dark` for the bubble the words stand in. */
export function GlassSkin({ size, seed, dark = 0 }: SkinProps): React.JSX.Element | null {
  if (!GLASS) return null;
  const r = size / 2;
  return (
    <Canvas style={{ width: size, height: size }} pointerEvents="none">
      <Fill>
        <Shader source={GLASS} uniforms={{ centre: [r, r], radius: r, seed, dark, bends: 0, see: 0 }}>
          <ColorShader color="transparent" />
        </Shader>
      </Fill>
    </Canvas>
  );
}

/**
 * The opening's bubble over the whole screen, at (`x`, `y`) and `radius` points across the middle. Given the name's
 * picture, it draws the name too, where the name stands and bent inside it, at the name's own fade and growth.
 */
export function GlassLens({ x, y, radius, seed, dark, mark }: LensProps): React.JSX.Element | null {
  if (!GLASS) return null;
  const grown = mark ? grow(mark.at, mark.grow) : null;
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={GLASS} uniforms={{ centre: [x, y], radius, seed, dark, bends: mark ? 1 : 0, see: mark ? mark.opacity : 0 }}>
          {mark && grown ? (
            <ImageShader image={mark.picture.image} tx="decal" ty="decal" fit="fill" rect={rect(grown[0], grown[1], grown[2], grown[3])} />
          ) : (
            <ColorShader color="transparent" />
          )}
        </Shader>
      </Fill>
    </Canvas>
  );
}

/** A box grown by `k` about its middle, as a view's scale grows it. */
function grow([x, y, w, h]: readonly [number, number, number, number], k: number): [number, number, number, number] {
  return [x + (w * (1 - k)) / 2, y + (h * (1 - k)) / 2, w * k, h * k];
}
