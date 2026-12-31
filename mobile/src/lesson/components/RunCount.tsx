import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { Text } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import { fireSizeToFit, runFireLevel, runMoment } from '@kurda/shared';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { haptic } from '../../feedback/haptics';
import { playSound } from '../../feedback/sounds';
import { useI18n } from '../../i18n/I18nContext';
import { formatNumber } from '../../i18n/format';
import { useDirection } from '../../reports/direction';
import { springTo, timing } from '../../theme/animate';
import { Fire } from '../../theme/Fire';
import { GradientBackground } from '../../theme/glass';
import { display } from '../../theme/fonts';
import { duration } from '../../theme/motion';
import { useTheme } from '../../theme/ThemeProvider';
import { fontScaleCap, spacing, typography } from '../../theme/tokens';
import { useAnimated } from '../../theme/useAnimated';
import { useNewest } from '../../theme/useNewest';

/** How tall the line over the bar is: it fits between the bar and the phone's clock. */
const LABEL = 22;

/**
 * "4 in a row" in gold with the streak's fire sized to the run (`runFireLevel`), just above the progress bar while a
 * run lasts (from `RUN_SHOWN_FROM`). It pops as it grows, but not under Reduce Motion. `end` places it for a
 * mirrored header.
 */
export function RunLabel({ count, end }: { count: number; end: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const scale = useAnimated(1);
  const was = useRef(count);
  useEffect(() => {
    const grew = count > was.current;
    was.current = count;
    if (!grew || reduce) return;
    scale.setValue(0.7);
    const run = springTo(scale, 1, 'bouncy');
    run.start();
    return () => run.stop();
  }, [count, reduce, scale]);
  return (
    <Animated.View style={[styles.label, end ? styles.labelEnd : styles.labelStart, { flexDirection: dir.row, transform: [{ scale }] }]} testID="lesson-in-a-row">
      <Fire size={16} level={runFireLevel(count)} />
      <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} style={[styles.labelText, { color: colors.goldText }]}>{t('lesson.inARow', { count: formatNumber(count, locale) })}</Text>
    </Animated.View>
  );
}

/** A milestone fire's framed size: the largest stage (the blaze) about 200 high, so longer runs show bigger fires. */
const RUN_FIRE = fireSizeToFit('blaze', 200, 200);

/**
 * A run milestone (`runMilestone`: 5, 10, …) between exercises: "10 in a row!" springs in over the lesson for about
 * a second, is announced, heard (`run`) and felt. If the fire reached a new stage it grows into it first (shared
 * `runMoment`). A tap moves on at once; under Reduce Motion it fades in.
 */
export function RunMoment({ count, onDone }: { count: number; onDone: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const [fire] = useState(() => runMoment(count));
  const p = useAnimated(0);
  const done = useRef(onDone);
  useNewest(done, onDone);
  const words = t('lesson.run.milestone', { count: formatNumber(count, locale) });

  // Only once, as it arrives.
  const arrive = useEffectEvent(() => {
    AccessibilityInfo.announceForAccessibility(words);
    haptic('celebrate');
    playSound('run');
    const run = reduce ? timing(p, 1, duration.base) : springTo(p, 1, 'bouncy');
    run.start();
    const id = setTimeout(() => done.current(), fire.ms);
    return () => {
      run.stop();
      clearTimeout(id);
    };
  });
  useEffect(() => arrive(), []);

  const scale = reduce ? 1 : p.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
  const opacity = p.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  return (
    // The page's own background laid over the lesson, so its edge does not show.
    <GradientBackground style={styles.over}>
      <Pressable onPress={() => done.current()} accessibilityRole="button" accessibilityLabel={words} aria-modal style={styles.moment} testID="lesson-run-moment">
        <Animated.View style={[styles.momentBody, { opacity, transform: [{ scale }] }]}>
          <Fire size={RUN_FIRE} level={fire.level} from={fire.from} framed />
          <Text style={[styles.momentText, { color: colors.goldText }]}>{words}</Text>
        </Animated.View>
      </Pressable>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute', top: -(LABEL + spacing.xs), height: LABEL, flexDirection: 'row', alignItems: 'center', gap: 4 },
  labelStart: { left: spacing.xs },
  labelEnd: { right: spacing.xs, flexDirection: 'row-reverse' },
  labelText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.3, fontVariant: ['tabular-nums'] },
  over: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1 },
  moment: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  momentBody: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  momentText: { ...display(44), textAlign: 'center' },
});
