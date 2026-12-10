import { memo } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { drawingOf, placeOf, type Picture } from './art';
import { GlassSkin } from './Glass';
import { seedOf } from './glassShader';

/**
 * A soap bubble holding a picture: a painting or a photograph on a round plate of its own colour, under a skin of glass
 * (Glass.tsx) that mirrors the evening toward its rim, colours there as a soap film does and holds one window of light.
 * `glass` leaves the plate out and darkens the skin, for the bubble the welcome's words stand in.
 */
export const Bubble = memo(function Bubble({
  picture,
  size,
  glass = false,
  shadow = true,
  style,
}: {
  picture?: Picture;
  size: number;
  glass?: boolean;
  shadow?: boolean;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const round = { width: size, height: size, borderRadius: size / 2 };
  const placed = picture ? placeOf(picture) : null;
  const drawn = picture ? drawingOf(picture) : null;
  const [l, t, w, h] = placed?.box ?? [0, 0, 1, 1];
  const box = { position: 'absolute' as const, left: l * size, top: t * size, width: w * size, height: h * size };
  return (
    <View style={[round, shadow && styles.lift, style]} pointerEvents="none">
      <View style={[round, styles.ball, !glass && { backgroundColor: placed?.plate ?? CLEAR }]}>
        {drawn && 'svg' in drawn ? <SvgXml xml={drawn.svg} width={box.width} height={box.height} style={box} /> : null}
        {drawn && 'image' in drawn ? <Image source={drawn.image} style={[box, { borderRadius: size / 2 }]} /> : null}
      </View>
      <View style={StyleSheet.absoluteFill}>
        <GlassSkin size={size} seed={seedOf(picture)} dark={glass ? 1 : 0} />
      </View>
    </View>
  );
});

const CLEAR = 'rgba(255,255,255,0.06)';

const styles = StyleSheet.create({
  ball: { overflow: 'hidden' },
  lift: { boxShadow: '0 12px 26px rgba(20,0,0,0.28)' },
});
