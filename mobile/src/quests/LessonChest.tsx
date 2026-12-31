import { StyleSheet, View } from 'react-native';
import { hueSteps } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { ChestArt } from './ChestArt';
import type { ChestRun } from './useChestRun';

/** The chest beside its button, and once it is open, beside its words alone. */
const CHEST = 72;
const OPENED = 46;

/**
 * The chest a lesson earned, as a row among its results: open it there, or go on and it waits on Learn. Once every
 * chest is open it stands open. Nothing when the lesson finished no quest.
 */
export function LessonChest({ run }: { run: ChestRun }): React.JSX.Element | null {
  const { scheme, colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { waiting } = run;
  const shown = waiting ?? run.rows.filter((row) => row.claimed).at(-1);
  if (!shown) return null;
  return (
    <View style={[styles.card, { flexDirection: dir.row, backgroundColor: hueSteps(scheme, 'gold').wash }]} testID="lesson-chest">
      <ChestArt tier={shown.chest} size={waiting ? CHEST : OPENED} open={waiting === null} shine={waiting !== null} />
      <View style={styles.side}>
        <Text style={[styles.words, dir.text, { color: colors.textPrimary }]}>{t(waiting ? 'quests.justDone' : 'quests.opened')}</Text>
        {waiting ? (
          <ClayButton label={t('quests.openChest')} tone="primary" variant="outline" size="compact" onPress={() => run.open(waiting)} testID="lesson-chest-open" />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.md, borderRadius: radii.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  side: { flex: 1, gap: spacing.sm },
  words: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
