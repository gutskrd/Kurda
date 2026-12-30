/** A story's check, the solo game that asks about it once it is read, and the way back to one left unfinished. */
import { StyleSheet, View } from 'react-native';
import { PAID_STORY_REPEATS_PER_DAY, STORY_ASSESSMENT, type StoryMe } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { spacing, typography } from '../theme/tokens';
import { Card, Note, Sheet } from './ui';

/** The check (design notes §1, §6): what it is, the best score, a note on today's repeat XP, and its button, disabled until the story is finished. */
export function CheckCard({
  me,
  unlocked,
  starting,
  error,
  onStart,
}: {
  me: StoryMe | null;
  unlocked: boolean;
  starting: boolean;
  error: string | null;
  onStart: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { t, locale } = useI18n();
  const attempts = me?.attemptsToday ?? 0;
  // From the day's third check on the game pays nothing; the second pays a quarter.
  const unpaid = attempts >= PAID_STORY_REPEATS_PER_DAY;
  const checked = me?.bestCorrect !== null && me?.bestCorrect !== undefined && me.total !== null;
  return (
    <Card style={styles.check}>
      <View style={[styles.checkHead, { flexDirection: dir.row }]}>
        {/* Open or locked is a state, not a right answer, so ink rather than green. */}
        <Icon name={unlocked ? 'check' : 'lock'} size={20} color={unlocked ? colors.primary : colors.textSecondary} grows />
        <Text style={[styles.checkTitle, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('stories.check.title')}
        </Text>
      </View>
      <Text style={[styles.checkLine, { color: colors.textSecondary }]}>{t('stories.check.questions', { count: STORY_ASSESSMENT.questionCount })}</Text>
      {checked && me ? (
        <Text style={[styles.checkBest, { color: colors.goldText }]}>
          {t('stories.check.best', { correct: formatNumber(me.bestCorrect ?? 0, locale), total: formatNumber(me.total ?? 0, locale) })}
        </Text>
      ) : null}
      {unlocked && unpaid ? (
        <Text style={[styles.checkLine, { color: colors.textSecondary }]}>{t('stories.check.noXp')}</Text>
      ) : unlocked && attempts > 0 ? (
        <Text style={[styles.checkLine, { color: colors.textSecondary }]}>{t('stories.check.repeatXp')}</Text>
      ) : null}
      {!unlocked ? <Note icon="lock">{t('stories.check.locked')}</Note> : null}
      <ClayButton
        label={checked ? t('stories.check.again') : t('stories.check.start')}
        icon="check"
        tone="primary"
        size="large"
        busy={starting}
        disabled={!unlocked}
        onPress={onStart}
      />
      {error ? <Note tone="danger" icon="alert">{error}</Note> : null}
    </Card>
  );
}

/** Back to an unfinished check on this story, or a fresh one in its place. */
export function UnfinishedSheet({
  starting,
  onContinue,
  onStartAgain,
  onClose,
}: {
  starting: boolean;
  onContinue: () => void;
  onStartAgain: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Sheet
      title={t('stories.reader.unfinishedTitle')}
      onClose={onClose}
      footer={
        <>
          <ClayButton
            label={t('stories.continueButton')}
            tone="primary"
            size="large"
            onPress={onContinue}
          />
          <ClayButton label={t('stories.reader.startAgain')} busy={starting} onPress={onStartAgain} />
        </>
      }
    >
      <Text style={[styles.sheetText, { color: colors.textSecondary }]}>{t('stories.reader.unfinishedBody')}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  check: { gap: spacing.sm },
  checkHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  checkTitle: { ...display(typography.sizes.text), flex: 1 },
  checkLine: { fontSize: typography.sizes.text, lineHeight: 21 },
  checkBest: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  sheetText: { fontSize: typography.sizes.text, lineHeight: 23 },
});
