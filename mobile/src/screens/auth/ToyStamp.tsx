import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { CAN_DO_CANVAS as CANVAS, CAN_DO_GROUND, CAN_DO_INK, canDoArt, canDoStampSvg, type CanDoLayers, type CanDoToy } from '@kurda/shared';
import { useFontScale } from '../../a11y/useFontScale';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { haptic } from '../../feedback/haptics';
import { springTo, timing } from '../../theme/animate';
import { display } from '../../theme/fonts';
import { Pressable } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { typography } from '../../theme/tokens';

/**
 * A stamp with a small toy standing in its window and rising out over its top: a book with Hevalo's apple, a
 * dictionary under a magnifier, a game pad (shared can-do.ts). The stamp lands, then the toy pops up out of it. A tap
 * lifts the toy and plays it: the apple hops and turns over, the magnifier looks round the cover, the pad is waggled
 * and its buttons pressed. Under Reduce Motion the toy simply stands there. Screen readers read the word only; the
 * toy is a delight, not a control.
 */
export function ToyStamp({
  toy,
  label,
  width,
  tilt = 0,
  after = null,
}: {
  toy: CanDoToy;
  label: string;
  width: number;
  /** A slight turn in degrees, as a stamp stuck on by hand. */
  tilt?: number;
  /** When the stamp lands, in milliseconds, or null to show it at once. */
  after?: number | null;
}): React.JSX.Element {
  const { scheme } = useTheme();
  const reduce = useReducedMotion();
  const textScale = useFontScale({ max: TEXT_MAX });
  const stamp = useMemo(() => canDoStampSvg({ toy, width, scheme, textScale }), [toy, width, scheme, textScale]);
  const { layout, inset } = stamp;
  const size = layout.toy.size;
  const art = useMemo(() => canDoArt(toy, { size }), [toy, size]);

  const [entering] = useState(after !== null && !reduce);
  const land = useRef(new Animated.Value(entering ? 0 : 1)).current;
  const out = useRef(new Animated.Value(entering ? 0 : 1)).current;
  const hold = useRef(new Animated.Value(0)).current;
  const play = useRef(new Animated.Value(0)).current;
  const playing = useRef(false);

  // Only once, on mount: the stamp is pressed onto the page, and once it is down the toy pops up out of it.
  const pressOn = useEffectEvent(() => {
    if (!entering) return;
    const run = Animated.parallel([timing(land, 1, LAND_MS, { delay: after ?? 0 }), springTo(out, 1, 'bouncy', (after ?? 0) + LAND_MS)]);
    run.start();
    return () => run.stop();
  });
  useEffect(() => pressOn(), []);

  const tap = () => {
    if (reduce || playing.current) return;
    playing.current = true;
    haptic('tap');
    play.setValue(0);
    Animated.timing(play, { toValue: 1, duration: PLAY_MS[toy], easing: Easing.linear, useNativeDriver: true }).start(() => {
      play.setValue(0);
      playing.current = false;
    });
  };
  const press = (to: number) => () => {
    if (!reduce) springTo(hold, to, 'chrome').start();
  };

  const motion = useMemo(() => moves(toy, size, art, { out, hold, play }), [toy, size, art, out, hold, play]);
  const landScale = land.interpolate({ inputRange: [0, 1], outputRange: [LIFT, 1] });
  const at = { left: layout.toy.left, top: layout.toy.top, width: size, height: size };

  return (
    // A toy, not a button: its play is its feel, and under Reduce Motion it does nothing to feel.
    <Pressable
      onPress={tap}
      onPressIn={press(1)}
      onPressOut={press(0)}
      haptic={false}
      accessible={false}
      reach="none"
      style={{ width, paddingTop: layout.rise }}
      testID={`toy-${toy}`}
    >
      <Animated.View style={{ width, height: layout.height, opacity: land, transform: [{ rotate: `${tilt}deg` }, { scale: landScale }] }}>
        <View style={[styles.layer, { left: -inset, top: -inset }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <SvgXml xml={stamp.svg} width={layout.width + inset * 2} height={layout.height + inset * 2} />
        </View>
        <View style={[styles.words, { marginTop: layout.pad + layout.window.height, paddingHorizontal: Math.round(layout.pad / 2) }]}>
          <Text style={[styles.word, wordOn(width), { color: CAN_DO_INK }]} numberOfLines={2} maxFontSizeMultiplier={TEXT_MAX}>
            {label}
          </Text>
        </View>
        <View style={[styles.layer, at]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Animated.View style={[StyleSheet.absoluteFill, motion.shadow]}>
            <SvgXml xml={art.shadow} width={size} height={size} />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, motion.toy]}>
            <Animated.View style={[StyleSheet.absoluteFill, motion.body]}>
              <SvgXml xml={art.body} width={size} height={size} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, motion.part]}>
              <SvgXml xml={art.part} width={size} height={size} />
            </Animated.View>
          </Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

type Values = { out: Animated.Value; hold: Animated.Value; play: Animated.Value };
type Step = Extract<NonNullable<Animated.WithAnimatedValue<ViewStyle>['transform']>, readonly unknown[]>[number];
type Transform = Step[];

/** Turning or scaling about a point of the canvas rather than the picture's middle: there and back around it. */
function about(size: number, [x, y]: readonly [number, number], inner: Transform): Transform {
  const dx = (x / CANVAS - 0.5) * size;
  const dy = (y / CANVAS - 0.5) * size;
  return [{ translateX: dx }, { translateY: dy }, ...inner, { translateX: -dx }, { translateY: -dy }];
}

/** Each layer's movement: the toy rising out of the stamp and lifting under a finger, and each toy's own play. */
function moves(toy: CanDoToy, size: number, { pivot, rest }: Pick<CanDoLayers, 'pivot' | 'rest'>, { out, hold, play }: Values) {
  function range(input: number[], output: number[]): Animated.AnimatedInterpolation<number>;
  function range(input: number[], output: string[]): Animated.AnimatedInterpolation<string>;
  function range(input: number[], output: number[] | string[]) {
    return play.interpolate({ inputRange: input, outputRange: output });
  }
  const rise = out.interpolate({ inputRange: [0, 1], outputRange: [size * 0.28, 0] });
  const grow = out.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const lifted = hold.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.05] });
  const held = hold.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
  const foot: readonly [number, number] = [CANVAS / 2, CAN_DO_GROUND];

  let toyPlay: Transform = [];
  let body: Transform = [];
  let part: Transform = [];
  if (toy === 'lessons') {
    // The apple crouches, hops and turns over once in the air, and the book gives under it as it lands.
    const hop = size * 0.2;
    part = [
      { translateY: range([0, 0.1, 0.42, 0.7, 0.8, 0.9, 1], [0, 2, -hop, 0, -hop * 0.16, 0, 0]) },
      ...about(size, pivot, [{ rotate: range([0, 0.12, 0.66, 1], ['0deg', '0deg', '360deg', '360deg']) }]),
      ...about(size, rest, [
        { scaleX: range([0, 0.08, 0.16, 0.68, 0.74, 0.84, 1], [1, 1.08, 0.96, 1, 1.1, 0.98, 1]) },
        { scaleY: range([0, 0.08, 0.16, 0.68, 0.74, 0.84, 1], [1, 0.9, 1.05, 1, 0.88, 1.03, 1]) },
      ]),
    ];
    body = about(size, foot, [{ scaleY: range([0, 0.68, 0.74, 0.84, 1], [1, 1, 0.95, 1.01, 1]) }]);
  } else if (toy === 'dictionary') {
    // The magnifier goes once round the cover, looking closer as it goes.
    const r = size * 0.07;
    const loop = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
    const turn = loop.map((t) => t * Math.PI * 2);
    part = [
      { translateX: range(loop, turn.map((a) => -Math.sin(a) * r)) },
      { translateY: range(loop, turn.map((a) => (Math.cos(a) - 1) * r)) },
      ...about(size, pivot, [
        { rotate: range([0, 0.5, 1], ['0deg', '-8deg', '0deg']) },
        { scale: range([0, 0.18, 0.82, 1], [1, 1.14, 1.14, 1]) },
      ]),
    ];
  } else {
    // The pad is waggled as if played, and its buttons pressed one after another.
    toyPlay = [
      { translateY: range([0, 0.2, 0.5, 0.8, 1], [0, -size * 0.05, -size * 0.015, -size * 0.04, 0]) },
      ...about(size, [60, 60], [{ rotate: range([0, 0.15, 0.35, 0.55, 0.75, 1], ['0deg', '-9deg', '8deg', '-5deg', '3deg', '0deg']) }]),
    ];
    part = about(size, pivot, [{ scale: range([0, 0.12, 0.24, 0.36, 0.48, 0.6, 1], [1, 1.22, 1, 1.22, 1, 1.12, 1]) }]);
  }

  return {
    shadow: {
      opacity: out,
      transform: about(size, foot, [{ scale: Animated.multiply(grow, hold.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] })) }]),
    },
    toy: { opacity: out.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ translateY: Animated.add(rise, lifted) }, ...about(size, foot, [{ scale: Animated.multiply(grow, held) }]), ...toyPlay] },
    body: { transform: body },
    part: { transform: part },
  };
}

/** How far the word grows with the reader's text size, as on a game's stamp. */
const TEXT_MAX = 1.3;

/** How much larger a stamp starts before it lands, and how long it takes to land. */
const LIFT = 1.18;
const LAND_MS = 280;

/** How long each toy plays when tapped. */
const PLAY_MS: Readonly<Record<CanDoToy, number>> = { lessons: 900, dictionary: 1100, games: 900 };

/** The word a little smaller on a narrow stamp, as a game's name is. */
const wordOn = (width: number) => display(Math.round(Math.min(typography.sizes.text, Math.max(15, width * 0.14))));

const styles = StyleSheet.create({
  layer: { position: 'absolute' },
  // The word is centred in what the window leaves, so a short one does not sit against the picture.
  words: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 6 },
  word: { textAlign: 'center' },
});
