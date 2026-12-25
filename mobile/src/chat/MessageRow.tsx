import { memo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { isEmojiOnly, myReaction, timeLabel, type MessageReaction, type ThreadPlace } from '@kurda/shared';
import { Text } from '../theme/Text';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useEnter } from '../theme/animate';
import { duration } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import type { ChatMessage } from '../gifts/api';
import { useI18n } from '../i18n/I18nContext';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { Bubble, RUN_FACE } from './Bubble';
import { MessageContent, hasControls, isCardMessage } from './MessageContent';
import { MessageMenu } from './MessageMenu';
import type { HeldRect } from '../theme/HeldMenu';
import { messageA11y, messageActions, openMessageOptions, type MessageOptions } from './messageOptions';
import { ReactionChips } from './ReactionChips';
import { SentSticker, stickerOf } from './SentSticker';
import { RojQuote } from './RojQuote';
import { DayPill } from './ThreadParts';
import { UnsentNote } from './UnsentNote';
import { ThanksLine } from '../gifts/ThanksLine';
import { stickerName } from '../letters/StickerArt';
import { useKeepSticker } from '../letters/favouriteStickers';

/** A message as a thread shows it: the server's, or one sent from here that is on its way or was not sent. */
export type RowMessage = ChatMessage & { pending?: 'sending' | 'failed' };

/**
 * One message of a thread, drawn where it sits in the conversation (`placeMessages`), shared by DMs and group chats.
 *
 * Consecutive messages from one person read as one turn: their face appears once at the run's foot, their name
 * once over the first and only when there could be several people (`named`: a group), and the time once per
 * pause, under the run before it, with whether your own was sent, delivered or read beside it. One of yours the server
 * was not reached for says "Not sent" under it, with Try again and Cancel.
 *
 * A sticker and a message of only a few emoji are shown large without a bubble, a card (gift, game) is its own surface, and a
 * one-tap thanks is a line across the thread (gifts/ThanksLine.tsx). A message unsent or removed keeps its place as
 * a quiet outline saying which, so it does not reshuffle the conversation. An answer to someone's day has the day's small
 * picture over it (chat/RojQuote.tsx). Reactions sit under the bubble
 * (ReactionChips). Held, a message opens its menu (MessageMenu): the reactions over it, and Copy, Unsend for your own
 * and Report for someone else's under it; screen readers find the same among its actions.
 */
