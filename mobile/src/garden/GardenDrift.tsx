import { useEffect } from 'react';
import { Animated, Easing, StyleSheet, View, type ViewStyle } from 'react-native';
import type { GardenDrift as DriftKind } from '@kurda/shared';
import { radii } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';

/** How many pieces drift for each kind, as on the website: few enough to stay calm, enough to read as weather. */
const PIECES: Record<DriftKind, number> = { petals: 14, leaves: 12, snow: 22, sugar: 14, embers: 14, fireflies: 9, glints: 10 };

/** How long a piece takes to cross, against the shared base time: snow and sugar float, leaves and embers hurry. */
const PACE: Record<DriftKind, number> = { petals: 1, leaves: 0.8, snow: 1.3, sugar: 1.4, embers: 0.6, fireflies: 0.7, glints: 1 };

/** A spread that looks scattered but is the same every time, so nothing jumps when the screen draws again. */
const spread = (n: number, salt: number): number => ((n * 73 + salt * 31) % 97) / 97;

/** Each kind's piece, sized in hundredths of the scene's width, in its colours taken in turn. */
const LOOK: Record<DriftKind, { w: number; h: number; colours: readonly string[]; shape: ViewStyle }> = {
  petals: { w: 1.8, h: 1.2, colours: ['#f9d6e0', '#f3bccc'], shape: { borderTopLeftRadius: radii.pill, borderTopRightRadius: radii.pill, borderBottomRightRadius: radii.pill, borderBottomLeftRadius: 2 } },
  leaves: { w: 2.2, h: 1.3, colours: ['#d9822b', '#b9521f', '#e2a93b'], shape: { borderTopRightRadius: radii.pill, borderBottomLeftRadius: radii.pill } },
  snow: { w: 0.9, h: 0.9, colours: ['rgba(255, 255, 255, 0.92)'], shape: { borderRadius: radii.pill } },
  sugar: { w: 1.3, h: 1.3, colours: ['#f8bcd3', '#b9dbf3', '#fff0c4'], shape: { borderRadius: radii.pill } },
  embers: { w: 0.6, h: 0.6, colours: ['#ffae55', '#ff7d34'], shape: { borderRadius: radii.pill } },
  fireflies: { w: 0.7, h: 0.7, colours: ['#f2f5a4'], shape: { borderRadius: radii.pill, shadowColor: '#f2f5a4', shadowOpacity: 0.55, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } } },
  glints: { w: 1, h: 1, colours: ['#f2f5ff'], shape: { borderRadius: radii.none, overflow: 'hidden' } },
};

/**
 * What drifts over a garden's look, as on the website (web/src/garden/GardenDrift.tsx): petals, leaves, snow or sugar
 * falling and swaying, embers rising and going out, fireflies wandering and glowing, or flakes of crystal turning as
 * they fall. The caller draws it only when motion is welcome.
 */
export function GardenDrift({ kind, width, height }: { kind: DriftKind; width: number; height: number }): React.JSX.Element {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={`garden-drift-${kind}`}>
      {Array.from({ length: PIECES[kind] }, (_, n) => (
        <Piece key={n} kind={kind} n={n} width={width} height={height} />
      ))}
    </View>
  );
}

/** One piece on its own lane and time, starting part of the way through so they never move as one. */
function Piece({ kind, n, width, height }: { kind: DriftKind; n: number; width: number; height: number }): React.JSX.Element {
  const t = useAnimated(spread(n, 3));
  const ms = (9 + spread(n, 2) * 9) * 1000 * PACE[kind];
  useEffect(() => {
    const from = spread(n, 3);
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    const first = Animated.timing(t, { toValue: 1, duration: ms * (1 - from), easing: Easing.linear, useNativeDriver: true });
    t.setValue(from);
    first.start(({ finished }) => {
      if (!finished) return;
      t.setValue(0);
      loop.start();
    });
    return () => {
      first.stop();
      loop.stop();
    };
  }, [t, n, ms]);

  const look = LOOK[kind];
  const s = 0.7 + spread(n, 4) * 0.6;
  const unit = width / 100;
  const sway = (spread(n, 6) > 0.5 ? 1 : -1) * (8 + spread(n, 7) * 14) * (width / 360);
  const box = { width: look.w * unit * s, height: look.h * unit * s, backgroundColor: look.colours[n % look.colours.length] };
  const left = spread(n, 1) * width;
  const wave = { inputRange: [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1], outputRange: [-1, 1, -1, 1, -1, 1, -1] };

  let move: Animated.WithAnimatedObject<ViewStyle>;
  if (kind === 'embers') {
    move = {
      opacity: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
      transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [height * 1.04, height * 0.28] }) }, { translateX: t.interpolate({ ...wave, outputRange: wave.outputRange.map((x) => x * sway * 0.3) }) }],
    };
  } else if (kind === 'fireflies') {
    const top = (0.1 + spread(n, 5) * 0.6) * height;
    move = {
      opacity: t.interpolate({ inputRange: [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 1], outputRange: [0.25, 1, 0.25, 1, 0.25, 1, 0.25, 1, 0.25] }),
      transform: [
        { translateY: t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [top + height * 0.03, top - height * 0.02, top - height * 0.05, top - height * 0.02, top + height * 0.03] }) },
        { translateX: t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [-0.4 * sway, sway, 0.3 * sway, sway, -0.4 * sway] }) },
      ],
    };
  } else {
    move = {
      transform: [
        { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-0.06 * height, 1.06 * height] }) },
        { translateX: t.interpolate({ ...wave, outputRange: wave.outputRange.map((x) => x * sway) }) },
        { rotate: t.interpolate({ ...wave, outputRange: wave.outputRange.map((x) => `${x * 30}deg`) }) },
      ],
    };
  }
  return (
    <Animated.View style={[styles.lane, { left }, move]}>
      <View style={[box, look.shape]}>{kind === 'glints' ? <View style={styles.shade} /> : null}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  lane: { position: 'absolute', top: 0 },
  // The crystal's shaded face: the lower right half, one step darker.
  shade: { position: 'absolute', right: '-50%', bottom: '-50%', width: '100%', height: '100%', backgroundColor: '#b9c6ef', transform: [{ rotate: '45deg' }] },
});
