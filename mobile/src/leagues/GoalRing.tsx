import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { ease } from '../theme/animate';
import { duration } from '../theme/motion';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import { goalFraction } from './format';

let rings = 0;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * The weekly goal as a ring: XP this week against the goal, in the league's water colour, with a check once met
 * (when demotion stops being possible). The same ring in league and personal mode, and for the day's goal, which
 * says so with `period="day"` so a screen reader does not hear "weekly".
 *
 * It fills to each new value on the out-curve in `duration.progress`. A stroke along a circle cannot run on the
 * native driver, so this short animation runs on the JS thread; under Reduce Motion the ring is static.
 */
export function GoalRing({
  xp,
  goal,
  size = 96,
  tint,
  track,
  showNumbers = true,
  period = 'week',
}: {
  xp: number;
  goal: number;
  size?: number;
  tint: readonly [string, string];
  /** The empty ring; a small ring on the page needs more than the faint control track to read at 0. */
  track?: string;
  /** The XP in the middle; a small ring shows only the check or nothing. */
  showNumbers?: boolean;
  /** Which goal the ring measures, for its spoken label. */
  period?: 'week' | 'day';
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const met = xp >= goal;
  const stroke = Math.max(5, Math.round(size / 11));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const f = goalFraction(xp, goal);
  const reduce = useReducedMotion();
  const shown = useAnimated(reduce ? f : 0);
  useEffect(() => {
    if (reduce) {
      shown.setValue(f);
      return;
    }
    const run = Animated.timing(shown, { toValue: f, duration: duration.progress, easing: ease.out, useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [f, reduce, shown]);
  const closed = shown.interpolate({ inputRange: [0.8, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const offset = shown.interpolate({ inputRange: [0, 1], outputRange: [c, 0] });
  // Its own gradient id, so a ring on a screen behind this one does not own this fill (web build).
  const ref = useRef<string | null>(null);
  if (ref.current === null) {
    rings += 1;
    ref.current = `goal${rings.toString(36)}`;
  }
  const id = ref.current;
  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t(period === 'day' ? 'learn.today.goal' : 'leagues.goalA11y', { xp: formatNumber(xp, locale), goal: formatNumber(goal, locale) })}
      accessibilityValue={{ min: 0, max: goal, now: Math.min(xp, goal) }}
    >
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={tint[0]} />
            <Stop offset="1" stopColor={tint[1]} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track ?? colors.meterTrack} strokeWidth={stroke} fill="none" />
        {f > 0 ? (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={`url(#${id})`}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            strokeDashoffset={offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <View style={styles.center} pointerEvents="none">
        {met ? (
          // It comes as the ring closes, not before.
          <Animated.View style={{ opacity: closed, transform: [{ scale: closed.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
            <Icon name="seal-check" size={Math.round(size * (showNumbers ? 0.3 : 0.45))} color={tint[1]} />
          </Animated.View>
        ) : showNumbers ? (
          <>
            <Text style={[styles.xp, { color: colors.textPrimary, fontSize: size >= 100 ? typography.sizes.title : typography.sizes.text }]} numberOfLines={1}>
              {formatCompact(xp, locale)}
            </Text>
            <Text style={[styles.of, { color: colors.textSecondary }]} numberOfLines={1}>
              {t('leagues.goalOf', { goal: formatCompact(goal, locale) })}
            </Text>
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  xp: { fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  of: { fontSize: typography.sizes.text },
});
