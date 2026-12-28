import { StackActions, useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { ADULT_TAGS, type PostTag } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, fontScaleCap, radii, spacing, typography } from '../theme/tokens';

/**
 * A post's tags (shared post-tags.ts): the picture and the word each has in the reader's language, and the row of them on
 * a post. A tap on one opens Community with only the posts that carry it. Before them stands the mark of a post that was
 * drawn by hand, which opens its drawing being drawn again (DrawnSheet.tsx).
 */

export const tagIcon = (tag: PostTag): IconName => `tag-${tag}`;
export const tagLabel = (tag: PostTag): TranslationKey => `postTag.${tag}`;

/** Opens Community on one tag, from a tab or from a page over the tabs. */
export function useOpenTag(): (tag: PostTag) => void {
  const navigation = useNavigation<RootNavigation>();
  return (tag) => navigation.dispatch(StackActions.popTo('Tabs', { screen: 'Home', params: { tag } }));
}

/** The room the row takes on one of Home's pages, whose letters are this much larger than drawn. */
export const tagsRoom = (letters: number): number => Math.round(LINE * letters) + 2 * ROOM;

/**
 * The tags over one of Home's pages, in the page's ink: one row, where a tag there is no more room for is left out whole.
 * The post's own page has them all.
 */
export function PageTags({ tags, drawn, ink, letters }: { tags: readonly PostTag[]; drawn?: () => void; ink: string; letters: number }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const open = useOpenTag();
  return (
    <View style={[styles.page, { flexDirection: dir.row, height: tagsRoom(letters) }]} pointerEvents="box-none" testID="page-tags">
      <ReachGroup gap={spacing.sm}>
        {drawn ? (
          <Pressable
            onPress={drawn}
            accessibilityRole="button"
            accessibilityLabel={t('post.drawn.mark')}
            reach="open"
            testID="post-drawn"
            style={({ pressed }) => [styles.quiet, { flexDirection: dir.row, height: tagsRoom(letters) }, pressed && heldDim]}
          >
            <Icon name="pencil" size={18} color={ink} />
            <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.quietText, { color: ink }]}>
              {t('post.drawn.mark')}
            </Text>
          </Pressable>
        ) : null}
        {tags.map((tag) => (
          <Pressable
            key={tag}
            onPress={() => open(tag)}
            accessibilityRole="link"
            accessibilityLabel={t(tagLabel(tag))}
            reach="open"
            testID={`post-tag-${tag}`}
            style={({ pressed }) => [styles.quiet, { flexDirection: dir.row, height: tagsRoom(letters) }, pressed && heldDim]}
          >
            <Icon name={tagIcon(tag)} size={18} color={ink} />
            <Text maxFontSizeMultiplier={fontScaleCap.page} numberOfLines={1} style={[styles.quietText, { color: ink }]}>
              {t(tagLabel(tag))}
            </Text>
          </Pressable>
        ))}
      </ReachGroup>
    </View>
  );
}

/** What keeps people safe who meet for the first time: said to the writer as they choose the tag, and to readers under the post. */
export function MeetNote(): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <Text style={[styles.meet, dir.text, { color: colors.textSecondary }]} testID="meet-note">
      {t('postTags.meet')}
    </Text>
  );
}

/** The tags under a post on its own page, as chips. */
export function PostTags({ tags, drawn }: { tags: readonly PostTag[]; drawn?: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const open = useOpenTag();
  return (
    <View style={styles.under}>
      <View style={[styles.chips, { flexDirection: dir.row }]} testID="post-tags">
        <ReachGroup gap={spacing.sm} rowGap={spacing.sm}>
          {drawn ? (
            <Pressable
              onPress={drawn}
              accessibilityRole="button"
              accessibilityLabel={t('post.drawn.mark')}
              reach="open"
              testID="post-drawn"
              style={({ pressed }) => [styles.chip, { flexDirection: dir.row, backgroundColor: colors.controlTrack }, pressed && heldDim]}
            >
              <Icon name="pencil" size={18} color={colors.textPrimary} grows />
              <Text style={[styles.chipText, { color: colors.textPrimary }]}>{t('post.drawn.mark')}</Text>
            </Pressable>
          ) : null}
          {tags.map((tag) => (
            <Pressable
              key={tag}
              onPress={() => open(tag)}
              accessibilityRole="link"
              accessibilityLabel={t(tagLabel(tag))}
              reach="open"
              testID={`post-tag-${tag}`}
              style={({ pressed }) => [styles.chip, { flexDirection: dir.row, backgroundColor: colors.controlTrack }, pressed && heldDim]}
            >
              <Icon name={tagIcon(tag)} size={18} color={colors.textPrimary} grows />
              <Text style={[styles.chipText, { color: colors.textPrimary }]}>{t(tagLabel(tag))}</Text>
            </Pressable>
          ))}
        </ReachGroup>
      </View>
      {tags.some((tag) => ADULT_TAGS.includes(tag)) ? <MeetNote /> : null}
    </View>
  );
}

/** The page's tags stand a little smaller than its byline's name. */
const SMALL = 0.9;
const LINE = 20;
const ROOM = 4;

const styles = StyleSheet.create({
  // A tag that begins a second row is out of the first one's height.
  page: { flexWrap: 'wrap', overflow: 'hidden', columnGap: spacing.ms + 2 },
  quiet: { alignItems: 'center', gap: spacing.xs + 1 },
  quietText: { fontSize: fitted(typography.sizes.text, SMALL), lineHeight: LINE, fontWeight: typography.weights.semibold },
  under: { gap: spacing.sm },
  chips: { flexWrap: 'wrap', gap: spacing.sm },
  chip: { maxWidth: '100%', alignItems: 'center', gap: spacing.xs + 2, minHeight: 36, paddingHorizontal: spacing.ms, paddingVertical: spacing.xs, borderRadius: radii.lg },
  chipText: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  meet: { fontSize: typography.sizes.text },
});
