import { memo, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Moving from 'react-native-reanimated';
import { closedQuote, isEmojiOnly, isStickerKind, myReaction, timeLabel, type MessageMark, type ThreadPlace } from '@kurda/shared';
import { Text } from '../theme/Text';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { timing, useEnter } from '../theme/animate';
import { duration } from '../theme/motion';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import type { ChatMessage } from '../gifts/api';
import { useI18n } from '../i18n/I18nContext';
import { sideBySide } from '../i18n/format';
import { useClock } from '../i18n/useClock';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { Bubble, RUN_FACE, useBubbleInk } from './Bubble';
import { usePlate } from './ground/ChatGround';
import { MessageContent, hasControls, isCardMessage, wordsBeside } from './MessageContent';
import { MessageMenu } from './MessageMenu';
import { atRest, type HeldRect } from '../theme/HeldMenu';
import { useAnimated } from '../theme/useAnimated';
import { messageA11y, messageActions, openMessageOptions, type MessageOptions } from './messageOptions';
import { MessagePile } from './MessagePile';
import { MessageQuote } from './MessageQuote';
import { useReplySwipe } from './useReplySwipe';
import { SentSticker, stickerOf } from './SentSticker';
import { RojQuote } from './RojQuote';
import { DayPill } from './ThreadParts';
import { UnsentNote } from './UnsentNote';
import { goesByItself } from './outbox';
import { ThanksLine } from '../gifts/ThanksLine';
import { stickerName } from '../letters/StickerArt';
import { usePeopleActions } from '../social/mentions';
import { useKeepSticker } from '../letters/favouriteStickers';

/** A message as a thread shows it: the server's, or one sent from here that is on its way or was not sent. */
export type RowMessage = ChatMessage & { pending?: 'sending' | 'failed'; refused?: boolean };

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
 * picture over it (chat/RojQuote.tsx), and an answer to a message quotes it over its own words (MessageQuote). Those who
 * reacted stand at the bubble's foot (MessagePile). Held, a message opens its menu (MessageMenu): the reactions over it,
 * and Reply, Copy, Unsend for your own and Report for someone else's under it; screen readers find the same among its
 * actions. Pulled aside, it is answered at once (useReplySwipe).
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
  onPick,
  onFaceGone,
  onReactors,
  onReply,
  onQuote,
  quoteGone = false,
  marked = false,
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
  /** A reaction chosen for it; undefined where the reader cannot react. */
  onPick?: (message: M, mark: MessageMark) => void;
  /** One of the reader's own faces was deleted in its menu. */
  onFaceGone: (mark: MessageMark) => void;
  /** Show everybody who reacted to it. */
  onReactors: (message: M) => void;
  /** Answer it; undefined where the reader cannot write. */
  onReply?: (message: M) => void;
  /** Go to the message it answers, by that one's id. */
  onQuote: (id: string) => void;
  /** The message it answers is gone since. */
  quoteGone?: boolean;
  /** Just gone to from an answer to it: marked for a moment. */
  marked?: boolean;
  /** Unsend this message, offered on your own words, stickers and voices once they are sent. */
  onUnsend?: (message: M) => void;
  /** For one of yours that was not sent: send it again, or take it back out. */
  onRetry?: (id: string) => void;
  onDiscard?: (id: string) => void;
  /** Sent or received while the thread is open (chat/arrivals.ts): it rises in from the composer's edge. */
  arriving?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const plate = usePlate();
  const { t, locale } = useI18n();
  const waits = useClock((now) => goesByItself(message, now));
  const { user } = useAuth();
  const dir = useDirection();
  const ink = useBubbleInk(mine);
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
  const answerable = settled && message.kind !== 'thanks';
  const reply = answerable && onReply ? () => onReply(message) : undefined;
  const quote = deleted || !message.replyTo ? null : quoteGone ? closedQuote(message.replyTo.id) : message.replyTo;
  const swipe = useReplySwipe(reply);
  // What ends a pull is not a tap on what was under the finger.
  const toQuoted = quote?.open
    ? () => {
        if (!swipe.pulled()) onQuote(quote.id);
      }
    : undefined;
  const people = usePeopleActions();
  const options: MessageOptions = {
    onReply: reply,
    people: deleted ? undefined : people(message.body, message.mentions),
    onQuote: quote?.open ? () => onQuote(quote.id) : undefined,
    words: deleted ? null : card ? wordsBeside(message) : message.body,
    keep: isStickerKind(sticker) ? keepSticker(sticker) : undefined,
    react: answerable && onPick ? { mine: myReaction(message.reactions), mineFace: message.faces?.find((f) => f.userId === user?.id)?.face ?? null, onPick: (mark) => onPick(message, mark), onFaceGone } : undefined,
    onUnsend: settled && mine && (message.kind === 'text' || message.kind === 'sticker' || message.kind === 'voice') && onUnsend ? () => onUnsend(message) : undefined,
    onReport: report,
  };
  // Where the message was when held, while its menu is up; the message itself waits in the menu meanwhile.
  const [held, setHeld] = useState<HeldRect | null>(null);
  const rowRef = useRef<View>(null);
  const drawnRef = useRef<View>(null);
  const size = useRef<{ width: number; height: number } | null>(null);
  const hold = (): void =>
    openMessageOptions(t, options, () =>
      rowRef.current?.measureInWindow((left, top, wide, tall) =>
        drawnRef.current?.measureInWindow((x, y, width, height) =>
          setHeld(atRest({ x, y, width, height }, { x: left, y: top, width: wide, height: tall }, size.current, side)),
        ),
      ),
    );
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
      {quote ? <MessageQuote quote={quote} ink={ink} line={mine ? ink : colors.accentText} onPress={toQuoted} onHold={hold} /> : null}
      {content}
    </Bubble>
  );
  // A sticker, large emoji and a card have no bubble to quote in: what they answer stands over them.
  const over = quote && (sticker || emoji || card) ? <MessageQuote quote={quote} ink={colors.textPrimary} line={colors.accentText} apart onPress={toQuoted} onHold={hold} /> : null;
  const quoting = (what: React.ReactNode): React.ReactNode =>
    over ? (
      <View style={side === 'right' ? styles.alignRight : styles.alignLeft}>
        {over}
        {what}
      </View>
    ) : (
      what
    );

  // The message as drawn: a quiet outline once it is gone, a card, large emoji, or words in a bubble.
  const drawn = deleted ? (
    <View style={[styles.gone, { borderColor: colors.textSecondary, backgroundColor: plate?.backgroundColor }]}>
      <Text style={[styles.goneText, dir.text, { color: colors.textSecondary }]}>
        {t(message.unsent ? (mine ? 'chat.unsentMine' : 'chat.unsentTheirs') : 'groups.messageDeleted')}
      </Text>
    </View>
  ) : card ? (
    quoting(content)
  ) : roj && other ? (
    <View style={[styles.answer, side === 'right' ? styles.alignRight : styles.alignLeft]}>
      <RojQuote roj={roj} words={sticker ? stickerName(t, sticker) : (message.body ?? '')} mine={mine} other={other} onHold={hold} a11y={messageA11y(t, options)} />
      {/* Read out with the picture, which carries the message's actions. */}
      <View accessibilityElementsHidden={roj.open} importantForAccessibility={roj.open ? 'no-hide-descendants' : 'auto'} style={(emoji || sticker) && roj.open ? styles.onPicture : null}>
        {said}
      </View>
    </View>
  ) : (
    quoting(said)
  );

  return (
    <Animated.View style={[place.first ? styles.newRun : styles.sameRun, rise]}>
      {place.day ? <DayPill label={place.day} /> : null}
      <View>
        <Marked on={marked} />
        {reply ? (
          <Moving.View {...decorative()} pointerEvents="none" style={[styles.arrow, swipe.right ? styles.arrowRight : styles.arrowLeft, swipe.arrow]}>
            <Icon name="reply" size={22} color={colors.accentText} style={dir.flip} />
          </Moving.View>
        ) : null}
        <GestureDetector gesture={swipe.pull}>
          <Moving.View style={swipe.aside} collapsable={false}>
            <Pressable
              ref={rowRef}
              onLongPress={hold}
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
                {named && !mine && place.first ? <Text style={[styles.sender, plate, dir.text, { color: colors.textSecondary }]}>{senderName}</Text> : null}
                <View
                  ref={drawnRef}
                  collapsable={false}
                  onLayout={(e) => {
                    size.current = e.nativeEvent.layout;
                  }}
                  style={held ? styles.lifted : null}
                >
                  {drawn}
                </View>
              </View>
            </Pressable>
            {/* Beside the message rather than inside it, so a screen reader reaches it after the message itself. */}
            {deleted ? null : (
              <MessagePile
                reactions={message.reactions}
                faces={message.faces}
                onOpen={() => onReactors(message)}
                away={held !== null}
                style={[styles.pile, side === 'right' ? styles.pileRight : styles.pileLeft, mine ? null : styles.pilePastFace]}
              />
            )}
          </Moving.View>
        </GestureDetector>
      </View>
      {held ? (
        <MessageMenu anchor={held} side={side} preview={drawn} react={options.react} actions={messageActions(t, options)} onClose={() => setHeld(null)} />
      ) : null}
      {message.pending === 'failed' && onRetry && onDiscard ? (
        <UnsentNote waits={waits} onRetry={() => onRetry(message.id)} onDiscard={() => onDiscard(message.id)} style={[styles.unsent, side === 'right' ? styles.metaRight : styles.metaLeft]} />
      ) : null}
      {time ? (
        <Text style={[styles.meta, side === 'right' ? styles.metaRight : styles.metaLeft, mine ? null : styles.metaPastFace, plate, { color: colors.textSecondary }]}>
          {sideBySide([time, receipt], locale)}
        </Text>
      ) : null}
    </Animated.View>
  );
}

