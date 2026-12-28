import { useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { COLOURING_OUTLINE, type PaintId } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from '../theme/animate';
import { PressableScale } from '../theme/MotionParts';
import { radii, spacing } from '../theme/tokens';
import { PAINT, PAPER } from './paints';

/**
 * The pots of paint at the foot: the earthen pot of the game's cover, filled to the brim so that its paint runs down the
 * front. All stand in one row or in two of one size, on a shelf as light as the sheet so that their outline and the black
 * paint show by night too.
 */

const GAP = spacing.xs;
/** More than this many stand in two rows. */
const ROW = 6;
const WIDEST = 66;
/** A pot's height to its width. */
const TALL = 64 / 60;
const TIP_MS = 110;

const EARTHEN = '#c98b5c';
const RIM = '#e0ab7e';
const BAND = '#faf0dc';
const BODY = 'M9 17C4 29 6 48 16 58C20 62 40 62 44 58C54 48 56 29 51 17Z';
const RUNS = 'M5 16C5 30 6.500 39 11.500 39C16.500 39 15 32 19 32C23 32 20.500 45.500 27 45.500C33.500 45.500 31 33 35 33C39 33 37.500 39.500 42.500 39.500C49 39.500 54.500 30 55 16Z';

export function Pot({ paint, size }: { paint: PaintId; size: number }): React.JSX.Element {
  const colour = PAINT[paint];
  const ink = { stroke: COLOURING_OUTLINE, strokeWidth: 3, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size * TALL} viewBox="0 0 60 64">
      <Path d={BODY} fill={EARTHEN} />
      <Path d="M11 50C20 55 40 55 49 50" stroke={BAND} strokeWidth={4.5} fill="none" />
      <Path d="M51 17C56 29 54 48 44 58C42 60 38 61 33 61C42 55 46 42 44 24Z" fill="#2a1408" fillOpacity={0.14} />
      <Path d={BODY} fill="none" {...ink} />
      <Path d={RUNS} fill={colour} {...ink} strokeWidth={2.4} />
      <Ellipse cx={30} cy={15} rx={27} ry={12} fill={RIM} {...ink} />
      <Ellipse cx={30} cy={15.500} rx={23} ry={9} fill={colour} />
      {paint === 'white' ? null : <Path d="M15.500 14C18 11 22 9.800 27 9.600" stroke="#ffffff" strokeOpacity={0.65} strokeWidth={2.8} strokeLinecap="round" fill="none" />}
    </Svg>
  );
}

/** A pot that tips over as it is chosen. */
function Tipping({ paint, size, name, onPot }: { paint: PaintId; size: number; name: string; onPot: () => void }): React.JSX.Element {
  const reduce = useReducedMotion();
  const tip = useRef(new Animated.Value(0)).current;
  const press = (): void => {
    onPot();
    if (reduce) return;
    Animated.sequence([timing(tip, 1, TIP_MS), springTo(tip, 0, 'bouncy')]).start();
  };
  const rotate = tip.interpolate({ inputRange: [-1, 1], outputRange: ['24deg', '-24deg'] });
  const translateY = tip.interpolate({ inputRange: [-1, 1], outputRange: [6, -6] });
  return (
    <PressableScale onPress={press} accessibilityRole="button" accessibilityLabel={name} testID={`pot-${paint}`}>
      <Animated.View style={{ transform: [{ translateY }, { rotate }] }}>
        <Pot paint={paint} size={size} />
      </Animated.View>
    </PressableScale>
  );
}

export function Pots({ pots, width, nameOf, onPot }: {
  pots: readonly PaintId[];
  width: number;
  nameOf: (paint: PaintId) => string;
  onPot: (paint: PaintId) => void;
}): React.JSX.Element {
  const across = pots.length <= ROW ? pots.length : Math.ceil(pots.length / 2);
  const size = Math.floor(Math.min(WIDEST, (width - 2 * spacing.sm - GAP * (across - 1)) / across));
  return (
    <View style={styles.shelf}>
      <View style={[styles.pots, { maxWidth: across * size + (across - 1) * GAP }]}>
      {pots.map((paint) => (
        <Tipping key={paint} paint={paint} size={size} name={nameOf(paint)} onPot={() => onPot(paint)} />
      ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: { backgroundColor: PAPER, borderRadius: radii.lg, padding: spacing.sm },
  pots: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignSelf: 'center', gap: GAP },
});
