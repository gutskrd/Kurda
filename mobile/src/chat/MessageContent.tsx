import { StyleSheet, View, type PressableProps } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { postLinkOf, type PostLink } from '@kurda/shared';
import { Text } from '../theme/Text';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from '../theme/Icon';
import { radii, spacing, typography } from '../theme/tokens';
import { GiftBubble } from '../gifts/GiftBubble';
import { ChatGameCard, gameCardOf, retiredGameOf } from '../play/ChatGameCard';
import { useReportAction } from '../reports/reportAction';
import { useDirection } from '../reports/direction';
import { PressableScale } from '../theme/MotionParts';
import type { RootNavigation } from '../navigation/rootStack';
import { MentionText } from '../social/MentionText';
import type { ChatMessage } from '../gifts/api';

/**
 * What a chat message shows, by kind, shared by DMs and group threads: `text` (a text with a game invite link
 * becomes the game's live card, one with a post link a card that opens the post), `gift` (gifts/GiftBubble), `game`
 * (play/ChatGameCard); an invitation to a retired game is a quiet line. Returns the content only; the row (chat/MessageRow.tsx) adds a bubble around
 * text. With `onReport`, a control inside a message also reports on a long press and lists Report among its
 * screen-reader actions, since it takes the row's long press.
 */
export function MessageContent({
  message,
  mine,
  senderName,
  onOpenGift,
  onReport,
  onHold,
  a11y,
}: {
  message: ChatMessage;
  mine: boolean;
  senderName: string;
  onOpenGift: (giftId: string) => void;
  /** Report this message; undefined for your own. */
  onReport?: () => void;
  /** Opens the message's menu, for a card or a name in the words that takes the row's long press. */
  onHold?: () => void;
  /** The row's screen-reader actions (react, unsend, report), for a card read as its own element. */
  a11y?: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
}): React.JSX.Element {
  const { t } = useI18n();
  if (message.kind === 'gift') {
    return message.gift ? (
      <GiftBubble card={message.gift} mine={mine} senderName={senderName} onOpen={onOpenGift} onReport={onReport} />
    ) : (
      <GoneCard onReport={onReport} />
    );
  }
  // An invitation to a game that has since been retired: nothing to join, so nothing to press.
  const retired = retiredGameOf(message);
  if (retired) return <RetiredGame rest={retired.rest} mine={mine} onReport={onReport} />;
  // A game card, or an old invite link in a text.
  const game = gameCardOf(message);
  if (game) return <GameMessage game={game} mine={mine} from={mine ? undefined : senderName || undefined} onReport={onReport} />;
  if (message.kind === 'game') return <GameFallback onReport={onReport} />;
  const post = sharedPostOf(message);
  if (post) return <PostCard link={post.link} rest={post.rest} mine={mine} onHold={onHold} a11y={a11y} />;
  // Its words, or the word for a sticker this app does not have yet.
  return <TextBody body={message.body ?? (message.kind === 'sticker' ? t('chat.preview.sticker') : '')} mentions={message.mentions} mine={mine} onHold={onHold} />;
}

/** A post sent from the wall's share sheet, with the words sent beside its link; only a text carries one. */
function sharedPostOf(message: ChatMessage): ReturnType<typeof postLinkOf> {
  return !message.kind || message.kind === 'text' ? postLinkOf(message.body) : null;
}

/** The words of a message, in the bubble's own colour. Your own bubble is green itself, so a name in it is underlined instead. */
function TextBody({ body, mentions, mine, onHold }: { body: string; mentions?: ChatMessage['mentions']; mine: boolean; onHold?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const ink = mine ? colors.bubbleMineInk : colors.bubbleTheirsInk;
  return <MentionText text={body} mentions={mentions} look={mine ? { color: ink, underlined: true } : { color: colors.accentText }} onHold={onHold} style={[styles.body, { color: ink }]} />;
}

/** Is this message drawn as its own card (no bubble)? A gift, a game card, or an old invite link. */
export function isCardMessage(message: ChatMessage): boolean {
  return message.kind === 'gift' || message.kind === 'game' || gameCardOf(message) !== null || retiredGameOf(message) !== null || sharedPostOf(message) !== null;
}

/**
 * Does this message contain something to press (a gift, a game card, a post)? Screen readers then reach it part by part;
 * any other message is one element, carrying "Report" among its actions.
 */
export function hasControls(message: ChatMessage): boolean {
  return isCardMessage(message);
}

/** A game in the thread: any words sent with an old invite link in their own bubble, then the live card naming who posted it. */
function GameMessage({
  game,
  mine,
  from,
  onReport,
}: {
  game: NonNullable<ReturnType<typeof gameCardOf>>;
  mine: boolean;
  from?: string;
  onReport?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.game, mine ? styles.gameMine : null]}>
      {game.rest ? (
        <View style={[styles.bubble, { backgroundColor: mine ? colors.bubbleMine : colors.bubbleTheirs }]}>
          <Text style={[styles.body, { color: mine ? colors.bubbleMineInk : colors.bubbleTheirsInk }]}>{game.rest}</Text>
        </View>
      ) : null}
      <ChatGameCard game={game.game} lobbyId={game.lobbyId} from={from} onReport={onReport} />
    </View>
  );
}

