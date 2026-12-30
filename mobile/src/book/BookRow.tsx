import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { plusOfferAllowed } from '../gifts/nudges';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { faceStyle } from '../writing/faces';
import { BookCover } from './BookCover';
import { useBookContents } from './book';
import { useBookPlace } from './place';

/** The book among the stories: where its reader stopped, or whom it is for. Not shown to those it is neither open nor offered to. */
export function BookRow({ shown }: { shown?: boolean }): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const { contents } = useBookContents(shown);
  const place = useBookPlace(user?.id);
  const offered = useCanBuy('plus') && PLUS_PAGE_OPEN && plusOfferAllowed(user);
  if (!contents || contents.chapters.length === 0 || (!contents.open && !offered)) return null;
  const begun = contents.open ? contents.chapters.find((c) => c.number === place?.chapter) : undefined;
  const title = t('book.title');
  const under = !contents.open
    ? t('book.members')
    : begun
      ? `${t('coursemap.path.unit', { n: formatNumber(begun.number, locale) })}: ${begun.titleKu}`
      : t('book.start');
  return (
    <PressableScale
      onPress={() => navigation.navigate('Book')}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${under}`}
      style={[styles.card, { flexDirection: dir.row, backgroundColor: colors.surfaceRaised }]}
      testID="book-card"
    >
      <BookCover width={60} small />
      <View style={styles.words}>
        <Text style={[faceStyle('book', title, typography.sizes.text, 26), dir.text, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.under, dir.text, { color: colors.textSecondary }]}>{under}</Text>
      </View>
      <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={20} color={colors.textSecondary} grows />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: spacing.md, padding: spacing.ms, borderRadius: radii.lg },
  words: { flex: 1, gap: spacing.xs },
  under: { fontSize: typography.sizes.text, lineHeight: 24 },
});
