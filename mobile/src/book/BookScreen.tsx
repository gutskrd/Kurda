import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { BookContents } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { plusOfferAllowed } from '../gifts/nudges';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { useDirection } from '../reports/direction';
import { EmptyState } from '../theme/EmptyState';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { pressedDim } from '../theme/motion';
import { Picture } from '../theme/Picture';
import { PlusButton } from '../theme/PlusButton';
import { Pressable } from '../theme/Pressable';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { TileButton } from '../theme/Tile';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { faceStyle } from '../writing/faces';
import { BookCover } from './BookCover';
import { BookEnd } from './BookEnd';
import { useBookContents } from './book';
import { BookPaper } from './paper';
import { chapterPicture } from './pictures';
import { useBookPlace } from './place';

/** The book's cover and what is in it. Anyone may look; its pages open for Hevalo+ members. */
export function BookScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { contents, error, load } = useBookContents();
  return (
    <BookPaper>
      <ScreenHeader title={t('book.title')} onBack={onExit} />
      <AsyncBoundary loading={!contents && !error} error={error} onRetry={load} skeleton={<Loading />} isEmpty={contents?.chapters.length === 0} empty={<EmptyState scene="hen" title={t('book.empty')} />}>
        {() => <Contents contents={contents!} />}
      </AsyncBoundary>
    </BookPaper>
  );
}

function Contents({ contents }: { contents: BookContents }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const bottom = useScreenBottomInset(spacing.lg);
  const place = useBookPlace(user?.id);
  const offered = useCanBuy('plus') && PLUS_PAGE_OPEN && plusOfferAllowed(user);
  const { open, chapters } = contents;
  const begun = chapters.find((c) => c.number === place?.chapter) ?? null;
  const read = (chapter: number | 'back'): void => navigation.navigate('BookChapter', { chapter });
  const join = (): void => navigation.navigate('Plus', { from: 'book' });
  /** A row leads into its chapter, or, before the book is open, to what opens it. */
  const row = (key: string, picture: string | null, name: string, under: string | null, chapter: number | 'back'): React.JSX.Element => (
    <Pressable
      key={key}
      onPress={open ? () => read(chapter) : join}
      disabled={!open && !offered}
      accessibilityRole="button"
      accessibilityLabel={[name, under, open ? null : t('book.members')].filter((said) => said !== null).join('. ')}
      style={({ pressed }) => [styles.row, { flexDirection: dir.row, borderColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
      testID={`book-row-${key}`}
    >
      <View style={[styles.thumb, { backgroundColor: colors.surface }]} {...decorative()}>
        {picture ? <Picture uri={picture} shown={THUMB} style={styles.fill} /> : <Icon name="calendar" size={24} color={colors.textSecondary} />}
      </View>
      <View style={styles.names}>
        <Text style={[styles.name, faceStyle('book', name, typography.sizes.text, 26), dir.free, { color: colors.textPrimary }]}>{name}</Text>
        {under ? <Text style={[styles.under, dir.text, { color: colors.textSecondary }]}>{under}</Text> : null}
      </View>
      {open ? null : <Icon name="lock" size={20} color={colors.textSecondary} />}
    </Pressable>
  );
  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: bottom }]} testID="book-contents">
      <View style={styles.cover}>
        <BookCover width={COVER} />
        <Text style={[styles.maker, { color: colors.textSecondary }]}>{t('book.maker')}</Text>
      </View>
      <Text style={[styles.about, { writingDirection: dir.rtl ? 'rtl' : 'ltr', color: colors.textSecondary }]}>{t('book.about')}</Text>
      {open ? (
        <TileButton label={t(begun ? 'stories.library.continue' : 'book.start')} onPress={() => read(begun?.number ?? chapters[0]!.number)} testID="book-read" />
      ) : offered ? (
        <PlusButton label={t('plus.cta')} onJoin={join} testID="book-plus" />
      ) : (
        <Text style={[styles.about, { color: colors.textPrimary }]}>{t('book.members')}</Text>
      )}
      <View style={styles.rows}>
        {chapters.map((c) => row(String(c.number), chapterPicture(c.number), c.titleKu, `${t('coursemap.path.unit', { n: formatNumber(c.number, locale) })}: ${c.title}`, c.number))}
        {row('back', null, t('book.back'), null, 'back')}
      </View>
      <BookEnd />
    </ScrollView>
  );
}

const COVER = 224;

/** How wide a chapter's picture stands in the list. */
const THUMB = 96;

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  page: { width: '100%', maxWidth: layout.column, alignSelf: 'center', paddingHorizontal: layout.gutter, paddingTop: spacing.md, gap: spacing.ml },
  cover: { alignItems: 'center', gap: spacing.ms },
  maker: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center' },
  about: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center', paddingHorizontal: spacing.md },
  rows: { marginTop: spacing.xs },
  row: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.ms, borderTopWidth: StyleSheet.hairlineWidth },
  thumb: { width: THUMB, height: 60, borderRadius: radii.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  names: { flex: 1 },
  name: { flexShrink: 1 },
  under: { fontSize: typography.sizes.text, lineHeight: 24 },
});
