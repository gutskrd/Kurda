import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { layout, spacing, typography } from '../theme/tokens';
import { BookCover } from './BookCover';

/** The book from behind, where it ends: what it is about, for whoever hears the page, and whose it is. */
export function BookEnd(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const width = usePageWidth();
  return (
    <View style={styles.end} accessible accessibilityLabel={`${t('book.blurb')} ${t('book.maker')}`}>
      <BookCover width={Math.min(width - 2 * SIDE, WIDEST)} side="back" />
      <Text style={[styles.owner, { color: colors.textSecondary }]}>{OWNER}</Text>
    </View>
  );
}

const OWNER = '© 2026 Zagrosian';
const SIDE = layout.gutter + spacing.md;
const WIDEST = 330;

const styles = StyleSheet.create({
  end: { alignItems: 'center', gap: spacing.ms, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  owner: { fontSize: typography.sizes.text, lineHeight: 24, writingDirection: 'ltr' },
});
