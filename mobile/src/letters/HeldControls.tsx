import { StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { MIN_TOUCH_TARGET, reachSlop } from '../a11y/a11y';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';
import { useHandle, type Held, type Holding } from '../theme/useHolding';

/** From a thing's middle to its lower corner on the side `across` says, in points: its first corner is as far the other way. */
function cornerOf(wide: number, high: number, turn: number, across: number): { x: number; y: number } {
  'worklet';
  const [halfWide, halfHigh] = [Math.max(wide, MIN_TOUCH_TARGET) / 2, Math.max(high, MIN_TOUCH_TARGET) / 2];
  const round = (turn * Math.PI) / 180;
  return { x: across * halfWide * Math.cos(round) - halfHigh * Math.sin(round), y: across * halfWide * Math.sin(round) + halfHigh * Math.cos(round) };
}

/** Where a control stands: at the thing's first corner (-1), or the one across from it. */
function standsAt(way: 1 | -1, scale: number, lies: { zoom: number; x: number; y: number }, x: number, y: number, size: number, tall: number, turn: number, across: number): { transform: [{ translateX: number }, { translateY: number }] } {
  'worklet';
  const points = scale * lies.zoom;
  const off = cornerOf(size * points, size * points * tall, turn, across);
  return { transform: [{ translateX: lies.x + x * points + way * off.x }, { translateY: lies.y + y * points + way * off.y }] };
}

/**
 * The two controls of a picked sticker or photo, over everything else that lies there: a cross that takes it off and a
 * handle that enlarges and turns it with one finger. They stay on its corners as it moves, upright and at their own size, at
 * its start and end in either reading direction. On a small thing they stand off a little, clear of its middle.
 */
export function HeldControls({
  thing,
  scale,
  at,
  view,
  tall = 1,
  holding,
  removeLabel,
  onRemove,
  testID,
}: {
  thing: Held;
  /** Points to one of the surface's units, and where its corner is. */
  scale: number;
  at: { left: number; top: number };
  /** Where a surface that is itself moved and brought closer is this moment, in place of `at`; `scale` is then without its zoom. */
  view?: SharedValue<{ zoom: number; x: number; y: number }>;
  /** How many times as tall as wide the thing is. */
  tall?: number;
  holding: Holding;
  removeLabel: string;
  onRemove: () => void;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { rtl } = useDirection();
  const across = rtl ? -1 : 1;
  const pull = useHandle(holding, thing, { scale, across, reach: HANDLE_REACH });
  const { x, y, size, turn } = thing;
  const { left, top } = at;
  // Each style reads the thing's values itself, since that is what tells the phone to move it with them.
  const first = useAnimatedStyle(() => standsAt(-1, scale, view ? view.get() : { zoom: 1, x: left, y: top }, x.get(), y.get(), size.get(), tall, turn.get(), across));
  const last = useAnimatedStyle(() => standsAt(1, scale, view ? view.get() : { zoom: 1, x: left, y: top }, x.get(), y.get(), size.get(), tall, turn.get(), across));
  const dot = [styles.dot, { backgroundColor: colors.background, borderColor: colors.separator }];
  return (
    <Moving.View style={StyleSheet.absoluteFill} animatedProps={holding.aside}>
      <Moving.View pointerEvents="box-none" style={[styles.control, first]}>
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={removeLabel} style={styles.centred} testID={testID ? `${testID}-remove` : undefined}>
          <View style={dot}>
            <Icon name="close" size={14} weight="bold" color={colors.textPrimary} />
          </View>
        </Pressable>
      </Moving.View>
      <GestureDetector gesture={pull}>
        <Moving.View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          hitSlop={HANDLE_REACH}
          style={[styles.control, styles.centred, last]}
          testID={testID ? `${testID}-handle` : undefined}
        >
          <View style={dot}>
            <TurnGlyph color={colors.textPrimary} />
          </View>
        </Moving.View>
      </GestureDetector>
    </Moving.View>
  );
}

/** The handle's mark: an arrow all the way round, in the line weight of the cross on the other corner. */
function TurnGlyph({ color }: { color: string }): React.JSX.Element {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path d="M20 12A8 8 0 1 1 17.66 6.34L20 8.7M20 3.7V8.7H15" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The controls' round, inside their fingertip-wide target. */
const DOT = 26;
const HANDLE_REACH = reachSlop(MIN_TOUCH_TARGET, MIN_TOUCH_TARGET);

const styles = StyleSheet.create({
  control: { position: 'absolute', left: -MIN_TOUCH_TARGET / 2, top: -MIN_TOUCH_TARGET / 2, width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET },
  centred: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
