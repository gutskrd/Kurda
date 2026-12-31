import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { FlatList, ScrollView } from '../theme/Scroll';
import { showNotice } from '../theme/notice';
import { Text, type TextInput } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { Reveal } from '../theme/Reveal';
import {
  canModerateGroup,
  giftSenderName,
  isMessageMark,
  placeMessages,
  type GiftCard,
  type GiftTier,
  type GroupChatCleared,
  type GroupNotifications,
  type AnySticker,
  type ChatBackground,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { describeError, isMaintenance, notReached } from '../api/errors';
import { kept, useKept } from '../api/kept';
import type { ApiError, ApiResult } from '../api/types';
import { shownName } from '../social/format';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { Skeleton, SkeletonText, lineOf } from '../theme/Skeleton';
import { EmptyState } from '../theme/EmptyState';
import { useIsOnline } from '../net/useNetworkStatus';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { ActionPill, HeaderButton, HeaderMenu } from '../navigation/HeaderButton';
import { askFirst } from '../comments/askFirst';
import { GroupAvatar } from './GroupAvatar';
import { useFootBar } from '../navigation/footRoom';
import { ChatGround, FOOT_AT_REST } from '../chat/ground/ChatGround';
import { ChatGroundSheet, useGroundOffered } from '../chat/ground/ChatGroundSheet';
import { holdGround, readGround, useChatGround } from '../chat/ground/chatGrounds';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { MessageField } from '../chat/SendButton';
import { useI18n } from '../i18n/I18nContext';
import { useDayStart } from '../i18n/useClock';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { RUN_FACE } from '../chat/Bubble';
import { useArrivals } from '../chat/arrivals';
import { useInFront } from '../chat/inFront';
import { MessageReactions } from '../chat/MessageReactions';
import { MessageRow } from '../chat/MessageRow';
import { ReplyStrip } from '../chat/ReplyStrip';
import { quoteOf, useGone, useToQuoted } from '../chat/replying';
import { JumpToLatest, UnreadLine, firstUnreadOf, useAwayFromLatest, useUnseenBelow } from '../chat/ThreadParts';
import { TypingBubble } from '../chat/TypingBubble';
import { groupDetail, groupHistory, groupsUnread, markGroupRead, sendGroupTyping, sendToGroup, type GroupDetail, type GroupMessage } from './api';
import { useRoomEvents } from '../realtime/useRoomEvents';
import { useRealtime } from '../realtime/RealtimeProvider';
import { useTypingSignal, useTypingWatch } from '../chat/typing';
import { giftBatchCard, openGift as openGiftApi, sendThanks, withCard, type ChatMessage } from '../gifts/api';
import { useOpenChat } from '../chat/openChat';
import { useGiftEvents } from '../gifts/events';
import { useTellLatest } from '../messages/latest';
import { GiftPickerSheet, skippedText, type GiftFriend } from '../gifts/GiftPickerSheet';
import { canGiveGifts } from '../gifts/access';
import { isKnownAdult } from '../gifts/nudges';
import { GiftSendAnimation, sendCaption } from '../gifts/GiftSendAnimation';
import { GiftUnwrap, type UnwrapTarget } from '../gifts/GiftUnwrap';
import { useReport } from '../reports/ask';
import { SendErrorNotice } from '../reports/SendError';
import { MentionPeople, useMentioning } from '../social/MentionPeople';
import { SafetyNote } from '../chat/SafetyNote';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { restrictionOf } from '../reports/sendErrors';
import { ChatGameButton } from '../play/ChatGameButton';
import { appendOnce, mergeLatest, useCatchUp } from '../realtime/catchUp';
import { discardRecording } from '../recording/useMicRecorder';
import { useOutgoing, useSentByItself } from '../chat/outbox';
import { deliver, restoredDraft, type Said } from '../chat/sending';
import { ChatVoices, type VoiceMessage } from '../chat/voice/ChatVoices';
import { keepSent } from '../chat/voice/files';
import { VOICE_SENT, type VoiceTake } from '../chat/voice/send';
import { useVoiceTake } from '../chat/voice/useVoiceTake';
import { VoiceOver, useVoicePull } from '../chat/voice/VoiceRecording';
import { asRemoved, asUnsent, useMessageActions } from '../chat/reactions';
import { afterClear, clearedSince, clearedView, useClearChat, useClearedHere } from './clearing';
import { useGroupMute } from './muting';
import { ClearedLine, WelcomeCard } from './Welcome';
import { StandingCard, type Banned } from './Standing';
import { AddFriendsSheet } from './AddFriendsSheet';
import { Loading } from '../theme/Loading';
import { groupDraft, useChatDraft } from '../chat/drafts';
import { PageFoot } from '../theme/PageFoot';
import { GiftLoopRow, GiftLoopViewportProvider, useGiftLoopViewport } from '../gifts/loopStage';
import { BarSlot } from '../theme/BarField';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { useNewest } from '../theme/useNewest';
import { useOlderPages } from '../chat/olderPages';
import { useOfflineLine } from '../net/saysOffline';

const MAX_LEN = 2000;

type Message = Omit<GroupMessage, 'body'> & ChatMessage & {
  /** Sent from here and on its way, or not sent because the server was not reached (chat/sending.ts). */
  pending?: 'sending' | 'failed';
};

/** A refusal that means the reader is not in the group (any more): removed, banned, or never in it. */
const isOutside = (error: ApiError): boolean => error.code === 'NOT_A_MEMBER' || error.code === 'GROUP_BANNED';

/** The group's own page refused as not found: deleted, or private and the reader is neither in it nor banned from it. */
const isMissing = (error: ApiError): boolean => error.code === 'GROUP_NOT_FOUND' || error.status === 404;
const noMorePages = (count: number): boolean => count === 0;
const NO_MESSAGES: Message[] = [];

/** The ban a refusal tells of, when the group's page did not say. Null for any other refusal. */
function bannedFrom(error: ApiError): Banned | null {
  if (error.code !== 'GROUP_BANNED') return null;
  const until = (error.details as { until?: unknown } | undefined)?.until;
  return { kind: 'banned', until: typeof until === 'string' ? until : null, reason: null, request: { kind: 'can_ask' } };
}

/**
 * A group channel, drawn like the DM thread (both use chat/MessageRow.tsx) except that each run of a member's messages
 * has their name over it and their face at its foot; history pages backwards on `before`. A gift here is a card that is
 * nobody's in particular, swapped for each recipient's own card when it arrives on their channel (`gift_received`) and
 * fetched again when one is opened (`group_msg_gift_opened`), since it is drawn per viewer. Reactions, answers and unsending
 * work as in a DM (chat/reactions.ts, chat/replying.ts) and arrive over the room (`group_reaction`, `group_msg_deleted`). An empty chat welcomes
 * (Welcome.tsx). Someone removed or banned sees where they stand (Standing.tsx) instead of a raw error; anyone else is
 * told there is no such group.
 */
export function GroupThreadScreen({
  groupId,
  name: nameParam,
  openGift,
  addFriends = false,
  onExit,
  onOpenMembers,
  onLeft,
  onFindPeople,
}: {
  groupId: string;
  /** '' when the way in only knew the id; looked up. */
  name: string;
  openGift?: string;
  /** Open with the add-friends sheet up: the group was just made. */
  addFriends?: boolean;
  onExit: () => void;
  onOpenMembers: () => void;
  /** Left the group from a report's done screen. */
  onLeft: () => void;
  /** To where people are found, from the add-friends sheet of someone with no friends yet. */
  onFindPeople: () => void;
}): React.JSX.Element {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  // Mirrored in right-to-left languages, as a chat with one friend is.
  const dir = useDirection();
  const { bottom, behind } = useBarRoom(spacing.md);
  const footBar = useFootBar(behind);
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  // A held account reads the group as usual; the field waits until a person has checked the account.
  const accountHeld = useAccountHeld();
  const me = user?.id ?? '';
  const connected = useRef(true);
  useNewest(connected, useIsOnline());

  const [messages, setMessages] = useKept<Message[]>(`group:${groupId}:thread`, NO_MESSAGES);
  // The first message not read before the room opened, under a line; gone once the reader writes.
  const [unreadFrom, setUnreadFrom] = useState<string | null>(null);
  // Whether the reader may send their voice here: everybody in the group is somebody who may hear it.
  const [voices, setVoices] = useState(false);
  const [madeStickers, setMadeStickers] = useState(false);
  // What the room's listener (made once) reads: the messages held now.
  const held = useRef<Message[]>([]);
  useNewest(held, messages);
  // Messages sent from here that the server has not answered for yet, drawn after the ones it has.
  const { outgoing, begin, settle, echoed, keyOf, hold, resend, discard } = useOutgoing(me, groupDraft(groupId), messages.at(-1)?.createdAt);
  const thread = useMemo<Message[]>(
    () => [
      ...messages,
      ...outgoing.map(
        (m): Message => ({
          ...m,
          senderId: me,
          username: user?.username ?? '',
          avatarUrl: null,
          deleted: false,
          kind: m.sticker ? 'sticker' : m.voice ? 'voice' : 'text',
          gift: null,
          game: null,
          pending: m.failed ? 'failed' : 'sending',
        }),
      ),
    ],
    [messages, outgoing, me, user?.username],
  );
  // Newest first, for the inverted list; once per change to the thread, not per keystroke.
  const newestFirst = useMemo<Message[]>(() => [...thread].reverse(), [thread]);
  // Messages sent or received while the thread is open rise in (chat/arrivals.ts).
  const isArriving = useArrivals(newestFirst, me, keyOf);
  // Where each message sits: its day, its place in its run, whether it shows the time.
  const today = useDayStart();
  const places = useMemo(
    () => placeMessages(thread, new Date(today), { locale, today: t('chat.day.today'), yesterday: t('chat.day.yesterday'), earlier: t('chat.day.earlier') }),
    [thread, today, locale, t],
  );
  const list = useRef<FlatList<Message>>(null);
  // Which rows are in view, so only the gifts on screen play their loops.
  const viewport = useGiftLoopViewport();
  const { away, onScroll } = useAwayFromLatest();
  const unseen = useUnseenBelow(messages, away, me);
  const toLatest = useCallback(() => list.current?.scrollToOffset({ offset: 0, animated: !reduce }), [reduce]);
  // What is typed here stays here, unsent, until it is sent or cleared (chat/drafts.ts).
  const [draft, setDraft, replyTo, setReplyTo] = useChatDraft(me || null, groupDraft(groupId));
  const field = useRef<TextInput>(null);
  const [loading, setLoading] = useState(() => kept(`group:${groupId}:thread`) === undefined);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);
  const [dressing, setDressing] = useState(false);
  // The history could not be read at all: said, with the way to ask again, rather than passing for an empty group.
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [sendError, setSendError] = useState<ApiError | null>(null);
  const [name, setName] = useState(nameParam);
  // Null until the group is read: its menu waits rather than flash a report button at its owner.
  const [detail, setDetail] = useKept<GroupDetail | null>(`group:${groupId}`, null);
  const [cleared, setCleared] = useState<GroupChatCleared | null>(null);
  // A read or send refused because the reader is not in the group; `left` when they were in it as this screen showed
  // it.
  const [outside, setOutside] = useState<{ left: boolean; error: ApiError } | null>(null);
  // The group's page answered that there is no such group for this reader.
  const [missing, setMissing] = useState(false);
  // False once the server said the reader may not post here (muted, restricted); the greetings go.
  const [canPost, setCanPost] = useState(true);
  const [addingFriends, setAddingFriends] = useState(addFriends);
  // Asks for the history again, when the reader turns out to be back in the group.
  const [reloadKey, setReloadKey] = useState(0);
  const outsideNow = useRef(false);
  useNewest(outsideNow, outside !== null);
  const readOnce = useRef(false);
  const [friends, setFriends] = useState<GiftFriend[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [flying, setFlying] = useState<{ tier: GiftTier; item: { sku: string; assetUrl: string | null }; names: string[]; key: number } | null>(null);
  // A group gift that reached only some of them: who it did not reach, and why.
  const [giftNote, setGiftNote] = useState<string | null>(null);
  const [unwrapping, setUnwrapping] = useState<UnwrapTarget | null>(null);
  const report = useReport({ onLeftGroup: onLeft });
  const { typing, note, clear: clearTyping } = useTypingWatch();
  // A recipient's own card can arrive before the room's message does.
  const pendingCards = useRef(new Map<string, GiftCard>());
  // By id, as in the DM thread, so a second gift here from a banner unwraps too.
  const autoOpened = useRef<string | null>(null);
  useOpenChat({ kind: 'group', groupId });
  useTellLatest({ kind: 'group', groupId }, messages, me);

  /**
   * The group's name, picture, roster and the reader's standing, asked each time the thread comes into view (so a
   * rename shows at once) and when a refusal says the reader is out. On "not found" what was read before is kept, for
   * the name and picture.
   */
  const loadDetail = useCallback(() => {
    let active = true;
    void groupDetail(client, groupId).then((res) => {
      if (!active) return;
      if (!res.ok) {
        if (isMissing(res.error)) {
          setMissing(true);
          // Read as a member a moment ago, and now there is no such group for them: taken out, or the group is gone.
          if (readOnce.current) setOutside((was) => was ?? { left: true, error: res.error });
        }
        return;
      }
      setMissing(false);
      setDetail(res.data);
      setName(res.data.name);
      // A member again (added back, or a request approved) while the card stood in for the chat: the chat returns.
      if (res.data.myRole && outsideNow.current) {
        setOutside(null);
        setLoading(true);
        setReloadKey((k) => k + 1);
      }
    });
    return () => {
      active = false;
    };
  }, [client, groupId, setDetail]);
  useFocusEffect(loadDetail);

  /** Not in the group any more: the chat gives way to where the reader stands. */
  const goOutside = useCallback(
    (refusal: ApiError) => {
      setOutside({ left: readOnce.current, error: refusal });
      setMessages(NO_MESSAGES);
      loadDetail();
    },
    [loadDetail, setMessages],
  );

  // Older pages, read as the thread is scrolled back (chat/olderPages.ts); a reader no longer in the group is shown so.
  const { loadOlder, loadingOlder, olderFailed, exhausted, setExhausted } = useOlderPages({
    messages,
    setMessages,
    readBefore: useCallback((before: string) => groupHistory(client, groupId, before) as Promise<ApiResult<{ messages: Message[] }>>, [client, groupId]),
    isLastPage: noMorePages,
    refused: useCallback(
      (error: ApiError) => {
        if (!isOutside(error)) return false;
        goOutside(error);
        return true;
      },
      [goOutside],
    ),
  });

  // The message being answered, unless it was taken back meanwhile; and from an answer back to the message it quotes.
  const quoteGone = useGone(messages);
  const answering = replyTo && !quoteGone(replyTo.id) ? replyTo : null;
  const reply = useCallback(
    (message: Message) => {
      setReplyTo(quoteOf(message, message.displayName?.trim() || message.username));
      field.current?.focus();
    },
    [setReplyTo],
  );
  const farBack = useCallback((gone: boolean) => showNotice(t(gone ? 'chat.quote.gone' : 'chat.quote.far')), [t]);
  const { marked, toQuoted, onMissed } = useToQuoted({ list, shown: newestFirst, loadOlder, loadingOlder, olderFailed, exhausted, onFar: farBack });

  useEffect(() => {
    let active = true;
    // How many wait unread, asked with the history and before the room is marked read, to put the line over the first.
    const counted = groupsUnread(client).then((res) => (res.ok ? (res.data.unread.find((u) => u.groupId === groupId)?.unread ?? 0) : 0));
    void groupHistory(client, groupId).then(async (res) => {
      if (!active) return;
      setLoading(false);
      if (!res.ok) {
        if (isOutside(res.error)) goOutside(res.error);
        else setLoadError(res.error);
        return;
      }
      setLoadError(null);
      readOnce.current = true;
      holdGround({ chat: 'group', id: groupId }, res.data.background);
      setVoices(res.data.voices === true);
      setMadeStickers(res.data.madeStickers === true);
      setCleared(res.data.cleared ?? null);
      setMessages(res.data.messages as Message[]);
      const unread = await counted;
      if (!active) return;
      setUnreadFrom(firstUnreadOf(res.data.messages, me, unread));
      void markGroupRead(client, groupId);
    });
    return () => {
      active = false;
    };
  }, [client, groupId, me, t, goOutside, reloadKey, setMessages]);

  // What was said while the connection was away, and the card of a game started from here.
  const catchUp = useCallback(() => {
    void groupHistory(client, groupId).then((res) => {
      if (!res.ok) {
        if (isOutside(res.error)) goOutside(res.error);
        return;
      }
      // Cleared while away: what is held from before it goes too.
      const since = clearedSince(res.data.cleared);
      holdGround({ chat: 'group', id: groupId }, res.data.background);
      setVoices(res.data.voices === true);
      setMadeStickers(res.data.madeStickers === true);
      setCleared(res.data.cleared ?? null);
      setMessages((prev) => mergeLatest(afterClear(prev, since), res.data.messages as Message[]));
      void markGroupRead(client, groupId);
    });
  }, [client, groupId, setMessages, goOutside]);
  useCatchUp(catchUp);
  useSentByItself(
    groupDraft(groupId),
    useCallback((copy) => (copy ? setMessages((prev) => appendOnce(prev, copy as Message)) : catchUp()), [setMessages, catchUp]),
  );

  /** A clear made on this phone (here or on the group's page): what is held from before it goes at once. */
  const applyCleared = useCallback((next: GroupChatCleared) => {
    setCleared(next);
    setMessages((prev) => afterClear(prev, clearedSince(next)));
    // Nothing older is left to page back to.
    setExhausted(true);
  }, [setExhausted, setMessages]);
  useClearedHere(groupId, applyCleared);
  const clearChat = useClearChat(groupId, detail?.memberCount ?? 0, setError);
  const mutedHere = useCallback((notifications: GroupNotifications) => setDetail((d) => (d ? { ...d, notifications } : d)), [setDetail]);
  const muting = useGroupMute(groupId, detail?.notifications, mutedHere, setError);

  /**
   * Who here can be given a gift: your friends among the members. Asked when the picker opens, since most visits give
   * nothing.
   */
  const loadFriends = useCallback(async () => {
    const [roster, mine] = await Promise.all([
      groupDetail(client, groupId),
      client.get<{ friends: Array<{ userId: string; username: string; displayName?: string | null; avatarUrl?: string | null }> }>(
        '/friends?limit=500',
      ),
    ]);
    if (roster.ok && !nameParam) setName(roster.data.name);
    const members = new Set(roster.ok ? roster.data.members.map((m) => m.userId) : []);
    setFriends(
      mine.ok
        ? mine.data.friends
            .filter((f) => members.has(f.userId) && f.userId !== me)
            .map((f) => ({ userId: f.userId, name: f.displayName || f.username, avatarUrl: f.avatarUrl ?? null }))
        : [],
    );
  }, [client, groupId, me, nameParam]);

  /**
   * The room's live events. Our own send shows at once as on its way (chat/sending.ts) and takes the server's copy from
   * whichever arrives first, the send's answer or the room's echo; the other is dropped by id.
   */
  // Reactions and unsending, shown at once and settled by the server; a refusal is handled as a refused send is
  // (`refusedSend`, below, reached through a ref since it is made after the room's listener).
  const refusedAction = useRef<(error: ApiError) => void>(() => undefined);
  const actions = useMessageActions<Message>({
    setMessages,
    reactPath: useCallback((id: string) => `/groups/${groupId}/chat/${id}/reaction`, [groupId]),
    unsendPath: useCallback((id: string) => `/groups/${groupId}/chat/${id}`, [groupId]),
    onRefused: useCallback((error: ApiError) => refusedAction.current(error), []),
  });

  const inFront = useInFront();
  useRoomEvents(
    `group:${groupId}`,
    useCallback(
      (ev) => {
        if (ev.groupId !== groupId) return;
        if (ev.type === 'group_msg') {
          const message = ev.message as Message | undefined;
          if (!message?.id) return;
          const own = message.gift ? pendingCards.current.get(message.gift.batchId) : undefined;
          const shown = own ? { ...message, gift: own } : message;
          // Our own words echoed by the room before the send was answered: the copy drawn as on its way gives them its
          // place.
          if (message.senderId === me && (message.body || message.sticker || message.voice) && !held.current.some((m) => m.id === message.id)) echoed(message, message.id);
          setMessages((prev) => (prev.some((m) => m.id === shown.id) ? prev : [...prev, shown]));
          clearTyping(shownName(message));
          // Someone else's words, heard while this room is in front; our own echo is not.
          if (message.senderId !== me && inFront.current) playSound('message-received');
          // It is on screen, so it counts as read.
          void markGroupRead(client, groupId);
          return;
        }
        // Unsent by its writer, or removed by a moderator: it keeps its place, saying which.
        if (ev.type === 'group_msg_deleted' && typeof ev.id === 'string') {
          const id = ev.id;
          const gone = ev.unsent === true ? asUnsent : asRemoved;
          setMessages((prev) => prev.map((m) => (m.id === id ? gone(m) : m)));
          return;
        }
        // Someone banned with their messages: each keeps its place, emptied, as a removed one does.
        if (ev.type === 'group_msgs_deleted' && typeof ev.senderId === 'string') {
          const sender = ev.senderId;
          setMessages((prev) => prev.map((m) => (m.senderId === sender ? asRemoved(m) : m)));
          return;
        }
        // A reaction put on, swapped or taken off, by anyone here (the reader's own from another device, or its echo).
        if (ev.type === 'group_reaction' && typeof ev.messageId === 'string' && typeof ev.userId === 'string') {
          const now = isMessageMark(ev.emoji) ? ev.emoji : null;
          const was = isMessageMark(ev.was) ? ev.was : null;
          const face = typeof ev.face === 'string' ? ev.face : null;
          const faceId = typeof ev.faceId === 'string' ? ev.faceId : null;
          actions.live(ev.messageId, { was, now, userId: ev.userId, face, faceId });
          return;
        }
        // An admin cleared the chat for everyone: gone from this view at once, and the line says who.
        if (ev.type === 'group_chat_cleared' && typeof ev.at === 'string') {
          const at = ev.at;
          const by = typeof ev.by === 'string' ? ev.by : null;
          setCleared((prev) => ({ forEveryone: { at, by }, forMe: prev?.forMe ?? null }));
          setMessages((prev) => afterClear(prev, at));
          setExhausted(true);
          return;
        }
        // A gift here was opened: each member's card is their own, so fetch it again.
        if (ev.type === 'group_msg_gift_opened' && typeof ev.batchId === 'string') {
          void giftBatchCard(client, ev.batchId).then((res) => res.ok && setMessages((prev) => withCard(prev, res.data.card)));
          return;
        }
        if (ev.type === 'group_background') {
          void readGround(client, { chat: 'group', id: groupId });
          return;
        }
        // The room includes us, so our own typing pings come back; ignore those.
        if (ev.type === 'group_typing' && typeof ev.username === 'string' && ev.userId !== me) {
          note(shownName({ username: ev.username, displayName: typeof ev.displayName === 'string' ? ev.displayName : null }));
        }
      },
      [groupId, me, echoed, setMessages, clearTyping, inFront, client, actions, setExhausted, note],
    ),
  );

  // Your own card for a gift posted here (the room's names nobody as "me").
  useGiftEvents((ev) => {
    if (ev.type !== 'gift_received' || ev.chat.kind !== 'group' || ev.chat.groupId !== groupId) return;
    pendingCards.current.set(ev.batchId, ev.card);
    setMessages((prev) => withCard(prev, ev.card));
  });

  const startUnwrap = useCallback(
    (giftId: string) => {
      const message = messages.find((m) => m.gift?.myGiftId === giftId);
      if (message?.gift) {
        setUnwrapping({ giftId, card: message.gift, fromName: giftSenderName(message.gift.from) ?? '' });
        return;
      }
      void openGiftApi(client, giftId).then((res) => {
        if (res.ok) setUnwrapping({ giftId, card: res.data.card, fromName: giftSenderName(res.data.card.from) ?? '' });
        // A gift that cannot be opened now says so, rather than the tap doing nothing.
        else if (!isMaintenance(res.error)) showNotice(describeError(res.error, t));
      });
    },
    [client, messages, t],
  );

  useEffect(() => {
    if (!openGift || loading || autoOpened.current === openGift) return;
    autoOpened.current = openGift;
    startUnwrap(openGift);
  }, [openGift, loading, startUnwrap]);

  const realtime = useRealtime();
  const signalTyping = useTypingSignal(
    useCallback(() => void sendGroupTyping(client, groupId, realtime), [client, groupId, realtime]),
  );
  const onType = (text: string): void => {
    setDraft(text);
    setSendError(null);
    setGiftNote(null);
    signalTyping();
  };
  const naming = useMentioning(draft, onType, { group: groupId });

  /**
   * Send words into the room: null when they went, or when the server was not reached and they wait in the thread as
   * not sent; else the refusal. `again` is a not-sent message being tried again.
   */
  const post = useCallback(
    async (said: Said, again?: string): Promise<ApiError | null> => {
      // In the thread at once as on its way; the server's copy takes its place, or it is taken out.
      const sending = again ?? begin(said);
      setUnreadFrom(null);
      const res = await deliver(client, said, (saying) => sendToGroup(client, groupId, saying));
      if (!res.ok && notReached(res.error)) {
        hold(sending);
        // Without a connection it only waits its turn, and nothing went wrong.
        if (connected.current) haptic('error');
        return null;
      }
      settle(sending, res.ok ? res.data.id : undefined);
      // An earlier try had sent it, and only its answer was lost.
      if (!res.ok && res.error.code === VOICE_SENT) {
        catchUp();
        return null;
      }
      if (!res.ok) return res.error;
      playSound('message-sent');
      // Once: the room may have echoed it already.
      setMessages((prev) => appendOnce(prev, res.data as Message));
      if (said.voice) void keepSent(said.voice.uri, res.data.id);
      return null;
    },
    [begin, client, groupId, settle, setMessages, hold, catchUp],
  );

  /** A one-tap thanks for a gift: its own line in the room, and the card offers no second one. */
  const thank = useCallback(
    async (card: GiftCard): Promise<ApiError | null> => {
      const res = await sendThanks(client, { groupId }, t('gift.thanksMessage'), card);
      if (!res.ok) return res.error;
      playSound('message-sent');
      setMessages((prev) => appendOnce(withCard(prev, { ...card, myThanked: true }), res.data as Message));
      return null;
    },
    [client, groupId, setMessages, t],
  );

  /**
   * A message the server would not take: out of the group, the standing card; a limit on the account, what and until
   * when with the way to Account standing (and no more greetings); anything else as usual.
   */
  const refusedSend = useCallback(
    (refused: ApiError) => {
      if (isOutside(refused)) {
        goOutside(refused);
        return;
      }
      if (restrictionOf(refused)) {
        setSendError(refused);
        setCanPost(false);
      } else setError(describeError(refused, t));
    },
    [goOutside, t],
  );
  useNewest(refusedAction, (error) => {
    haptic('error');
    refusedSend(error);
  });

  const send = useCallback(async () => {
    const body = draft.trim();
    if (!body || !(await askFirst(body, t))) return;
    setDraft('');
    setReplyTo(null);
    setError(null);
    setSendError(null);
    haptic('tap');
    // Sending scrolls back down to the newest message.
    toLatest();
    const refused = await post({ body, replyTo: answering });
    if (!refused) return;
    haptic('error');
    // The draft comes back when the message did not go, before anything typed since, so nothing is lost.
    setDraft((now) => restoredDraft(body, now));
    setReplyTo((now) => now ?? answering);
    refusedSend(refused);
  }, [draft, answering, post, refusedSend, toLatest, setDraft, setReplyTo, t]);

  const sendVoice = useRef<(voice: VoiceTake) => void>(() => undefined);
  const recorder = useVoiceTake((voice) => sendVoice.current(voice));
  const pull = useVoicePull();
  const voiceField = useMemo(() => ({ desk: recorder, pull }), [recorder, pull]);
  const { putBack: waitAgain } = recorder;

  /** Try again: the not-sent message goes once more; refused this time, its words come back as a fresh send's do. */
  const retry = useCallback(
    async (id: string) => {
      const said = resend(id);
      if (!said) return;
      setError(null);
      setSendError(null);
      const refused = await post(said, id);
      if (!refused) return;
      haptic('error');
      if (said.body) setDraft((now) => restoredDraft(said.body, now));
      if (said.voice) waitAgain(said.voice);
      setReplyTo((now) => now ?? said.replyTo ?? null);
      refusedSend(refused);
    },
    [post, resend, refusedSend, setDraft, setReplyTo, waitAgain],
  );

  /** Cancel: the not-sent message leaves the thread, its words back in the field unless something is typed there. */
  const cancel = useCallback(
    (id: string) => {
      const said = discard(id);
      void discardRecording(said?.voice?.uri);
      if (!said?.body) return;
      setDraft((now) => now || said.body);
      setReplyTo((now) => now ?? said.replyTo ?? null);
    },
    [discard, setDraft, setReplyTo],
  );

  const role = detail?.myRole ?? null;
  const member = role !== null && !outside && !missing;
  // Its owner cannot leave a group, so it is not offered after a report.
  const leavable = useMemo(() => (member && role !== 'owner' ? { groupId, name } : null), [member, role, groupId, name]);

  // The same handlers for every row, each given its message, so a row is drawn again only when its message changes.
  const retryOne = useCallback((id: string) => void retry(id), [retry]);
  const reportMessage = useCallback(
    (message: Message) =>
      report({
        target: { type: 'group_message', messageId: message.id },
        blockable: message.senderId && message.senderId !== me ? { userId: message.senderId, name: message.username ?? null } : null,
        leavable,
      }),
    [report, me, leavable],
  );

  /** Sent as it is with one tap: a sticker, a recording, or a greeting from the welcome. */
  const sendAtOnce = useCallback(
    async (said: Said) => {
      setError(null);
      setSendError(null);
      haptic('tap');
      toLatest();
      const refused = await post(said);
      if (!refused) return;
      haptic('error');
      refusedSend(refused);
      if (!said.voice) return;
      waitAgain(said.voice);
      setReplyTo((now) => now ?? said.replyTo ?? null);
    },
    [post, refusedSend, toLatest, waitAgain, setReplyTo],
  );
  const greet = useCallback((greeting: string) => sendAtOnce({ body: greeting }), [sendAtOnce]);
  const sendPiece = useCallback(
    (piece: { sticker: AnySticker } | { voice: VoiceTake }) => {
      setReplyTo(null);
      void sendAtOnce({ body: null, ...piece, replyTo: answering });
    },
    [sendAtOnce, answering, setReplyTo],
  );
  useEffect(() => {
    sendVoice.current = (voice) => sendPiece({ voice });
  }, [sendPiece]);
  const sendSticker = useCallback((sticker: AnySticker) => sendPiece({ sticker }), [sendPiece]);
  const voicePath = useCallback((id: string) => `/groups/${groupId}/chat/${id}/voice`, [groupId]);
  /** Asking for a voice again that no longer plays: an answer to it, with words for it unless some are there. */
  const askAgain = useCallback(
    ({ id }: VoiceMessage) => {
      const message = thread.find((m) => m.id === id);
      if (!message) return;
      reply(message);
      setDraft((now) => now || t('chat.voice.askWords'));
    },
    [thread, reply, setDraft, t],
  );
  const reactorsPath = useCallback((id: string) => `/groups/${groupId}/chat/${id}/reactions`, [groupId]);

  /** The friend a gift is being sent back to, chosen already when the sheet opens. */
  const [backTo, setBackTo] = useState<string[] | undefined>(undefined);
  const openPicker = (to?: string): void => {
    setBackTo(to ? [to] : undefined);
    setPicking(true);
    if (friends === null) void loadFriends();
  };

  /**
   * The ⋯ in the header, a member's: mute the group's notifications or turn them back on, report the group (not its
   * owner), and clear the chat (for everyone: owner and admins).
   */
  const here = { chat: 'group' as const, id: groupId, name, avatarUrl: detail?.photoUrl ?? null };
  const ground = useChatGround(here);
  const reportGround = ({ id, by }: ChatBackground): void => report({ target: { type: 'chat_background', backgroundId: id }, name: by.name, blockable: { userId: by.id, name: by.name } });
  const offersGround = useGroundOffered(ground);
  const footGround = ground ? { backgroundColor: colors.background } : null;
  const menu = member
    ? [
        ...(offersGround ? [{ label: t('chat.ground'), symbol: 'photo', onPress: () => setDressing(true) }] : []),
        ...(muting ? [muting] : []),
        ...(role !== 'owner' ? [{ label: t('groups.report'), symbol: 'flag', onPress: () => report({ target: { type: 'group', groupId }, name, leavable }) }] : []),
        { label: t('groups.clear.forMe'), symbol: 'trash', destructive: true, onPress: () => clearChat('me') },
        ...(canModerateGroup(role) ? [{ label: t('groups.clear.forEveryone'), symbol: 'trash', destructive: true, onPress: () => clearChat('everyone') }] : []),
      ]
    : [];
  const view = clearedView(cleared);
  const group = { id: groupId, name, photoUrl: detail?.photoUrl ?? null };
  // Out of the group: banned, as its page says (or, until it answers, the refusal alone).
  const banned: Banned | null = !outside || missing ? null : detail?.standing?.kind === 'banned' ? detail.standing : bannedFrom(outside.error);
  // There is no such group for this reader, and they were not in it a moment ago.
  const notFound = missing && !outside?.left;
  // The owner or an admin with nobody else in the group yet: the welcome offers to bring people in.
  const staff = member && canModerateGroup(role);
  // Reacting and answering are posting in a small way.
  const writes = canPost && !outside && !missing && !accountHeld;
  const lonely = staff && detail !== null && detail.memberCount <= 1;

  return (
    <GradientBackground>
      <View style={styles.screen}>
        <ScreenHeader
          title={notFound ? t('groups.missing.title') : name}
          titleAvatar={notFound ? undefined : <GroupAvatar name={name} size={30} photoUrl={group.photoUrl} />}
          // The group's page is its members': out of it, the name is only a name.
          onTitlePress={member ? onOpenMembers : undefined}
          titleHint={member ? t('groups.info') : undefined}
          onBack={onExit}
          hairline
          right={
            // The group's people and its menu share one pill; either alone is the shape by itself.
            member && menu.length > 0 ? (
              <ActionPill>
                <HeaderButton icon="people" label={t('groups.info')} onPress={onOpenMembers} />
                <HeaderMenu label={t('groups.chatOptions')} title={name} actions={menu} cancel={t('common.cancel')} />
              </ActionPill>
            ) : member ? (
              <HeaderButton icon="people" label={t('groups.info')} onPress={onOpenMembers} />
            ) : menu.length > 0 ? (
              <HeaderMenu label={t('groups.chatOptions')} title={name} actions={menu} cancel={t('common.cancel')} />
            ) : undefined
          }
        />
        <ChatGround ground={ground} foot={bottom + FOOT_AT_REST}>
          {member ? <SafetyNote kind="group" /> : null}
          <KeyboardFollow newestBelow={thread.length > 0} behind={behind}>
            {loading ? (
              <ClubThreadSkeleton />
            ) : notFound ? (
              <ScrollView contentContainerStyle={styles.centred}>
                <EmptyState scene="gone" title={t('groups.missing.title')} body={t('groups.missing.body')} action={{ label: t('groups.missing.back'), onPress: onExit }} />
              </ScrollView>
            ) : outside ? (
              <ScrollView contentContainerStyle={styles.centred}>
                {banned || missing ? (
                  <StandingCard
                    group={group}
                    banned={banned}
                    left={outside.left}
                    onStanding={(next) => setDetail((d) => (d ? { ...d, standing: next } : d))}
                    onReload={loadDetail}
                  />
                ) : (
                  <Loading />
                )}
              </ScrollView>
            ) : loadError && messages.length === 0 ? (
              <ScrollView contentContainerStyle={styles.centred}>
                <ErrorRetry
                  message={describeError(loadError, t)}
                  onRetry={() => {
                    setLoading(true);
                    setReloadKey((k) => k + 1);
                  }}
                />
              </ScrollView>
            ) : thread.length === 0 ? (
              <ScrollView contentContainerStyle={styles.welcome}>
                {view.kind === 'everyone' ? <ClearedLine by={view.by} at={view.at} me={user?.username ?? ''} /> : null}
                <View style={styles.centred}>
                  <WelcomeCard
                    group={group}
                    view={view}
                    canGreet={canPost}
                    onGreet={(greeting) => void greet(greeting)}
                    onAddFriends={lonely ? () => setAddingFriends(true) : undefined}
                  />
                </View>
              </ScrollView>
            ) : (
              <ChatVoices thread={thread} pathOf={voicePath} onAsk={writes ? askAgain : undefined}>
                <GiftLoopViewportProvider viewport={viewport}>
                  <View style={styles.flex}>
                    <FlatList
                      ref={list}
                      data={newestFirst}
                      inverted
                      keyboardDismissMode="interactive"
                      keyExtractor={(m) => keyOf(m.id)}
                      viewabilityConfigCallbackPairs={viewport.pairs}
                      contentContainerStyle={styles.list}
                      onScroll={onScroll}
                      onScrollToIndexFailed={onMissed}
                      scrollEventThrottle={64}
                      onEndReached={() => void loadOlder()}
                      onEndReachedThreshold={0.4}
                      // Under the newest message, where theirs is about to land (an inverted list's head is its foot).
                      ListHeaderComponent={<TypingBubble newest={newestFirst[0]?.id} names={typing} named />}
                      // The top of the history: older messages on their way, or above everything held, who cleared the chat.
                      ListFooterComponent={
                        loadingOlder || olderFailed ? (
                          <PageFoot state={loadingOlder ? 'loading' : 'failed'} onRetry={() => void loadOlder(true)} />
                        ) : view.kind === 'everyone' ? (
                          <ClearedLine by={view.by} at={view.at} me={user?.username ?? ''} />
                        ) : null
                      }
                      renderItem={({ item }) => (
                        <GiftLoopRow id={keyOf(item.id)}>
                          {/* One view, so the line stays above its message: an inverted list lays a cell’s children out bottom first. */}
                          <View>
                            {item.id === unreadFrom ? <UnreadLine /> : null}
                            <MessageRow
                              message={item}
                              mine={item.senderId === me}
                              place={places.get(item.id) ?? LONE}
                              named
                              senderName={item.displayName?.trim() || item.username}
                              onOpenGift={startUnwrap}
                              onReport={reportMessage}
                              onPick={writes ? actions.pick : undefined}
                              onFaceGone={actions.faceGone}
                              onReactors={actions.ask}
                              onReply={writes ? reply : undefined}
                              onQuote={toQuoted}
                              quoteGone={item.replyTo ? quoteGone(item.replyTo.id) : false}
                              marked={item.id === marked}
                              // Unsending your own stays open to any member.
                              onUnsend={item.senderId === me && !outside && !missing ? actions.unsend : undefined}
                              onRetry={retryOne}
                              onDiscard={cancel}
                              arriving={isArriving(keyOf(item.id))}
                            />
                          </View>
                        </GiftLoopRow>
                      )}
                    />
                    {away ? <JumpToLatest unseen={unseen} onPress={toLatest} /> : null}
                  </View>
                </GiftLoopViewportProvider>
              </ChatVoices>
            )}

            {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
            {giftNote ? (
              <Text style={[styles.giftNote, footGround, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
                {giftNote}
              </Text>
            ) : null}
            <SendErrorNotice error={sendError} onDismiss={() => setSendError(null)} heldShownBeside />

            {/* Out of the group there is nothing to send: the card says where they stand. */}
            {outside || missing ? null : accountHeld ? (
              <View onLayout={footBar} style={[styles.heldRow, footGround, { paddingBottom: bottom, borderTopColor: colors.separator }]}>
                <HeldNotice />
              </View>
            ) : (
              <View onLayout={footBar} style={[styles.foot, footGround, { paddingBottom: bottom, borderTopColor: colors.separator }]}>
                <Reveal open={answering !== null}>{answering ? <ReplyStrip key={answering.id} quote={answering} onClose={() => setReplyTo(null)} /> : null}</Reveal>
                <MentionPeople of={naming} />
                <VoiceOver desk={recorder} pull={pull}>
                  <View style={[styles.inputRow, { flexDirection: dir.row }]}>
                    <BarSlot style={styles.beside}>
                      {canGiveGifts(user) ? (
                        <Pressable
                          onPress={() => openPicker()}
                          accessibilityRole="button"
                          accessibilityLabel={t('gift.button')}
                          style={({ pressed }) => [styles.giftBtn, pressed && { backgroundColor: colors.controlTrack }]}
                        >
                          <Icon name="gift" size={22} color={colors.textPrimary} />
                        </Pressable>
                      ) : null}
                      <ChatGameButton target={{ kind: 'group', groupId }} />
                    </BarSlot>
                    <MessageField
                      ref={field}
                      value={draft}
                      onChangeText={onType}
                      naming={naming.field}
                      onSend={() => void send()}
                      onSticker={sendSticker}
                      madeStickers={madeStickers}
                      voice={voices ? voiceField : undefined}
                      maxLength={MAX_LEN}
                    />
                  </View>
                </VoiceOver>
              </View>
            )}
          </KeyboardFollow>
        </ChatGround>
      </View>
      <ChatGroundSheet visible={dressing} onClose={() => setDressing(false)} chat={here} ground={ground} onReport={reportGround} />

      <MessageReactions actions={actions} path={reactorsPath} seenBy={t(user?.knownAdult ? 'chat.face.group' : 'chat.face.groupFriends')} />

      {flying ? (
        <GiftSendAnimation
          key={flying.key}
          tier={flying.tier}
          item={flying.item}
          caption={sendCaption(flying.names, t, locale)}
          onDone={() => setFlying(null)}
        />
      ) : null}

      <GiftPickerSheet
        visible={picking}
        chat={{ kind: 'group', groupId }}
        friends={friends}
        initialChosen={backTo}
        onClose={() => setPicking(false)}
        onSent={(result, item, to) => {
          setPicking(false);
          const sent = result.message as Message | null;
          if (sent) setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
          setFlying({ tier: item.tier, item, names: to.map((f) => f.name), key: Date.now() });
          setGiftNote(result.skipped.length > 0 ? skippedText(result.skipped, friends ?? [], t) : null);
        }}
      />

      {unwrapping ? (
        <GiftUnwrap
          target={unwrapping}
          onClose={() => setUnwrapping(null)}
          onOpened={(card) => setMessages((prev) => withCard(prev, card))}
          onThanks={thank}
          // to whoever sent it, if they are a friend here (the sheet checks), the bag first; a known adult only, as a prompt to spend
          onSendBack={canGiveGifts(user) && isKnownAdult(user) && unwrapping.card.from ? () => openPicker(unwrapping.card.from!.userId) : undefined}
        />
      ) : null}

      {staff && detail ? (
        <AddFriendsSheet
          visible={addingFriends}
          groupId={groupId}
          memberIds={detail.members.map((m) => m.userId)}
          onClose={() => {
            setAddingFriends(false);
            loadDetail();
          }}
          onFindPeople={() => {
            setAddingFriends(false);
            onFindPeople();
          }}
        />
      ) : null}
    </GradientBackground>
  );
}

/** The thread while it loads, in the shapes it is about to draw. */
function ClubThreadSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const mirrored = dir.row === 'row-reverse';
  const shape: Array<[boolean, number]> = [
    [false, 0.56],
    [false, 0.42],
    [true, 0.5],
    [false, 0.66],
    [true, 0.38],
  ];
  return (
    <View style={[styles.flex, styles.list, styles.skeletonThread]} accessibilityLabel={t('common.loading')}>
      {shape.map(([mine, share], i) => (
        <View key={i} style={[styles.skeletonRow, { flexDirection: dir.row, width: `${Math.round(share * 100)}%` }, mine !== mirrored ? styles.rowEnd : styles.rowStart]}>
          {!mine ? <Skeleton width={RUN_FACE} height={RUN_FACE} radius={radii.pill} /> : null}
          <View style={[styles.skeletonMain, styles.flex]}>
            {!mine ? <SkeletonText size={typography.sizes.text} width={56} style={[styles.senderSkeleton, { alignItems: mirrored ? 'flex-end' : 'flex-start' }]} /> : null}
            <Skeleton height={18 + lineOf(typography.sizes.text)} radius={radii.lg} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** A message the thread has not placed yet (it arrived between two draws): a bubble on its own. */
const LONE = { day: null, first: true, last: true, timed: false } as const;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  skeletonThread: { justifyContent: 'flex-end', overflow: 'hidden', gap: spacing.sm },
  skeletonRow: { alignItems: 'flex-end', gap: spacing.sm, maxWidth: '86%' },
  skeletonMain: { flexShrink: 1 },
  senderSkeleton: { marginBottom: 2, marginHorizontal: spacing.xs },
  screen: { flex: 1 },
  // The runs keep their own distance (chat/MessageRow.tsx); the tails reach a little into the margin.
  list: { paddingHorizontal: spacing.ms, paddingVertical: spacing.md },
  rowEnd: { alignSelf: 'flex-end' },
  rowStart: { alignSelf: 'flex-start' },
  // A card in the middle of what the chat would fill.
  centred: { flexGrow: 1, justifyContent: 'center', padding: spacing.md },
  welcome: { flexGrow: 1, paddingTop: spacing.sm },
  error: { textAlign: 'center', fontSize: typography.sizes.text, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  giftNote: { textAlign: 'center', fontSize: typography.sizes.text, lineHeight: 21, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  inputRow: {
    flexDirection: 'row',
    // The buttons stay by the last line as a long message grows the field upwards.
    alignItems: 'flex-end',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
  },
  beside: { gap: spacing.xs },
  foot: { borderTopWidth: StyleSheet.hairlineWidth },
  // In place of the composer for a held account: the notice where the field was, over the same divider.
  heldRow: { paddingHorizontal: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  // A plain glyph beside the field, as the tools by a message field are; the touch target is still 44pt.
  giftBtn: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
