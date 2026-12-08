/**
 * Where a race's text comes from, said above it: "From the story Pênûsa Şîn", "A Kurdish proverb", or the title alone for
 * a text an admin wrote.
 */
import { StyleSheet } from 'react-native';
import type { RaceGameView, RaceTextSource } from '@kurda/shared';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { spacing, typography } from '../theme/tokens';

const LINE: Record<RaceTextSource, TranslationKey> = {
  story: 'games.race.from.story',
  lesson: 'games.race.from.lesson',
  proverb: 'games.race.from.proverb',
  riddle: 'games.race.from.riddle',
};

/** The title set apart from the line around it, so a Kurmancî name in a Soranî line keeps its own order. */
const isolated = (title: string): string => `⁨${title}⁩`;

export function RaceSource({ text }: { text: Pick<RaceGameView['text'], 'title' | 'source'> }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  // a proverb's or riddle's line names no title: "Gotinên pêşiyan" would only say "proverbs" again
  const [before = '', after] = text.source ? t(LINE[text.source]).split('{title}') : ['', ''];
  return (
    <Text style={[styles.line, { color: colors.textSecondary }]} numberOfLines={1}>
      {before}
      {after !== undefined && <Text style={[styles.title, { color: colors.textPrimary }]}>{isolated(text.title)}</Text>}
      {after}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: typography.sizes.text, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  title: { fontWeight: typography.weights.semibold },
});
