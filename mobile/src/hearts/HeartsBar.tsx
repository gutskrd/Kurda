import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import type { Hearts } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useValley } from '../lesson/ValleyScope';
import { CARD } from '../lesson/valley';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { BottomSheet } from '../theme/BottomSheet';
import { sectionLabel } from '../theme/fonts';
import { duration, pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { HeartRow, PotionArt } from './art';
import { heartsHintSeen, markHeartsHintSeen } from './potions';

/** A heart in the lesson's bar. */
export const BAR_HEART = 24;
/** How long the one-time word by the hearts stays unless tapped away. */
const HINT_MS = 5000;

/**
 * A lesson's hearts at the end of its bar, full ones first, as one button read as "2 of 3 hearts left". A tap opens
 * what hearts are (`HeartsSheet`). `fillFrom` fills them one after another as they first appear, for a lesson just
 * started again.
 */
export function HeartsButton({ hearts, fillFrom, onPress }: { hearts: Hearts; fillFrom?: number; onPress: () => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('hearts.left', { left: formatNumber(hearts.left, locale), max: formatNumber(hearts.max, locale) })}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      testID="lesson-hearts"
    >
      <HeartRow hearts={hearts} size={BAR_HEART} fillFrom={fillFrom} testID="lesson-heart" />
    </Pressable>
  );
}

/**
 * The word by the hearts in the first lesson that has them on this phone: what they are, in one line. It goes on a
 * tap, on the hearts or on it (`gone`), or after a few seconds, and is never shown again.
 */
export function HeartsHint({ top, gone = false }: { top: number; gone?: boolean }): React.JSX.Element | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  const valley = useValley();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let live = true;
    void heartsHintSeen().then((seen) => {
      if (!live || seen) return;
      markHeartsHintSeen();
      setShown(true);
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!shown) return;
    const run = reduce ? null : timing(fade, 1, duration.base);
    if (run) run.start();
    else fade.setValue(1);
    const id = setTimeout(() => setShown(false), HINT_MS);
    return () => {
      run?.stop();
      clearTimeout(id);
    };
  }, [shown, reduce, fade]);

  if (!shown || gone) return null;
  return (
    <Animated.View style={[styles.hint, { top, opacity: fade }, dir.rtl ? styles.hintStart : styles.hintEnd]} testID="lesson-hearts-hint">
      <Pressable
        onPress={() => setShown(false)}
        accessibilityRole="button"
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [styles.bubble, { backgroundColor: valley.card, borderColor: valley.line }, pressed && styles.pressed]}
      >
        <Text style={[styles.hintText, dir.text, { color: colors.textPrimary }]}>{t('hearts.hint')}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** What hearts are, from the hearts in the bar: three to a lesson, what costs one, and the potions the learner holds. */
export function HeartsSheet({ visible, potions, onClose }: { visible: boolean; potions: number | null; onClose: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('hearts.title')} testID="lesson-hearts-sheet">
      <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('hearts.about')}</Text>
      <PotionCount potions={potions} />
    </BottomSheet>
  );
}

/** "Your potions": the potion and how many the learner holds, left out of the count until it is known. */
export function PotionCount({ potions, note }: { potions: number | null; note?: string }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const count = potions === null ? null : formatNumber(potions, locale);
  return (
    <View style={[styles.potions, { backgroundColor: colors.controlTrack }]} testID="potion-count">
      <View style={[styles.potionRow, { flexDirection: dir.row }]} accessible accessibilityLabel={[t('potions.yours'), count].filter(Boolean).join(', ')}>
        <PotionArt size={POTION_ROW} />
        <View style={styles.potionWords}>
          <Text style={[sectionLabel, dir.text, { color: colors.textPrimary }]}>{t('potions.yours')}</Text>
          <Text style={[styles.does, dir.text, { color: colors.textSecondary }]}>{t('potions.does')}</Text>
        </View>
        {count ? <Text style={[styles.count, { color: colors.textPrimary }]}>{count}</Text> : null}
      </View>
      {note ? <Text style={[styles.does, dir.text, { color: colors.textSecondary }]}>{note}</Text> : null}
    </View>
  );
}

/** The potion beside its count. */
const POTION_ROW = 44;

const styles = StyleSheet.create({
  // The three hearts reach a fingertip down and across, the row's own gap doing the spacing.
  button: { minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginHorizontal: -spacing.xs },
  pressed: { opacity: pressedDim },
  hint: { position: 'absolute', zIndex: 3, maxWidth: 260 },
  hintEnd: { right: layout.gutter },
  hintStart: { left: layout.gutter },
  bubble: { borderRadius: radii.md, borderWidth: CARD.edge, paddingHorizontal: spacing.ms, paddingVertical: spacing.sm, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  hintText: { fontSize: typography.sizes.text, lineHeight: 22 },
  body: { fontSize: typography.sizes.text, lineHeight: 23 },
  potions: { borderRadius: radii.md, padding: spacing.ms, gap: spacing.sm, marginTop: spacing.sm },
  potionRow: { alignItems: 'center', gap: spacing.ms },
  potionWords: { flex: 1, gap: 2 },
  does: { fontSize: typography.sizes.text },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
});
