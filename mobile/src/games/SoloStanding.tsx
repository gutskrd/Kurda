import { StyleSheet, View } from 'react-native';
import type { GameDifficulty, LearnGameId, SoloResults, SoloStanding } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';

/** What a game counts as a round won: a case solved, or a round with everything right on the first try. */
function wonKey(game: LearnGameId): TranslationKey {
  return game === 'detective' ? 'games.solo.casesSolved' : 'games.solo.perfectRounds';
}

/** Before a round: whether it is the day's shared one, and how the learner has done at this difficulty so far. */
export function StandingLines({ game, standing, difficulty }: { game: LearnGameId; standing: SoloStanding | null; difficulty: GameDifficulty }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  const record = standing?.records?.[difficulty];
  const today = standing?.today?.includes(difficulty) ?? false;
  if (!today && !record) return null;
  const line = [styles.line, dir.text, { color: colors.textSecondary }];
  return (
    <View style={styles.lines} accessibilityLiveRegion="polite">
      {today ? <Text style={[styles.today, dir.text, { color: colors.textPrimary }]}>{t('games.solo.today')}</Text> : null}
      {record ? <Text style={line}>{t('games.best', { score: digits(`${record.best}/${record.of}`) })}</Text> : null}
      {record && record.won > 0 ? <Text style={line}>{t(wonKey(game), { count: record.won })}</Text> : null}
    </View>
  );
}

/** Whether a finished round beat the learner's best before it; a first round has nothing to beat. */
export function isNewBest({ record }: SoloResults): boolean {
  return !!record && record.before !== null && record.best > record.before;
}

/** On the results: the best still to beat, unless this round was it, and the rounds won so far. */
export function RecordFacts({ game, results }: { game: LearnGameId; results: SoloResults }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  const { record } = results;
  if (!record) return null;
  const line = [styles.line, dir.text, { color: colors.textSecondary }];
  return (
    <>
      {record.best > results.firstTry ? <Text style={line}>{t('games.best', { score: digits(`${record.best}/${record.of}`) })}</Text> : null}
      {record.won > 0 ? <Text style={line}>{t(wonKey(game), { count: record.won })}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  lines: { gap: spacing.xs },
  line: { fontSize: typography.sizes.text },
  today: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