function GameFallback({ onReport }: { onReport?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const report = useReportAction(onReport);
  return (
    <View style={[styles.card, { backgroundColor: colors.glassFill }]} accessible {...report}>
      <Icon name="game" size={18} color={colors.textSecondary} />
      <Text style={[styles.cardText, { color: colors.textSecondary }]}>{t('chat.gameCard')}</Text>
    </View>
  );
}

/**
 * An invitation to a retired game: any words sent with it in their own bubble, then one quiet line, not a
 * control, read as one element that carries Report for someone else's message.
 */
function RetiredGame({ rest, mine, onReport }: { rest: string; mine: boolean; onReport?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const report = useReportAction(onReport);
  return (
    <View style={[styles.game, mine ? styles.gameMine : null]}>
      {rest ? (
        <View style={[styles.bubble, { backgroundColor: mine ? colors.bubbleMine : colors.bubbleTheirs }]}>
          <Text style={[styles.body, { color: mine ? colors.bubbleMineInk : colors.bubbleTheirsInk }]}>{rest}</Text>
        </View>
      ) : null}
      <View style={[styles.card, { backgroundColor: colors.glassFill }]} accessible {...report} testID="retired-game">
        <Icon name="game" size={18} color={colors.textSecondary} />
        <Text style={[styles.cardText, { color: colors.textSecondary }]}>{t('chat.gameRetired')}</Text>
      </View>
    </View>
  );
}

/**
 * A post sent to the thread: the words sent with it, then Open post, in the sender's bubble colours so it still reads
 * as their message. A tap opens the post here; a long press opens the message's menu, as on any other message.
 */
function PostCard({
  link,
  rest,
  mine,
  onHold,
  a11y,
}: {
  link: PostLink;
  rest: string;
  mine: boolean;
  onHold?: () => void;
  a11y?: Pick<PressableProps, 'accessibilityActions' | 'onAccessibilityAction'>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const ink = mine ? colors.bubbleMineInk : colors.bubbleTheirsInk;
  const open = (): void => {
    if (link.type === 'library') navigation.navigate('LibraryPost', { postId: link.id });
    else navigation.navigate('MemeDetail', { postId: link.id });
  };
  return (
    <PressableScale
      onPress={open}
      onLongPress={onHold}
      delayLongPress={350}
      accessibilityRole="link"
      accessibilityLabel={rest ? `${rest}, ${t('chat.openPost')}` : t('chat.openPost')}
      {...a11y}
      style={[styles.post, { backgroundColor: mine ? colors.bubbleMine : colors.bubbleTheirs }]}
      testID="post-card"
    >
      {rest ? (
        <Text numberOfLines={4} style={[styles.body, dir.free, { color: ink }]}>
          {rest}
        </Text>
      ) : null}
      {rest ? <View style={[styles.postRule, { backgroundColor: ink }]} /> : null}
      <View style={[styles.postOpen, { flexDirection: dir.row }]}>
        <Icon name={link.type === 'library' ? 'book' : 'image'} size={18} color={ink} />
        <Text style={[styles.cardText, styles.postOpenText, dir.text, { color: ink }]}>{t('chat.openPost')}</Text>
        <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={16} color={ink} />
      </View>
    </PressableScale>
  );
}

/** A gift whose card is gone (its recipient's account closed): it says only that it was a gift. */
function GoneCard({ onReport }: { onReport?: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const report = useReportAction(onReport);
  return (
    <View style={[styles.card, { backgroundColor: colors.glassFill }]} accessible {...report}>
      <Icon name="gift" size={18} color={colors.textSecondary} />
      <Text style={[styles.cardText, { color: colors.textSecondary }]}>{t('chat.preview.gift')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: typography.sizes.text, lineHeight: 24 },
  game: { gap: spacing.xs, alignItems: 'flex-start' },
  gameMine: { alignItems: 'flex-end' },
  // Words sent with a card, in a tailless bubble of the thread's shape (chat/Bubble.tsx): the card below ends the message.
  bubble: { borderRadius: radii.lg, paddingVertical: 9, paddingHorizontal: spacing.md - 2 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.lg,
  },
  cardText: { fontSize: typography.sizes.text },
  // As wide as the thread lets a bubble be, so a short title still leaves room for Open post.
  post: { borderRadius: radii.lg, paddingVertical: 9, paddingHorizontal: spacing.md - 2, gap: spacing.sm, minWidth: 200, maxWidth: '100%' },
  // A faint hairline between the words and Open post, in the bubble's own ink.
  postRule: { height: StyleSheet.hairlineWidth, opacity: 0.3 },
  postOpen: { alignItems: 'center', gap: spacing.sm },
  postOpenText: { flex: 1, fontWeight: typography.weights.semibold },
});
