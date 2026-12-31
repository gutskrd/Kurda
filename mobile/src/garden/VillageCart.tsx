/**
 * The village's cart on the meadow (shared garden-cart.ts), with what the village would like standing pale in it until it
 * is loaded. Full, it drives off past the stepping stones and down behind the clouds; it comes back from behind those on
 * the right. The donkey's steps and the wheel follow the way it has gone. Under Reduce Motion and in a calm garden it only fades.
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { GARDEN_CART_LAID, GARDEN_SHADOW_ALPHA, gardenCartOver, type GardenBox, type GardenCart, type GardenLight } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { byTurns } from './beats';
import { useGardenStill } from './calm';
import { Lit, UNSEEN } from './Lit';
import type { PlacedBox } from './MailPigeon';
import { GARDEN_PICTURE_FILES } from './pictureFiles';
import { useAnimated } from '../theme/useAnimated';

/** The way off and the way back, in units of the scene from where it stands, and how much of it is walked before it has faded in or begins to fade out. */
const OFF = { ms: 4600, x: -124, y: 54, fade: 0.9 } as const;
const BACK = { ms: 2600, x: 66, y: 10, fade: 0.12 } as const;
const FADE_MS = 220;
/** How far one step of the donkey and one turn of the wheel carry it. */
const STEP = 9;
const TURN = 42;
/** How pale what is still to be loaded is. */
const WISHED = 0.55;

const SAMPLES = Array.from({ length: 13 }, (_, i) => i / 12);
/** It goes level over the meadow first, then down over its edge. */
const downhill = (p: number): number => p ** 1.9;

export function VillageCart({
  cart,
  placed,
  light,
  onWay,
}: {
  cart: GardenCart;
  placed: (box: GardenBox) => PlacedBox;
  light: GardenLight | null;
  /** told when it sets off or comes, and when it stands or is gone */
  onWay: (moving: boolean) => void;
}): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const calm = useGardenStill();
  const still = reduce || calm;
  const stands = cart.at !== 'away';
  const [was, setWas] = useState(stands);
  const [drives, setDrives] = useState<'off' | 'back' | null>(null);
  const gone = useAnimated(0);
  // Set while it is drawn, so it is never seen standing there for a moment before it comes.
  if (was !== stands) {
    setWas(stands);
    setDrives(stands ? 'back' : 'off');
  }

  const moving = drives !== null;
  useLayoutEffect(() => onWay(moving), [moving, onWay]);

  useEffect(() => {
    if (!drives) return;
    gone.setValue(0);
    const run = Animated.timing(gone, {
      toValue: 1,
      duration: still ? FADE_MS : drives === 'off' ? OFF.ms : BACK.ms,
      easing: still ? Easing.linear : drives === 'off' ? Easing.in(Easing.poly(1.5)) : Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    run.start(({ finished }) => {
      if (finished) setDrives(null);
    });
    return () => run.stop();
  }, [drives, still, gone]);

  if (!stands && !drives) return null;
  const { picture, box, shadow } = GARDEN_CART_LAID;
  const over = gardenCartOver(cart);
  const at = (b: GardenBox): object => placed(b);
  const lit = (name: keyof typeof GARDEN_PICTURE_FILES, b: GardenBox): React.JSX.Element => <Lit source={GARDEN_PICTURE_FILES[name]} style={at(b)} light={light} />;
  const shade = shadow ? <Image {...UNSEEN} source={GARDEN_PICTURE_FILES[shadow.picture]} style={[at(shadow.box), { opacity: GARDEN_SHADOW_ALPHA }]} /> : null;
  const inside = over.map((o) =>
    o.picture === 'cart-wheel' && drives && !still ? null : (
      <View key={o.picture} {...UNSEEN} style={[StyleSheet.absoluteFill, o.wished ? styles.wished : null]} testID={`garden-over-${o.picture}${o.wished ? '-wished' : ''}`}>
        {lit(o.picture, o.box)}
      </View>
    ),
  );

  if (!drives || still) {
    const fade = drives === 'off' ? gone.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : drives === 'back' ? gone : 1;
    return (
      <Animated.View {...UNSEEN} style={[StyleSheet.absoluteFill, { opacity: fade }]} needsOffscreenAlphaCompositing testID="garden-place-cart">
        {shade}
        {lit(picture, box)}
        {inside}
      </Animated.View>
    );
  }
  const off = drives === 'off';
  const way = off ? OFF : BACK;
  const unit = placed(box).width / box.width;
  const far = Math.abs(way.x);
  const x = off ? [0, way.x * unit] : [way.x * unit, 0];
  const y = SAMPLES.map((p) => (off ? downhill(p) : 1 - p) * way.y * unit);
  const steps = byTurns(Math.round(far / STEP));
  const wheel = over.find((o) => o.picture === 'cart-wheel');
  return (
    <Animated.View
      {...UNSEEN}
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: gone.interpolate({ inputRange: [0, way.fade, 1], outputRange: off ? [1, 1, 0] : [0, 1, 1] }),
          transform: [{ translateX: gone.interpolate({ inputRange: [0, 1], outputRange: x }) }, { translateY: gone.interpolate({ inputRange: SAMPLES, outputRange: y }) }],
        },
      ]}
      needsOffscreenAlphaCompositing
      testID={`garden-cart-${drives}`}
    >
      {shade}
      {(['cart-walk-1', 'cart-walk-2'] as const).map((step, i) => (
        <Animated.View key={step} style={[StyleSheet.absoluteFill, { opacity: gone.interpolate({ inputRange: steps.range, outputRange: steps.of(i as 0 | 1) }) }]}>
          {lit(step, box)}
        </Animated.View>
      ))}
      {inside}
      {wheel ? (
        <Animated.View style={[placed(wheel.box), { transform: [{ rotate: gone.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${(-360 * far) / TURN}deg`] }) }] }]}>
          <Lit source={GARDEN_PICTURE_FILES['cart-wheel']} style={styles.fill} light={light} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wished: { opacity: WISHED },
  // Sized outright: a picture's own size would otherwise win over filling its box.
  fill: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
});
