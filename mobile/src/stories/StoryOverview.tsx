/** A story's cover page above its buttons: its facts, and their shape while the story loads. */
import { StyleSheet, View } from 'react-native';
import type { StoryCategory, StoryDetail } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { dialectNameKey } from '../i18n/dialectName';
import { formatNumber } from '../i18n/format';
import { textIn } from '../lore/labels';
import { Skeleton, SkeletonText, lineOf } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { radii, spacing, typography } from '../theme/tokens';
import { TRADITION_KEY, categoryLabel, levelName, narrationLabel } from './labels';
import { metaFor } from './legend';
import { storyLineHeight } from './StoryText';
import { storyRowStyle, storyTextProps, storyTextStyle } from './storyText';
import { COLUMN, Pill } from './ui';

/** The display face at size xl, with its 1.12 line height. */
const TITLE_LINE = Math.round(typography.sizes.title * typography.displayLineHeight);
export const COVER_HEIGHT = 180;

/**
 * The cover page's facts: the title in its own script with its translation, level, category, variety (unless the
 * switch already says it), minutes, words and narration, the synopsis, author and tradition, and where it came from.
 */
export function OverviewHead({
  story,
  categories,
  showDialect,
}: {
  story: StoryDetail;
  categories: StoryCategory[] | undefined;
  /** The variety as a pill, where no switch above already names it. */
  showDialect: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = storyTextStyle(story.dialect);
  const props = storyTextProps(story.dialect);
  const narrated = narrationLabel(story.audioCoverage, t);
  const category = categoryLabel(story.category, categories, locale, t);
  const meta = metaFor(story, locale);
  return (
    <View style={styles.head}>
      <Text {...props} style={[styles.title, { color: colors.textPrimary }, dir]} accessibilityRole="header">
        {story.title}
      </Text>
      {meta?.title ? (
        <Text {...textIn(meta.lang).props} style={[styles.titleTranslation, { color: colors.textSecondary }, textIn(meta.lang).style]} testID="story-title-translation">
          {meta.title}
        </Text>
      ) : null}
      <View style={[styles.pills, storyRowStyle(story.dialect)]}>
        <Pill label={levelName(story.level, t)} />
        {category ? <Pill icon="tag" label={category} /> : null}
        {/* Which Kurdish it is, unless the switch already says it. */}
        {showDialect ? <Pill label={t(dialectNameKey(story.dialect))} /> : null}
        <Pill label={t('stories.aboutMinutes', { count: story.readingMinutes })} />
        <Pill label={t('stories.overview.words', { count: formatNumber(story.wordCount, locale) })} />
        {narrated ? <Pill icon="headphones" label={narrated} tone="primary" /> : null}
      </View>
      {story.summary ? (
        <Text {...props} style={[styles.summary, { color: colors.textPrimary }, dir]}>
          {story.summary}
        </Text>
      ) : null}
      {meta?.summary ? (
        <Text {...textIn(meta.lang).props} style={[styles.summaryTranslation, { color: colors.textSecondary }, textIn(meta.lang).style]}>
          {meta.summary}
        </Text>
      ) : null}
      <Text style={[styles.byline, { color: colors.textSecondary }]}>
        {[story.author ? t('stories.overview.by', { author: story.author }) : null, t(TRADITION_KEY[story.tradition])].filter(Boolean).join(' · ')}
      </Text>
      {story.source ? <Text style={[styles.source, { color: colors.textSecondary }]}>{t('stories.overview.source', { source: story.source })}</Text> : null}
      {story.attributionNote ? <Text style={[styles.source, { color: colors.textSecondary }]}>{story.attributionNote}</Text> : null}
    </View>
  );
}

/** The overview while loading, in the shape of the cover, title, facts, summary and first button. */
export function OverviewSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  return (
    <View style={styles.content} accessibilityLabel={t('common.loading')}>
      <Skeleton width="100%" height={COVER_HEIGHT} radius={radii.lg} />
      <View style={styles.head}>
        <SkeletonText size={typography.sizes.title} lineHeight={TITLE_LINE} width="60%" />
        <View style={styles.pills}>
          {[96, 72, 56, 64].map((w) => (
            <Skeleton key={w} width={w} height={lineOf(typography.sizes.text) + 6} radius={radii.pill} />
          ))}
        </View>
        <View>
          <SkeletonText size={typography.sizes.text} lineHeight={storyLineHeight(typography.sizes.text)} width="94%" />
          <SkeletonText size={typography.sizes.text} lineHeight={storyLineHeight(typography.sizes.text)} width="58%" />
        </View>
      </View>
      <Skeleton width="100%" height={50} radius={radii.pill} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { ...COLUMN, padding: spacing.lg, gap: spacing.lg },
  head: { gap: spacing.sm },
  title: { ...display(typography.sizes.title) },
  summary: { fontSize: typography.sizes.text, lineHeight: 26 },
  titleTranslation: { fontSize: typography.sizes.text, lineHeight: 30, marginTop: -spacing.xs },
  summaryTranslation: { fontSize: typography.sizes.text, lineHeight: 22 },
  byline: { fontSize: typography.sizes.text, lineHeight: 21 },
  source: { fontSize: typography.sizes.text, lineHeight: 23 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
