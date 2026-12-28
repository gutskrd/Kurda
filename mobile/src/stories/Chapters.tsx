/** A legend's chapters: the line that says where the reader is, and the list that opens from it and from the overview. */
import { StyleSheet, View } from 'react-native';
import { isAppLocale, type StoryDetail } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { textIn } from '../lore/labels';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { heldDim, heldRow } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { radii, spacing, typography } from '../theme/tokens';
import { hasIntroduction, storyOwnLocale, translatedHeading } from './legend';
import { translationFor } from './reading';
import { storyRowDirection, storyTextProps, storyTextStyle } from './storyText';

/** A legend's place while reading: chapter number of total and title, and a stone per chapter filled once read. A tap opens the list. */
export function ChapterLine({
  story,
  chapter,
  readTo,
  onOpen,
}: {
  story: Pick<StoryDetail, 'dialect' | 'sections' | 'paragraphs'>;
  chapter: number;
  readTo: number;
  onOpen: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const ui = useDirection();
  const sections = story.sections;
  const current = chapter >= 0 ? sections[chapter] : null;
  const where = current ? t('stories.reader.chapterOf', { n: chapter + 1, total: sections.length }) : t('stories.reader.introduction');
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={current ? `${where}: ${current.title}` : where}
      accessibilityHint={t('stories.reader.chaptersOpen')}
      style={({ pressed }) => [styles.chapterLine, { backgroundColor: colors.controlTrack }, pressed && heldDim]}
      testID="story-chapter-line"
    >
      <View style={[styles.chapterLineHead, { flexDirection: ui.row }]}>
        <Icon name="menu" size={16} color={colors.primary} grows />
        <Text style={[styles.chapterLineWhere, { color: colors.primary }]}>{where}</Text>
        {current ? (
          <Text {...storyTextProps(story.dialect)} style={[styles.chapterLineTitle, { color: colors.textPrimary }, ui.text]} numberOfLines={1}>
            {current.title}
          </Text>
        ) : null}
      </View>
      <View style={[styles.chapterStones, { flexDirection: ui.row }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {sections.map((s, i) => {
          const end = sections[i + 1]?.paragraph ?? story.paragraphs.length;
          const read = readTo >= end - 1;
          return <View key={s.paragraph} style={[styles.chapterStone, { backgroundColor: read || i === chapter ? colors.primary : colors.controlTrack, opacity: i === chapter && !read ? 0.55 : 1 }]} />;
        })}
      </View>
    </Pressable>
  );
}

/** A legend's chapter list: the introduction if any, then each chapter with its translated title, read ones ticked and "You are here". */
export function ChapterList({
  story,
  readTo,
  here,
  onOpen,
}: {
  story: Pick<StoryDetail, 'dialect' | 'sections' | 'paragraphs' | 'translations'>;
  readTo: number;
  /** The chapter being read, or null on the overview. */
  here: number | null;
  onOpen: (paragraph: number) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = storyTextStyle(story.dialect);
  const props = storyTextProps(story.dialect);
  // A chapter title's translation under it, except where the reader's language is the story's own (legend.ts).
  const translation = locale === storyOwnLocale(story) ? null : translationFor(story, locale);
  const underSet = translation && isAppLocale(translation.lang) ? textIn(translation.lang) : null;
  const rows: Array<{ key: string; paragraph: number; number: string; title: string; under: string | null; read: boolean; current: boolean }> = [];
  if (hasIntroduction(story.sections)) {
    rows.push({ key: 'intro', paragraph: 0, number: '·', title: t('stories.reader.introduction'), under: null, read: readTo >= story.sections[0]!.paragraph, current: here === -1 });
  }
  story.sections.forEach((s, i) => {
    const end = story.sections[i + 1]?.paragraph ?? story.paragraphs.length;
    const under = translatedHeading(translation?.paragraphs[s.paragraph]);
    rows.push({ key: `c${s.paragraph}`, paragraph: s.paragraph, number: String(i + 1), title: s.title, under: under !== s.title ? under : null, read: readTo >= end - 1, current: here === i });
  });
  return (
    <View style={styles.chapterList}>
      {rows.map((r) => (
        <Pressable
          key={r.key}
          onPress={() => onOpen(r.paragraph)}
          accessibilityRole="button"
          accessibilityLabel={[r.key === 'intro' ? r.title : `${t('stories.reader.chapterN', { n: r.number })}: ${r.title}`, r.read ? t('stories.reader.chapterRead') : null].filter(Boolean).join(', ')}
          accessibilityState={{ selected: r.current }}
          style={({ pressed }) => [styles.chapterRow, { flexDirection: storyRowDirection(story.dialect) }, r.current && { backgroundColor: colors.controlTrack }, pressed && heldRow(colors.controlTrack)]}
          testID={`chapter-row-${r.key}`}
        >
          <Text style={[styles.chapterNumber, { color: colors.textSecondary }]}>{r.number}</Text>
          <View style={styles.chapterMain}>
            <Text {...(r.key === 'intro' ? {} : props)} style={[styles.chapterTitle, { color: colors.textPrimary }, r.key === 'intro' ? null : dir]}>
              {r.title}
            </Text>
            {r.under && underSet ? (
              <Text {...underSet.props} style={[styles.chapterUnder, { color: colors.textSecondary }, underSet.style]}>
                {r.under}
              </Text>
            ) : null}
            {r.current ? <Text style={[styles.chapterHere, { color: colors.primary }]}>{t('stories.reader.chapterHere')}</Text> : null}
          </View>
          {r.read ? <Icon name="check" size={16} color={colors.primary} /> : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chapterLine: { borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  chapterLineHead: { alignItems: 'center', gap: spacing.xs },
  chapterLineWhere: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  chapterLineTitle: { flex: 1, fontSize: typography.sizes.text },
  chapterStones: { gap: 4 },
  chapterStone: { flex: 1, height: 4, borderRadius: radii.pill },
  chapterList: { gap: 2 },
  chapterRow: { alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH_TARGET + 8, borderRadius: radii.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  chapterNumber: { width: 20, textAlign: 'center', fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  chapterMain: { flex: 1, gap: 2 },
  chapterTitle: { ...display(typography.sizes.text), lineHeight: Math.round(typography.sizes.text * 1.3) },
  chapterUnder: { fontSize: typography.sizes.text, lineHeight: 23 },
  chapterHere: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
