import { StyleSheet, View } from 'react-native';
import type { GameDifficulty, LearnGameId, SoloResults, SoloStanding } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { sideBySide } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';

/** What a game counts as a round won: a case solved, or a round with everything right on the first try. */
function wonKey(game: LearnGameId): TranslationKey {
  return game === 'detective' ? 'games.solo.casesSolved' : 'games.solo.perfectRounds';
}

/** The best and the rounds won in one line; a best of nothing is not said. */
function useRecordFacts(game: LearnGameId, record: { best: number; of: number; won: number } | null | undefined): string {
  const { t, digits, locale } = useI18n();
  if (!record) return '';
  return sideBySide(
    [record.best > 0 && t('games.best', { score: digits(`${record.best}/${record.of}`) }), record.won > 0 && t(wonKey(game), { count: record.won })],
    locale,
  );
}

/** Before a round: whether it is the day's shared one, and how the learner has done at this difficulty so far. */
export function StandingLines({ game, standing, difficulty }: {
  game: LearnGameId;
  standing: SoloStanding | null;
  difficulty: GameDifficulty;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const facts = useRecordFacts(game, standing?.records?.[difficulty]);
  const today = standing?.today?.includes(difficulty) ?? false;
  if (!today && !facts) return null;
  return (
    <View style={styles.lines} accessibilityLiveRegion="polite">
      {today ? <Text style={[styles.today, styles.centred, { color: colors.textPrimary }]}>{t('games.solo.today')}</Text> : null}
      {facts ? <Text style={[styles.line, styles.centred, { color: colors.textSecondary }]}>{facts}</Text> : null}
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
  const { record } = results;
  const facts = useRecordFacts(game, record && { ...record, best: record.best > results.firstTry ? record.best : 0 });
  return facts ? <Text style={[styles.line, styles.centred, { color: colors.textSecondary }]}>{facts}</Text> : null;
}

const styles = StyleSheet.create({
  lines: { gap: spacing.xs },
  centred: { textAlign: 'center' },
  line: { fontSize: typography.sizes.text },
  today: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
