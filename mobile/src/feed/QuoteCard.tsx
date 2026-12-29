import { StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { linesOf, type PostQuoteView } from '@kurda/shared';
import { Picture } from '../theme/Picture';
import { Text } from '../theme/Text';
import { decorative } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { useI18n } from '../i18n/I18nContext';
import { sideBySide } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import { noticeTime } from '../notifications/inbox';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { MakerFaces, madeBy, makersOf } from '../social/Makers';
import { clock } from '../library/types';
import { Icon, type IconName } from '../theme/Icon';
import { inked } from '../theme/inked';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { SealedName } from '../social/SealedName';

/** The post a post quotes, as a small card under it: who wrote it and when, its start, a thumbnail, and whether it carries a voice or asks a poll. */

/** The quoted author's face, the size of a line of the small words. */
const FACE = 20;
/** The quoted post's first picture, square at the card's end. */
const THUMB = 64;
/** On a page's paper, how strongly its ink writes the small words, draws the frame and fills behind the poll's mark. */
const SOFT = 0.82;
const EDGE = 0.35;
const GROUND = 0.1;
const LINE = 22;
/** The card's height once the post is gone. */
const GONE = 48;

/** How tall the card stands on a page of Home `width` wide, whose letters are `letters` times as large as drawn. */
export function quoteTall(quoted: PostQuoteView, width: number, letters: number): number {
  const line = LINE * letters;
  if (quoted.gone) return Math.max(GONE, line + 2 * spacing.ms);
  const wide = width - 2 * spacing.ms - (quoted.image ? THUMB + spacing.sm : 0);
  const lines = (text: string | null, most: number): number => (text ? Math.min(most, linesOf(text, typography.sizes.text * letters, wide)) : 0);
  const words = (lines(quoted.title, 2) + lines(quoted.excerpt, 3)) * line + (quoted.poll || quoted.voice ? line + spacing.sm : 0);
  return Math.ceil(2 * spacing.ms + line + spacing.xs + Math.max(words, quoted.image ? THUMB : 0) + 2);
}

/**
 * A rounded frame with a hairline edge and nothing under it, opening the quoted post when tapped (`openable`). Gone, it
 * keeps the frame and says the post is unavailable. A quote's own quote is never carried, so one level shows.
 */
export function QuoteCard({
  quoted,
  openable = true,
  ink,
  ground: under,
  onHold,
  a11y,
  style,
}: {
  quoted: PostQuoteView;
  openable?: boolean;
  /** The ink of the page it stands on, where that is not the app's own. */
  ink?: string;
  /** What fills it where it stands by itself, as in a chat, too narrow there for the writer's username; without one it is a frame on the page. */
  ground?: string;
  /** Holding it, and its actions for a screen reader, where it is a message. */
  onHold?: () => void;
  a11y?: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  // Side by side, large letters cut the time in half. On a paper they are capped, and its height is reckoned with one line.
  const large = useLargeText() && !ink;
  const most = ink ? fontScaleCap.page : undefined;
  const strong = ink ?? colors.textPrimary;
  const soft = ink ? inked(ink, SOFT) : colors.textSecondary;
  const edge = { borderColor: ink ? inked(ink, EDGE) : colors.separator };
  const ground = ink ? inked(ink, GROUND) : colors.controlTrack;
  if (quoted.gone) {
    return (
      <View style={[styles.card, styles.goneCard, { flexDirection: dir.row, backgroundColor: under }, edge, style]} testID="quote-card">
        <Text maxFontSizeMultiplier={most} style={[styles.gone, dir.text, { color: soft }]}>{t('quote.gone')}</Text>
      </View>
    );
  }

  const makers = makersOf(quoted);
  const name = madeBy(quoted, t);
  const gone = quoted.author.unavailable && !makers;
  const extra = quoted.pictures - 1;
  const runs = quoted.voice ? digits(clock(quoted.voice.ms / 1000)) : null;
  const chips: { icon: IconName; text: string }[] = [
    ...(runs ? [{ icon: 'speaker' as const, text: runs }] : []),
    ...(quoted.poll ? [{ icon: 'poll' as const, text: t('poll.name') }] : []),
  ];
  const body = (
    <>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        {makers ? <MakerFaces people={makers} size={FACE} ground={under ?? 'transparent'} row /> : <Avatar name={name} size={FACE} photoUrl={gone ? null : quoted.author.avatarUrl} />}
        <View style={[styles.byline, large ? { flexDirection: 'column', alignItems: dir.rtl ? 'flex-end' : 'flex-start' } : { flexDirection: dir.row }]}>
          <SealedName member={!makers && quoted.author.member} size={14}>
            <Text maxFontSizeMultiplier={most} style={[styles.name, dir.free, { color: gone ? soft : strong }]} numberOfLines={1}>
              {name}
            </Text>
          </SealedName>
          <Text maxFontSizeMultiplier={most} style={[styles.meta, large && styles.metaUnder, { color: soft }]} numberOfLines={1}>
            {gone || makers || under ? noticeTime(quoted.at, t, locale) : sideBySide([`@${quoted.author.username}`, noticeTime(quoted.at, t, locale)], locale)}
          </Text>
        </View>
      </View>
      <View style={[styles.main, { flexDirection: dir.row }]}>
        <View style={styles.words}>
          {quoted.title ? (
            <Text maxFontSizeMultiplier={most} style={[styles.title, dir.own, { color: strong }]} numberOfLines={2}>
              {quoted.title}
            </Text>
          ) : null}
          {quoted.excerpt ? (
            <Text maxFontSizeMultiplier={most} style={[styles.excerpt, dir.own, { color: strong }]} numberOfLines={3}>
              {quoted.excerpt}
            </Text>
          ) : null}
          {chips.length > 0 ? (
            <View style={[styles.chips, { flexDirection: dir.row }]}>
              {chips.map(({ icon, text }) => (
                <View key={icon} style={[styles.chip, { flexDirection: dir.row, backgroundColor: ground }]}>
                  <Icon name={icon} size={14} color={soft} />
                  <Text maxFontSizeMultiplier={most} style={[styles.chipText, { color: soft }]}>
                    {text}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        {quoted.image ? (
          <View style={styles.thumb} {...decorative()}>
            <Picture uri={quoted.image.url} fade style={styles.thumbImage} />
            {extra > 0 ? (
              <View style={[styles.more, { backgroundColor: colors.scrim }]}>
                <Text maxFontSizeMultiplier={most} style={[styles.moreText, { color: colors.textOnScrim }]}>{digits(`+${extra}`)}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </>
  );
  const words = quoted.title || quoted.excerpt || (runs ? t('voice.label', { time: runs }) : null);
  const label = words ? `${t('quote.label', { name })}: ${words}` : t('quote.label', { name });
  if (!openable) {
    return (
      <View style={[styles.card, edge, style]} accessibilityLabel={label} testID="quote-card">
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => navigation.navigate('LibraryPost', { postId: quoted.id })}
      onLongPress={onHold}
      accessibilityRole="link"
      accessibilityLabel={label}
      {...a11y}
      testID="quote-card"
      style={({ pressed }) => [styles.card, edge, { backgroundColor: pressed ? ground : under }, style]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs, padding: spacing.ms, borderRadius: radii.md, borderWidth: 1 },
  goneCard: { alignItems: 'center', minHeight: GONE },
  gone: { lineHeight: LINE, flex: 1, fontSize: typography.sizes.text },
  head: { alignItems: 'center', gap: spacing.xs },
  byline: { flex: 1, minWidth: 0, alignItems: 'baseline', columnGap: spacing.xs },
  name: { lineHeight: LINE, flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  // The name keeps the width it needs; the handle and the time are what gives way.
  meta: { lineHeight: LINE, flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: '30%', fontSize: typography.sizes.text },
  metaUnder: { flexGrow: 0, flexBasis: 'auto' },
  main: { gap: spacing.sm },
  words: { flex: 1, minWidth: 0, gap: 2 },
  title: { lineHeight: LINE, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  excerpt: { fontSize: typography.sizes.text, lineHeight: LINE },
  chips: { gap: spacing.xs, marginTop: spacing.xs },
  chip: { alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill },
  chipText: { lineHeight: LINE, fontSize: typography.sizes.text },
  thumb: { width: THUMB, height: THUMB, borderRadius: radii.sm, overflow: 'hidden' },
  thumbImage: { width: THUMB, height: THUMB },
  more: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  moreText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  remove: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