function MessageRowView<M extends RowMessage>({
  message,
  mine,
  place,
  named = false,
  senderName,
  other,
  receipt,
  onOpenGift,
  onReport,
  onReact,
  onUnsend,
  onRetry,
  onDiscard,
  arriving = false,
}: {
  message: M;
  mine: boolean;
  place: ThreadPlace;
  /** Print whose message it is over the first of a run: a group. */
  named?: boolean;
  /** Who sent it, for a card that says so and for the face. */
  senderName: string;
  /** The person this conversation is with; undefined in a group, where nobody answers a day. */
  other?: { id: string; name: string };
  /** What to say beside the time of your own message: sent, delivered or read. */
  receipt?: string | null;
  onOpenGift: (giftId: string) => void;
  /** Report this message; undefined for your own. */
  onReport?: (message: M) => void;
  /** Put a reaction on, swap it or take it off (null); undefined where the reader cannot react. */
  onReact?: (message: M, emoji: MessageReaction | null) => void;
  /** Unsend this message, offered on your own words and stickers once they are sent. */
  onUnsend?: (message: M) => void;
  /** For one of yours that was not sent: send it again, or take it back out. */
  onRetry?: (id: string) => void;
  onDiscard?: (id: string) => void;
  /** Sent or received while the thread is open (chat/arrivals.ts): it rises in from the composer's edge. */
  arriving?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  // In Soranî and Arabic the thread is mirrored: your own words on the left, theirs on the right.
  const mirrored = dir.row === 'row-reverse';
  const side = mine !== mirrored ? 'right' : 'left';
  const deleted = message.deleted === true;
  const card = isCardMessage(message) && !deleted;
  const sticker = deleted ? null : stickerOf(message);
  const emoji = !card && !deleted && isEmojiOnly(message.body);
  const keepSticker = useKeepSticker();
  // One element for screen readers, with its options among its actions, unless it holds a control of its own.
  const roj = !deleted && other ? (message.roj ?? null) : null;
  const whole = deleted || !(hasControls(message) || roj?.open);
  // The controls inside a message (a gift, an invite link) report it too.
  const report = mine || deleted || !onReport ? undefined : () => onReport(message);
  // Reacted to and unsent only once the server has it; a one-tap thanks is a line, not something to react to.
  const settled = !deleted && !message.pending;
  const reacting = settled && message.kind !== 'thanks' && onReact ? (emoji: MessageReaction | null) => onReact(message, emoji) : undefined;
  const mineNow = myReaction(message.reactions);
  const options: MessageOptions = {
    words: card || deleted ? null : message.body,
    keep: sticker ? keepSticker(sticker) : undefined,
    react: reacting ? { mine: mineNow, onReact: reacting } : undefined,
    onUnsend: settled && mine && (message.kind === 'text' || message.kind === 'sticker') && onUnsend ? () => onUnsend(message) : undefined,
    onReport: report,
  };
  // Where the message was when held, while its menu is up; the message itself waits in the menu meanwhile.
  const [held, setHeld] = useState<HeldRect | null>(null);
  const drawnRef = useRef<View>(null);
  const hold = (): void =>
    openMessageOptions(t, options, () => drawnRef.current?.measureInWindow((x, y, width, height) => setHeld({ x, y, width, height })));
  const time = place.timed && !message.pending ? timeLabel(message.createdAt, locale) : '';
  const content = (
    <MessageContent message={message} mine={mine} senderName={senderName} onOpenGift={onOpenGift} onReport={report} onHold={hold} a11y={messageA11y(t, options)} />
  );
  // Rises 8 points and grows from its sender's corner, once, as it first appears; under Reduce Motion it is simply there.
  const reduce = useReducedMotion();
  const enter = useEnter(arriving && !reduce, 0, duration.base);
  const rise = {
    opacity: enter,
    transformOrigin: side === 'right' ? 'right bottom' : 'left bottom',
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
  };

  // Something done with one tap, not written: a quiet line across the thread, never a bubble.
  if (message.kind === 'thanks' && !deleted) {
    return (
      <Animated.View style={[styles.newRun, rise]}>
        {place.day ? <DayPill label={place.day} /> : null}
        <ThanksLine mine={mine} name={senderName} gift={message.thanks?.name ?? null} at={message.createdAt} />
      </Animated.View>
    );
  }

  const said = sticker ? (
    <SentSticker kind={sticker} landing={arriving} />
  ) : emoji ? (
    <Text style={styles.emoji}>{message.body}</Text>
  ) : (
    <Bubble mine={mine} side={side} first={place.first && !roj} last={place.last}>
      {content}
    </Bubble>
  );

  // The message as drawn: a quiet outline once it is gone, a card, large emoji, or words in a bubble.
  const drawn = deleted ? (
    <View style={[styles.gone, { borderColor: colors.textSecondary }]}>
      <Text style={[styles.goneText, dir.text, { color: colors.textSecondary }]}>
        {t(message.unsent ? (mine ? 'chat.unsentMine' : 'chat.unsentTheirs') : 'groups.messageDeleted')}
      </Text>
    </View>
  ) : card ? (
    content
  ) : roj && other ? (
    <View style={[styles.answer, side === 'right' ? styles.alignRight : styles.alignLeft]}>
      <RojQuote roj={roj} words={sticker ? stickerName(t, sticker) : (message.body ?? '')} mine={mine} other={other} onHold={hold} a11y={messageA11y(t, options)} />
      {/* Read out with the picture, which carries the message's actions. */}
      <View accessibilityElementsHidden={roj.open} importantForAccessibility={roj.open ? 'no-hide-descendants' : 'auto'} style={(emoji || sticker) && roj.open ? styles.onPicture : null}>
        {said}
      </View>
    </View>
  ) : (
    said
  );

  return (
    <Animated.View style={[place.first ? styles.newRun : styles.sameRun, rise]}>
      {place.day ? <DayPill label={place.day} /> : null}
      <Pressable
        onLongPress={hold}
        delayLongPress={350}
        // Held, never tapped, and two points from the next bubble: reaching past its edges would only take the neighbour's hold.
        reach="none"
        accessible={whole}
        {...(whole ? messageA11y(t, options) : null)}
        // On its way: said to a screen reader as busy, and drawn fainter until the server has it.
        accessibilityState={message.pending === 'sending' ? { busy: true } : undefined}
        testID={message.pending ? `message-${message.pending}` : undefined}
        style={({ pressed }) => [
          styles.row,
          { flexDirection: dir.row },
          side === 'right' ? styles.rowRight : styles.rowLeft,
          message.pending === 'sending' && styles.sending,
          pressed && styles.held,
        ]}
      >
        {mine ? null : place.last ? (
          // The name is over the run, or in the header: the face alone would be read out as a second name.
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="run-face">
            <Avatar name={senderName} size={RUN_FACE} photoUrl={message.avatarUrl} />
          </View>
        ) : (
          <View style={styles.noFace} />
        )}
        <View style={[styles.main, side === 'right' ? styles.alignRight : styles.alignLeft]}>
          {named && !mine && place.first ? <Text style={[styles.sender, dir.text, { color: colors.textSecondary }]}>{senderName}</Text> : null}
          <View ref={drawnRef} collapsable={false} style={held ? styles.lifted : null}>
            {drawn}
          </View>
        </View>
      </Pressable>
      {/* Beside the message rather than inside it, so a screen reader reaches each chip after the message itself. */}
      {deleted ? null : (
        <ReactionChips
          reactions={message.reactions}
          onToggle={reacting ? (chip) => reacting(chip === mineNow ? null : chip) : undefined}
          style={[styles.chips, side === 'right' ? styles.chipsRight : styles.chipsLeft, mine ? null : styles.chipsPastFace]}
        />
      )}
      {held ? (
        <MessageMenu anchor={held} side={side} preview={drawn} react={options.react} actions={messageActions(t, options)} onClose={() => setHeld(null)} />
      ) : null}
      {message.pending === 'failed' && onRetry && onDiscard ? (
        <UnsentNote onRetry={() => onRetry(message.id)} onDiscard={() => onDiscard(message.id)} style={[styles.unsent, side === 'right' ? styles.metaRight : styles.metaLeft]} />
      ) : null}
      {time ? (
        <Text style={[styles.meta, side === 'right' ? styles.metaRight : styles.metaLeft, mine ? null : styles.metaPastFace, { color: colors.textSecondary }]}>
          {receipt ? `${time} · ${receipt}` : time}
        </Text>
      ) : null}
    </Animated.View>
  );
}

/**
 * Drawn again only when its own props change. The handlers take the message, so a screen hands every row the same
 * ones and typing in the field leaves the thread alone.
 */
export const MessageRow = memo(MessageRowView) as typeof MessageRowView;

const styles = StyleSheet.create({
  // A run stands a little apart from the one before it; its own messages sit close.
  newRun: { marginTop: 10 },
  sameRun: { marginTop: 2 },
  row: { alignItems: 'flex-end', gap: spacing.sm, maxWidth: '86%' },
  // Your words at the line's end and theirs (with their face) at its start, whichever side that is.
  rowRight: { alignSelf: 'flex-end' },
  rowLeft: { alignSelf: 'flex-start' },
  // A held message sinks a little under the finger, so the hold is felt to be doing something.
  held: { transform: [{ scale: 0.97 }] },
  // A message still on its way, as a comment being posted is drawn.
  sending: { opacity: 0.6 },
  // The room the face takes at the foot of the run, kept beside the bubbles above it so they line up.
  noFace: { width: RUN_FACE },
  main: { flexShrink: 1 },
  alignRight: { alignItems: 'flex-end' },
  alignLeft: { alignItems: 'flex-start' },
  answer: { gap: spacing.xs },
  // A heart or a sticker sent for a day sits on the picture's foot.
  onPicture: { marginTop: -28, marginHorizontal: -spacing.sm },
  sender: { fontSize: typography.sizes.text, marginBottom: 2, marginHorizontal: spacing.xs },
  // A message that is gone: an outline in the bubble's shape, without its fill or tail.
  gone: { borderRadius: radii.lg, borderWidth: 1, borderStyle: 'dashed', paddingVertical: 8, paddingHorizontal: spacing.md - 2 },
  goneText: { fontSize: typography.sizes.text, fontStyle: 'italic' },
  // Held: the message is drawn in its menu, over the dimmed thread, until the menu goes.
  lifted: { opacity: 0 },
  // The chips overlap the bubble's foot a little, set in from its outer edge, clear of the tail.
  chips: { marginTop: -6, marginHorizontal: 10 },
  chipsRight: { alignSelf: 'flex-end' },
  chipsLeft: { alignSelf: 'flex-start' },
  chipsPastFace: { marginHorizontal: RUN_FACE + spacing.sm + 10 },
  emoji: { fontSize: typography.sizes.title, lineHeight: 48, paddingHorizontal: spacing.xs },
  meta: { fontSize: typography.sizes.text, marginTop: 3, marginHorizontal: spacing.xs },
  metaRight: { alignSelf: 'flex-end' },
  metaLeft: { alignSelf: 'flex-start' },
  unsent: { marginHorizontal: spacing.xs },
  // Under the bubbles, not under the face beside them.
  metaPastFace: { marginHorizontal: RUN_FACE + spacing.sm + spacing.xs },
});
