import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Hearts } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { sectionLabel } from '../theme/fonts';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { HeartRow, PotionArt } from './art';
import { heartsHintSeen, markHeartsHintSeen } from './potions';

/** A heart in the lesson's bar. */
export const BAR_HEART = 24;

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

/** Whether this phone has still to say what hearts are, and the way to note that it has. */
export function useHeartsUntold(): [untold: boolean, told: () => void] {
  const [untold, setUntold] = useState(false);
  useEffect(() => {
    let live = true;
    void heartsHintSeen().then((seen) => {
      if (live && !seen) setUntold(true);
    });
    return () => {
      live = false;
    };
  }, []);
  const told = useCallback(() => {
    markHeartsHintSeen();
    setUntold(false);
  }, []);
  return [untold, told];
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
  body: { fontSize: typography.sizes.text, lineHeight: 23 },
  potions: { borderRadius: radii.md, padding: spacing.ms, gap: spacing.sm, marginTop: spacing.sm },
  potionRow: { alignItems: 'center', gap: spacing.ms },
  potionWords: { flex: 1, gap: 2 },
  does: { fontSize: typography.sizes.text },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
});
