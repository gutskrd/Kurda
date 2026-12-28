import { StyleSheet, View, type PressableProps } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { PostLink, PostQuoteView, SharedCard, SharedDay } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { QuoteCard } from '../feed/QuoteCard';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { decorative } from '../a11y/a11y';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { usePlate } from './ground/ChatGround';
import { DayPicture } from './RojQuote';
import { useShared } from './shared';

/**
 * A post or somebody's day passed on in a chat, as a card that opens it, and under it what the sender says of it, in their
 * own bubble. What this reader may not open says only that.
 */

type Hold = { onHold?: () => void; a11y?: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'> };

const isDay = (card: SharedCard): card is SharedDay => 'open' in card;

/** How many letters of a post's first line tell it from what the sender wrote. */
const SAME = 40;
const plain = (text: string): string => text.replace(/\s+/g, ' ').trim();
/** Whether words sent along with a link are only the post's own first line, which its card says already. */
function saidByCard(rest: string, card: PostQuoteView): boolean {
  if (card.gone) return false;
  const start = plain(rest).slice(0, SAME);
  return [card.title, card.excerpt].some((text) => text !== null && plain(text).startsWith(start));
}

export function PassedOn({ link, rest, answers, mine, onHold, a11y }: { link: PostLink; rest: string; answers: boolean; mine: boolean } & Hold): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const card = useShared(link);
  const words = rest && (answers || !card || card === 'unread' || isDay(card) || !saidByCard(rest, card)) ? rest : null;
  return (
    <View style={[styles.passed, mine ? styles.mine : null]}>
      <Card card={card} link={link} onHold={onHold} a11y={a11y} />
      {words && card !== null ? (
        <View style={[styles.bubble, { backgroundColor: mine ? colors.bubbleMine : colors.bubbleTheirs }]}>
          <Text style={[styles.words, dir.free, { color: mine ? colors.bubbleMineInk : colors.bubbleTheirsInk }]}>{words}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Card({ card, link, ...hold }: { card: SharedCard | 'unread' | null; link: PostLink } & Hold): React.JSX.Element {
  const { colors } = useTheme();
  if (card === null) return <View testID="shared-waiting" style={[link.type === 'day' ? styles.dayWaiting : styles.waiting, { backgroundColor: colors.surface }]} />;
  if (card === 'unread') return <Plain link={link} {...hold} />;
  if (isDay(card)) return <DayCard day={card} {...hold} />;
  return <QuoteCard quoted={card} ground={colors.surface} {...hold} style={styles.post} />;
}

/** One that could not be read: what it is, and for a post the way to it. */
function Plain({ link, onHold, a11y }: { link: PostLink } & Hold): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const day = link.type === 'day';
  const open = (): void => {
    if (link.type === 'library') navigation.navigate('LibraryPost', { postId: link.id });
    else if (link.type === 'image') navigation.navigate('MemeDetail', { postId: link.id });
  };
  const label = t(day ? 'chat.preview.day' : 'chat.openPost');
  return (
    <PressableScale
      onPress={day ? undefined : open}
      onLongPress={onHold}
      delayLongPress={350}
      accessibilityRole={day ? undefined : 'link'}
      accessibilityLabel={label}
      {...a11y}
      style={[styles.plain, { flexDirection: dir.row, backgroundColor: colors.surface }]}
      testID="post-card"
    >
      <Icon name={link.type === 'library' ? 'book' : 'image'} size={18} color={colors.textPrimary} grows />
      <Text style={[styles.plainText, dir.text, { color: colors.textPrimary }]}>{label}</Text>
      {day ? null : <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip} grows />}
    </PressableScale>
  );
}

/** Somebody's day: whose, and its picture, which opens it. */
function DayCard({ day, onHold, a11y }: { day: SharedDay } & Hold): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const dir = useDirection();
  const plate = usePlate();
  const navigation = useNavigation<RootNavigation>();
  const { by } = day;
  if (!day.open || !by) {
    return (
      <View style={[styles.plain, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
        <Text style={[styles.closed, dir.text, { color: colors.textSecondary }]}>{t('roj.closed')}</Text>
      </View>
    );
  }
  const name = shownName(by);
  const whose = by.id === user?.id ? t('roj.card.yours') : t('roj.card.theirs', { name });
  const open = (): void =>
    navigation.navigate('Roj', { ...(by.id === user?.id ? null : { userId: by.id }), ...(day.memoryId ? { memoryId: day.memoryId } : null), itemId: day.id });
  return (
    <View style={styles.day}>
      <View style={[styles.whose, plate, { flexDirection: dir.row }]} {...decorative()}>
        <Avatar name={name} size={FACE} photoUrl={by.avatarUrl} />
        <Text style={[styles.words, styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
          {whose}
        </Text>
      </View>
      <DayPicture roj={day} width={DAY} owner={name} label={whose} onPress={open} onHold={onHold} a11y={a11y} testID="shared-day" />
    </View>
  );
}

const FACE = 24;
/** A post's card, as wide as the thread lets a bubble be on the narrowest phone. */
const POST = 260;
/** A day's picture, larger than the one an answer quotes, since here it is the message. */
const DAY = 132;

const styles = StyleSheet.create({
  passed: { gap: spacing.xs, alignItems: 'flex-start', maxWidth: '100%' },
  mine: { alignItems: 'flex-end' },
  post: { width: POST, maxWidth: '100%', borderWidth: 0, borderRadius: radii.lg },
  waiting: { width: POST, maxWidth: '100%', height: 116, borderRadius: radii.lg },
  dayWaiting: { width: DAY, height: DAY * 1.6, borderRadius: radii.md },
  plain: { width: POST, maxWidth: '100%', minHeight: 48, alignItems: 'center', gap: spacing.sm, padding: spacing.ms, borderRadius: radii.lg },
  plainText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  closed: { flex: 1, fontSize: typography.sizes.text, lineHeight: 22 },
  bubble: { borderRadius: radii.lg, paddingVertical: 9, paddingHorizontal: spacing.md - 2 },
  words: { fontSize: typography.sizes.text, lineHeight: 24 },
  day: { gap: spacing.xs },
  whose: { alignItems: 'center', gap: spacing.xs },
  name: { flexShrink: 1, fontWeight: typography.weights.semibold },
});