/** The message just gone to, on a soft ground of the app's green that fades again. */
function Marked({ on }: { on: boolean }): React.JSX.Element | null {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const shown = useAnimated(0);
  useEffect(() => {
    if (reduce) return shown.setValue(on ? 1 : 0);
    const run = timing(shown, on ? 1 : 0, on ? duration.quick : duration.progress);
    run.start();
    return () => run.stop();
  }, [on, reduce, shown]);
  return <Animated.View pointerEvents="none" testID={on ? 'message-marked' : undefined} style={[styles.marked, { backgroundColor: colors.accentSoft, opacity: shown }]} />;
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
  // The pile overlaps the bubble's foot a little, set in from its outer edge, clear of the tail.
  pile: { marginTop: -9, marginHorizontal: 10 },
  pileRight: { alignSelf: 'flex-end' },
  pileLeft: { alignSelf: 'flex-start' },
  pilePastFace: { marginHorizontal: RUN_FACE + spacing.sm + 10 },
  // Across the whole line and a little over it, to the page's edges.
  marked: { position: 'absolute', top: -4, bottom: -4, left: -spacing.ms, right: -spacing.ms },
  // In the room a message leaves as it is pulled aside.
  arrow: { position: 'absolute', top: 0, bottom: 0, width: 40, alignItems: 'center', justifyContent: 'center' },
  arrowRight: { right: 0 },
  arrowLeft: { left: 0 },
  emoji: { fontSize: typography.sizes.title, lineHeight: 48, paddingHorizontal: spacing.xs },
  meta: { fontSize: typography.sizes.text, marginTop: 3, marginHorizontal: spacing.xs },
  metaRight: { alignSelf: 'flex-end' },
  metaLeft: { alignSelf: 'flex-start' },
  unsent: { marginHorizontal: spacing.xs },
  // Under the bubbles, not under the face beside them.
  metaPastFace: { marginHorizontal: RUN_FACE + spacing.sm + spacing.xs },
});
