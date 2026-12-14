import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Linking, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import { characterSvg, resolveLessonLang } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

/** Hamo's face on the card. */
const ART = 52;

/**
 * Hevalo's book in Stories: one slim card opening the PDF of every online chapter (api/src/books), with Hamo's
 * stories, words and grammar, to keep, share or print. Shown only once a chapter is online, never when the server
 * has no book.
 */
export function BookCard(): React.JSX.Element | null {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [chapters, setChapters] = useState(0);
  const face = useMemo(() => characterSvg('hamo', { crop: 'head', width: ART, idPrefix: 'book-card', title: '' }), []);

  const load = useCallback(() => {
    let live = true;
    void client.get<{ chapters: number[] }>('/books/road').then((res) => {
      // An answer without a chapter list (an older server) shows no card rather than breaking Learn.
      if (live && res.ok) setChapters(Array.isArray(res.data?.chapters) ? res.data.chapters.length : 0);
    });
    return () => {
      live = false;
    };
  }, [client]);
  useFocusEffect(load);

  if (chapters === 0) return null;
  const sub = chapters === 1 ? t('book.card.subOne') : t('book.card.sub', { count: formatNumber(chapters, locale) });
  // The edition in the language the learner's lessons explain themselves in.
  const lang = resolveLessonLang(user?.lessonLang, locale) ?? 'en';
  const open = (): void => void Linking.openURL(`${client.baseUrl}/books/road.pdf?lang=${lang}`).catch(() => undefined);
  return (
    <PressableScale
      onPress={open}
      accessibilityRole="link"
      accessibilityLabel={`${t('book.card.title')}. ${sub}`}
      style={[styles.card, { flexDirection: dir.row, backgroundColor: colors.surface }]}
      testID="book-card"
    >
      <View style={[styles.art, { backgroundColor: colors.controlTrack }]}>
        <SvgXml xml={face} width={ART} height={ART} />
      </View>
      <View style={styles.main}>
        <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
          {t('book.card.title')}
        </Text>
        {/* What the book holds, shown whole: three lines truncated on narrow phones and in German. */}
        <Text style={[styles.sub, dir.text, { color: colors.textSecondary }]}>{sub}</Text>
      </View>
      <Icon name="book" size={18} color={colors.textSecondary} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.lg, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm + 2 },
  // The card's corner less its padding, as the face fills the card's start.
  art: { borderRadius: radii.lg - 10, overflow: 'hidden' },
  main: { flex: 1, gap: 1 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  sub: { fontSize: typography.sizes.text, lineHeight: 21 },
});
