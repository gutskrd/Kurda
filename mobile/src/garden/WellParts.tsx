/** The garden's well, as on the website: whether it is full, or how long until it fills again. */
import { StyleSheet } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';
import { useWellLeft, waitWords, wellClock, type WellWait } from './well';

/**
 * Full, with the drops a fetch brings, or the time until it is: a clock on screen, and for a screen reader the wait in
 * words that change once a minute, never announced as they change.
 */
export function WellStatus({ wait, drops, number }: { wait: WellWait; drops: number; number: (n: number) => string }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const left = useWellLeft(wait.readyIn, wait.at);
  if (left <= 0) {
    return (
      <Text style={[styles.status, { color: colors.textPrimary }]} testID="garden-well-status">
        {t('garden.well.full', { count: number(drops) })}
      </Text>
    );
  }
  return (
    <Text
      style={[styles.status, styles.clock, { color: colors.textSecondary }]}
      accessibilityRole="timer"
      accessibilityLabel={t('garden.well.in', { time: waitWords(t, left, number) })}
      testID="garden-well-status"
    >
      {t('garden.well.in', { time: wellClock(left, locale) })}
    </Text>
  );
}

const styles = StyleSheet.create({
  status: { fontSize: typography.sizes.text, textAlign: 'center' },
  // The clock's digits keep their width as they tick, so the line does not shiver.
  clock: { fontVariant: ['tabular-nums'] },
});
