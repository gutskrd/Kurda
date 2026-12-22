import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { quoteExcerpt, type PostQuoteView } from '@kurda/shared';
import { Text } from '../theme/Text';
import { decorative } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { noticeTime } from '../notifications/inbox';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import type { ComposerPost } from '../composer/api';
import type { LibraryPost } from '../library/types';

/** The post a post quotes, as a small card under it: who wrote it and when, its start, a thumbnail, and whether it asks a poll. */

/** The quoted author's face, the size of a line of the small words. */
const FACE = 20;
/** The quoted post's first picture, square at the card's end. */
const THUMB = 64;

/**
 * A rounded frame with a hairline edge and nothing under it, opening the quoted post when tapped (`openable`). Gone, it
 * keeps the frame and says the post is unavailable. A quote's own quote is never carried, so one level shows. With
 * `onRemove`, a ✕ at its end takes it off a post being written.
 */
export function QuoteCard({
  quoted,
  openable = true,
  onRemove,
  style,
}: {
  quoted: PostQuoteView;
  openable?: boolean;
  onRemove?: () => void;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const remove = onRemove ? (
    <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={t('quote.remove')} reach="open" style={({ pressed }) => [styles.remove, pressed && heldDim]}>
      <Icon name="close" size={16} color={colors.textSecondary} />
    </Pressable>
  ) : null;

  if (quoted.gone) {
    return (
      <View style={[styles.card, styles.goneCard, { flexDirection: dir.row, borderColor: colors.separator }, style]} testID="quote-card">
        <Text style={[styles.gone, dir.text, { color: colors.textSecondary }]}>{t('quote.gone')}</Text>
        {remove}
      </View>
    );
  }

  const name = quoted.author.unavailable ? t('account.unavailableByline') : shownName(quoted.author);
  const extra = quoted.pictures - 1;
  const body = (
    <>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Avatar name={name} size={FACE} photoUrl={quoted.author.unavailable ? null : quoted.author.avatarUrl} />
        <View style={[styles.byline, { flexDirection: dir.row }]}>
          <Text style={[styles.name, dir.free, { color: quoted.author.unavailable ? colors.textSecondary : colors.textPrimary }]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>
            {quoted.author.unavailable ? noticeTime(quoted.at, t, locale) : `@${quoted.author.username} · ${noticeTime(quoted.at, t, locale)}`}
          </Text>
        </View>
        {remove}
      </View>
      <View style={[styles.main, { flexDirection: dir.row }]}>
        <View style={styles.words}>
          {quoted.title ? (
            <Text style={[styles.title, dir.free, { color: colors.textPrimary }]} numberOfLines={2}>
              {quoted.title}
            </Text>
          ) : null}
          {quoted.excerpt ? (
            <Text style={[styles.excerpt, dir.free, { color: colors.textPrimary }]} numberOfLines={3}>
              {quoted.excerpt}
            </Text>
          ) : null}
          {quoted.poll ? (
            <View style={[styles.pollChip, { flexDirection: dir.row, alignSelf: dir.row === 'row-reverse' ? 'flex-end' : 'flex-start', backgroundColor: colors.controlTrack }]}>
              <Icon name="poll" size={14} color={colors.textSecondary} />
              <Text style={[styles.pollText, { color: colors.textSecondary }]}>{t('poll.name')}</Text>
            </View>
          ) : null}
        </View>
        {quoted.image ? (
          <View style={styles.thumb} {...decorative()}>
            <Image source={{ uri: quoted.image.url }} style={styles.thumbImage} resizeMode="cover" accessibilityIgnoresInvertColors />
            {extra > 0 ? (
              <View style={[styles.more, { backgroundColor: colors.scrim }]}>
                <Text style={[styles.moreText, { color: colors.textOnScrim }]}>{digits(`+${extra}`)}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </>
  );
  const words = quoted.title || quoted.excerpt;
  const label = words ? `${t('quote.label', { name })}: ${words}` : t('quote.label', { name });
  if (!openable) {
    return (
      <View style={[styles.card, { borderColor: colors.separator }, style]} accessibilityLabel={label} testID="quote-card">
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => navigation.navigate('LibraryPost', { postId: quoted.id })}
      accessibilityRole="link"
      accessibilityLabel={label}
      testID="quote-card"
      style={({ pressed }) => [styles.card, { borderColor: colors.separator }, pressed && { backgroundColor: colors.controlTrack }, style]}
    >
      {body}
    </Pressable>
  );
}

/** A post read whole, as the small card that quotes it shows it. */
export function quoteOfPost(post: LibraryPost | ComposerPost): PostQuoteView {
  const seen = (post.media ?? []).filter((m) => m.url && m.state !== 'removed');
  const first = seen[0];
  const author = 'author' in post && post.author ? post.author : null;
  return {
    gone: false,
    id: post.id,
    author: {
      id: author?.id ?? post.authorId,
      username: author?.username ?? '',
      displayName: author?.displayName ?? null,
      avatarUrl: author?.avatarUrl ?? null,
      ...(author?.unavailable ? { unavailable: true as const } : {}),
    },
    kind: post.type,
    title: post.title,
    excerpt: quoteExcerpt(post.body),
    image: first ? { url: first.url!, alt: first.altText, width: first.width, height: first.height } : null,
    pictures: seen.length,
    poll: !!post.poll,
    at: ('publishedAt' in post && post.publishedAt) || ('createdAt' in post ? post.createdAt : post.updatedAt),
  };
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs, padding: spacing.ms, borderRadius: radii.md, borderWidth: 1 },
  goneCard: { alignItems: 'center', minHeight: 48 },
  gone: { flex: 1, fontSize: typography.sizes.text },
  head: { alignItems: 'center', gap: spacing.xs },
  byline: { flex: 1, minWidth: 0, alignItems: 'baseline', columnGap: spacing.xs },
  name: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  meta: { flexShrink: 1, fontSize: typography.sizes.text },
  main: { gap: spacing.sm },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  excerpt: { fontSize: typography.sizes.text, lineHeight: 22 },
  pollChip: { alignItems: 'center', gap: 4, marginTop: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill },
  pollText: { fontSize: typography.sizes.text },
  thumb: { width: THUMB, height: THUMB, borderRadius: radii.sm, overflow: 'hidden' },
  thumbImage: { width: THUMB, height: THUMB },
  more: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  remove: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
