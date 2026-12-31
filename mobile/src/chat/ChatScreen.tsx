import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Alert } from '../theme/Alert';
import { Pressable } from '../theme/Pressable';
import { aboutPost, giftSenderName, placeMessages, postLinkOf, writeKurdishTo, type AnySticker, type ChatBackground, type GiftCard, type GiftTier, type KurdishSign, type PostLink } from '@kurda/shared';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../auth/AuthContext';
import { useIsOnline } from '../net/useNetworkStatus';
import type { RootNavigation } from '../navigation/rootStack';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { isGone, kept, useKept } from '../api/kept';
import { useTellLatest } from '../messages/latest';
import { KEPT_CHATS, type DirectConversation } from '../messages/list';
import type { ApiError } from '../api/types';
import { describeError, isMaintenance, notReached } from '../api/errors';
import { FlatList, ScrollView } from '../theme/Scroll';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Reveal } from '../theme/Reveal';
import { showNotice } from '../theme/notice';
import type { TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { Skeleton, lineOf } from '../theme/Skeleton';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { HeaderMenu } from '../navigation/HeaderButton';
import type { SheetAction } from '../theme/actionSheet';
import { useBlock } from '../social/blocks';
import { useBarRoom } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { MessageField } from './SendButton';
import { Avatar } from '../profile/Avatar';
import { useChatSocket } from './useChatSocket';
import { useInFront } from './inFront';
import { useRealtime } from '../realtime/RealtimeProvider';
import { useI18n } from '../i18n/I18nContext';
import { useDayStart } from '../i18n/useClock';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { DmWelcome } from './DmWelcome';
import { useArrivals } from './arrivals';
import { MessageReactions } from './MessageReactions';
import { MessageRow, type RowMessage } from './MessageRow';
import { PostStrip, ReplyStrip } from './ReplyStrip';
import { quoteOf, useGone, useToQuoted } from './replying';
import { JumpToLatest, UnreadLine, firstUnreadDm, useAwayFromLatest, useUnseenBelow } from './ThreadParts';
import { TypingBubble } from './TypingBubble';
import { useTypingSignal, useTypingWatch } from './typing';
import { giftBatchCard, openGift as openGiftApi, sendThanks, withCard, type ChatMessage } from '../gifts/api';
import { useGiftEvents } from '../gifts/events';
import { useOpenChat } from './openChat';
import { GiftPickerSheet } from '../gifts/GiftPickerSheet';
import { canGiveGifts } from '../gifts/access';
import { isKnownAdult } from '../gifts/nudges';
import { GiftSendAnimation, sendCaption } from '../gifts/GiftSendAnimation';
import { GiftUnwrap, type UnwrapTarget } from '../gifts/GiftUnwrap';
import { useReport } from '../reports/ask';
import { MentionPeople, useMentioning } from '../social/MentionPeople';
import { SendErrorNotice } from '../reports/SendError';
import { SafetyNote } from './SafetyNote';
import { HeldNotice, useAccountHeld } from '../reports/HeldNotice';
import { restrictionOf } from '../reports/sendErrors';
import { useMessageActions } from './reactions';
import { ChatGameButton } from '../play/ChatGameButton';
import { appendOnce, mergeLatest, useCatchUp } from '../realtime/catchUp';
import { discardRecording } from '../recording/useMicRecorder';
import { useOutgoing, useSentByItself } from './outbox';
import { deliver, restoredDraft, type Said } from './sending';
import { ChatVoices, type VoiceMessage } from './voice/ChatVoices';
import { keepSent } from './voice/files';
import { VOICE_SENT, type VoiceTake } from './voice/send';
import { useVoiceTake } from './voice/useVoiceTake';
import { VoiceOver, useVoicePull } from './voice/VoiceRecording';
import { dmDraft, useChatDraft } from './drafts';
import { GiftLoopRow, GiftLoopViewportProvider, useGiftLoopViewport } from '../gifts/loopStage';
import { BarSlot } from '../theme/BarField';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { useFootBar } from '../navigation/footRoom';
import { ChatGround, FOOT_AT_REST } from './ground/ChatGround';
import { ChatGroundSheet, useGroundOffered } from './ground/ChatGroundSheet';
import { holdGround, readGround, useChatGround } from './ground/chatGrounds';
import { PageFoot } from '../theme/PageFoot';
import { duration } from '../theme/motion';
import { useNewest } from '../theme/useNewest';
import { linkUrl } from '../feed/api';
import { useOlderPages } from './olderPages';
import { openPerson } from '../social/openPerson';

const MAX_LEN = 2000;
/** The first page of a chat, which brings its background and whether stickers people made may be sent in it. */
type FirstPage = { messages: ChatMessage[]; background?: ChatBackground | null; madeStickers?: boolean };

/** The messages the server sends a page (api/src/chat/routes.ts); a shorter page reaches the conversation's start. */
const HISTORY_PAGE = 30;
const lastHistoryPage = (count: number): boolean => count < HISTORY_PAGE;
/** The face beside the name in the header: big enough to know them by, small enough for a bar. */
const HEADER_FACE = 28;

/** Who the chat is with, as the conversation list or their profile has them. */
interface Other {
  avatarUrl: string | null;
  online: boolean;
  displayName: string | null;
  /** "Kurdish and you", sent between friends */
  kurdishSign: KurdishSign | null;
}

const asOther = (o: Partial<Other> | undefined): Other | null =>
  o ? { avatarUrl: o.avatarUrl ?? null, online: o.online === true, displayName: o.displayName ?? null, kurdishSign: o.kurdishSign ?? null } : null;
const NO_MESSAGES: ChatMessage[] = [];

/** The online dot on the header face, and the ring that separates it from the face. */
const ONLINE_DOT = 10;

/**
 * A one-to-one conversation, drawn as it is read (chat/MessageRow.tsx, placeMessages), with a typing bubble, a
 * back-to-newest button counting new messages, and a suggested first hello when empty. Messages render by kind
 * (chat/MessageContent); the composer's gift button sends a gift, and `openGift` unwraps one on open. Holding a
 * message opens its menu: reactions, Reply, Copy, Unsend for your own and Report for theirs (chat/MessageMenu.tsx); what
 * either side changes arrives live. The message being answered stands over the field (ReplyStrip) and, once sent, over
 * the answer, from where a tap goes back to it. Your messages say whether they were sent, delivered or read, as on the website. Sends show
 * at once as pending (chat/sending.ts): one the server was not reached for stays as "Not sent" with Try again and
 * Cancel; a refused one is removed, its text restored and the reason shown. A failed load shows a retry rather than
 * an empty thread.
 */
export function ChatScreen({
  userId,
  username,
  displayName = null,
  openGift,
  aboutPost: writtenAbout = null,
  onExit,
}: {
  userId: string;
  /** '' when the way in only knew the id: the thread names them from the messages. */
  username: string;
  /** The name they chose, when the way in knew it; else it comes with the conversation list. */
  displayName?: string | null;
  openGift?: string;
  /** A post of theirs to write about: it stands over the field, and goes along with the words. */
  aboutPost?: PostLink | null;
  onExit: () => void;
}) {
  const { client, user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const blockNow = useBlock();
  // In Soranî and Arabic the thread is mirrored: your words on the left, and the composer's Send too.
  const dir = useDirection();
  const mirrored = dir.row === 'row-reverse';
  const { bottom, behind } = useBarRoom(spacing.md);
  const footBar = useFootBar(behind);
  // A held account reads the chat as usual; the field waits until a person has checked the account.
  const held = useAccountHeld();
  const me = user?.id ?? '';
  const connected = useRef(true);
  useNewest(connected, useIsOnline());
  const [messages, setMessages] = useKept<ChatMessage[]>(`dm:${userId}`, NO_MESSAGES);
  // The first message not read before the thread opened, under a line; gone once the reader writes back.
  const [unreadFrom, setUnreadFrom] = useState<string | null>(null);
  // What is typed here stays here, unsent, until it is sent or cleared (chat/drafts.ts).
  const [draft, setDraft, replyTo, setReplyTo] = useChatDraft(me || null, dmDraft(userId));
  const field = useRef<TextInput>(null);
  const [about, setAbout] = useState(writtenAbout);
  useEffect(() => {
    if (!writtenAbout) return;
    setAbout(writtenAbout);
    const timer = setTimeout(() => field.current?.focus(), duration.slow);
    return () => clearTimeout(timer);
  }, [writtenAbout]);
  const [loading, setLoading] = useState(() => kept(`dm:${userId}`) === undefined);
  // The conversation failed to load: say so with a retry rather than looking like one nobody has written in.
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [madeStickers, setMadeStickers] = useState(false);
  // Older pages, read as the thread is scrolled back (chat/olderPages.ts).
  const { loadOlder, loadingOlder, olderFailed, exhausted, setExhausted } = useOlderPages({
    messages,
    setMessages,
    readBefore: useCallback(
      (before: string) => client.get<{ messages: ChatMessage[] }>(`/chat/${userId}/messages?before=${encodeURIComponent(before)}`),
      [client, userId],
    ),
    isLastPage: lastHistoryPage,
  });
  const [sendError, setSendError] = useState<ApiError | null>(null);
  const [picking, setPicking] = useState(false);
  const [flying, setFlying] = useState<{ tier: GiftTier; item: { sku: string; assetUrl: string | null }; key: number } | null>(null);
  const [unwrapping, setUnwrapping] = useState<UnwrapTarget | null>(null);
  const report = useReport({ onBlocked: onExit });
  // Their picture and presence: the conversation list knows both, the thread's own messages neither.
  const [other, setOther] = useState<Other | null>(() => asOther(kept<DirectConversation[]>(KEPT_CHATS)?.find((c) => c.userId === userId)));
  const list = useRef<FlatList<ShownMessage>>(null);
  // Which rows are in view, so only the gifts on screen play their loops.
  const viewport = useGiftLoopViewport();
  const { away, onScroll } = useAwayFromLatest();
  const { typing, note: noteTyping, clear: clearTyping } = useTypingWatch();
  // over the live connection when it is open, which costs a frame rather than a request
  const realtime = useRealtime();
  const signalTyping = useTypingSignal(
    useCallback(() => {
      if (!realtime?.sendTyping({ to: userId })) void client.post(`/chat/${userId}/typing`);
    }, [client, userId, realtime]),
  );
  // The gift the entry point asked for, once unwrapped, by id, so a second banner for this chat (with a new gift)
  // unwraps that one too.
  const autoOpened = useRef<string | null>(null);
  useOpenChat({ kind: 'dm', userId });
  useTellLatest({ kind: 'dm', userId }, messages, me);

  // The name they chose, else their username; from the conversation when the way in did not bring it.
  const name = displayName?.trim() || other?.displayName?.trim() || username || messages.find((m) => m.senderId === userId)?.username || '';
  // The gift picker's one friend, the same array until the friend changes.
  const giftFriends = useMemo(() => [{ userId, name }], [userId, name]);
  const withWhom = useMemo(() => ({ id: userId, name }), [userId, name]);
  // The messages sent from here that the server has not answered for yet.
  const { outgoing, begin, settle, keyOf, hold, resend, discard } = useOutgoing(me, dmDraft(userId), messages.at(-1)?.createdAt);
  // The thread as it is read, oldest first, with what is still on its way, or did not go, after what the server has.
  const thread = useMemo<ShownMessage[]>(
    () => [
      ...messages,
      ...outgoing.map((m): ShownMessage => ({ ...m, senderId: me, kind: m.sticker ? 'sticker' : m.voice ? 'voice' : 'text', gift: null, game: null, pending: m.failed ? 'failed' : 'sending' })),
    ],
    [messages, outgoing, me],
  );
  // Newest first, for the inverted list below — once per change to the thread, not per keystroke.
  const newestFirst = useMemo<ShownMessage[]>(() => [...thread].reverse(), [thread]);
  // A receipt only under the newest message sent and still there: what the other side has read stands for everything before it.
  const receiptOn = useMemo(() => newestFirst.find((m) => m.senderId === me && !m.pending && !m.deleted)?.id, [newestFirst, me]);
  // Messages sent or received while the thread is open rise in (chat/arrivals.ts).
  const isArriving = useArrivals(newestFirst, me, keyOf);
  // Where each message sits: its day, its place in its run, whether it says the time.
  const today = useDayStart();
  const places = useMemo(
    () => placeMessages(thread, new Date(today), { locale, today: t('chat.day.today'), yesterday: t('chat.day.yesterday'), earlier: t('chat.day.earlier') }),
    [thread, today, locale, t],
  );
  // The message being answered, unless it was unsent meanwhile; and from an answer back to the message it quotes.
  const quoteGone = useGone(messages);
  const answering = replyTo && !quoteGone(replyTo.id) ? replyTo : null;
  const reply = useCallback(
    (message: ShownMessage) => {
      setAbout(null);
      setReplyTo(quoteOf(message, message.senderId === userId ? name : (message.username ?? '')));
      field.current?.focus();
    },
    [setReplyTo, userId, name],
  );
  const farBack = useCallback((gone: boolean) => showNotice(t(gone ? 'chat.quote.gone' : 'chat.quote.far')), [t]);
  const { marked, toQuoted, onMissed } = useToQuoted({ list, shown: newestFirst, loadOlder, loadingOlder, olderFailed, exhausted, onFar: farBack });
  const unseen = useUnseenBelow(messages, away, me);
  const toLatest = useCallback(() => list.current?.scrollToOffset({ offset: 0, animated: !reduce }), [reduce]);

  const markRead = useCallback(() => void client.post(`/chat/${userId}/read`), [client, userId]);

  useEffect(() => {
    let active = true;
    void client.get<FirstPage>(`/chat/${userId}/messages`).then((res) => {
      if (!active) return;
      if (res.ok) {
        holdGround({ chat: 'person', id: userId }, res.data.background);
        setMadeStickers(res.data.madeStickers === true);
        setMessages(res.data.messages);
        setUnreadFrom(firstUnreadDm(res.data.messages, me));
        setExhausted(lastHistoryPage(res.data.messages.length));
        setLoadError(null);
        markRead();
      } else {
        if (isGone(res.error)) setMessages(NO_MESSAGES);
        setLoadError(res.error);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
    // A retry reads the conversation again.
  }, [client, userId, me, markRead, setExhausted, setMessages, attempt]);

  useEffect(() => {
    let active = true;
    const read = async (): Promise<Partial<Other> | null> => {
      const list = await client.get<{ conversations: (Partial<Other> & { userId: string })[] }>('/chat/conversations');
      if (!list.ok) return null;
      const found = list.data.conversations.find((c) => c.userId === userId);
      if (found) return found;
      // Nobody has written yet, so the list does not know them: their profile does.
      const profile = await client.get<Partial<Other>>(`/users/${userId}`);
      return profile.ok ? profile.data : null;
    };
    void read().then((o) => {
      if (active && o) setOther(asOther(o));
    });
    return () => {
      active = false;
    };
  }, [client, userId]);

  // What arrived while the connection was away, and the card of a game started from here.
  const catchUp = useCallback(() => {
    void client.get<FirstPage>(`/chat/${userId}/messages`).then((res) => {
      if (!res.ok) return;
      holdGround({ chat: 'person', id: userId }, res.data.background);
      setMadeStickers(res.data.madeStickers === true);
      setMessages((prev) => mergeLatest(prev, res.data.messages));
      markRead();
    });
  }, [client, userId, setMessages, markRead]);
  useCatchUp(catchUp);
  useSentByItself(
    dmDraft(userId),
    useCallback((copy) => (copy ? setMessages((prev) => appendOnce(prev, copy as ChatMessage)) : catchUp()), [setMessages, catchUp]),
  );

  // Reactions and unsending, shown at once and settled by the server; a refusal is said where a refused send is.
  const actions = useMessageActions<ChatMessage>({
    setMessages,
    reactPath: useCallback((id: string) => `/chat/${userId}/messages/${id}/reaction`, [userId]),
    unsendPath: useCallback((id: string) => `/chat/${userId}/messages/${id}`, [userId]),
    onRefused: useCallback((error: ApiError) => {
      haptic('error');
      setSendError(error);
    }, []),
  });
  // Reacting is sending in a small way: not while the account is held or limited, nor once you are no longer friends.
  const canReact = !held && restrictionOf(sendError) === null && sendError?.code !== 'NOT_FRIENDS';

  const inFront = useInFront();
  useChatSocket(
    useCallback(
      (ev) => {
        if (ev.type === 'dm' && ev.from === userId && ev.message) {
          setMessages((prev) => appendOnce(prev, ev.message as ChatMessage));
          clearTyping(name);
          if (inFront.current) playSound('message-received');
          markRead();
        } else if ((ev.type === 'dm_read' || ev.type === 'dm_delivered') && ev.by === userId) {
          const field = ev.type === 'dm_read' ? 'readAt' : 'deliveredAt';
          const now = new Date().toISOString();
          setMessages((prev) => prev.map((m) => (m.senderId === me && !m[field] ? { ...m, [field]: now } : m)));
        } else if (ev.type === 'dm_typing' && ev.from === userId) {
          noteTyping(name);
        } else if (ev.type === 'dm_background' && ev.with === userId) {
          void readGround(client, { chat: 'person', id: userId });
        } else if ((ev.type === 'dm_reaction' || ev.type === 'dm_unsent') && ev.messageId && inThisChat(ev, userId, me)) {
          // From the other side, or from the reader's own other devices (and the echo of a change made here).
          if (ev.type === 'dm_unsent') actions.unsentLive(ev.messageId);
          else actions.live(ev.messageId, { was: ev.was ?? null, now: ev.emoji ?? null, userId: ev.from!, face: ev.face, faceId: ev.faceId });
        }
      },
      [client, userId, me, setMessages, clearTyping, name, inFront, markRead, noteTyping, actions],
    ),
  );

  // Their gift to you, or yours to them, was opened elsewhere: redraw the card.
  useGiftEvents((ev) => {
    const batchId = ev.batchId;
    if (!messages.some((m) => m.gift?.batchId === batchId)) return;
    if (ev.type === 'gift_received') setMessages((prev) => withCard(prev, ev.card));
    else void giftBatchCard(client, batchId).then((res) => res.ok && setMessages((prev) => withCard(prev, res.data.card)));
  });

  const startUnwrap = useCallback(
    (giftId: string) => {
      const message = messages.find((m) => m.gift?.myGiftId === giftId);
      if (message?.gift) {
        setUnwrapping({ giftId, card: message.gift, fromName: giftSenderName(message.gift.from) ?? '' });
        return;
      }
      // Older than the page the thread loaded: the server has its card.
      void openGiftApi(client, giftId).then((res) => {
        if (res.ok) setUnwrapping({ giftId, card: res.data.card, fromName: giftSenderName(res.data.card.from) ?? '' });
        // A gift that cannot be opened now says so, rather than the tap doing nothing.
        else if (!isMaintenance(res.error)) showNotice(describeError(res.error, t));
      });
    },
    [client, messages, t],
  );

  // Arrived from the gift banner or its notification: unwrap it once the thread is here.
  useEffect(() => {
    if (!openGift || loading || autoOpened.current === openGift) return;
    autoOpened.current = openGift;
    startUnwrap(openGift);
  }, [openGift, loading, startUnwrap]);

  const onType = (text: string) => {
    setDraft(text);
    setSendError(null);
    signalTyping();
  };
  const naming = useMentioning(draft, onType, { with: userId });

  /**
   * Send words into the thread: null when they went, or when the server was not reached and they wait in the thread
   * as not sent; else the refusal, for whoever asked to say. `again` is a not-sent message being tried again.
   */
  const post = useCallback(
    async (said: Said, again?: string): Promise<ApiError | null> => {
      // In the thread at once, as one on its way; the server's copy takes its place, or it is taken out.
      const sending = again ?? begin(said);
      setUnreadFrom(null);
      const res = await deliver(client, said, (saying) => client.post<ChatMessage>(`/chat/${userId}/messages`, saying));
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
      setMessages((prev) => appendOnce(prev, res.data));
      if (said.voice) void keepSent(said.voice.uri, res.data.id);
      return null;
    },
    [begin, client, userId, settle, setMessages, hold, catchUp],
  );

  /** A one-tap thanks for a gift: its own line in the thread, and the card offers no second one. */
  const thank = useCallback(
    async (card: GiftCard): Promise<ApiError | null> => {
      const res = await sendThanks(client, { userId }, t('gift.thanksMessage'), card);
      if (!res.ok) return res.error;
      playSound('message-sent');
      setMessages((prev) => appendOnce(withCard(prev, { ...card, myThanked: true }), res.data));
      return null;
    },
    [client, userId, t, setMessages],
  );

  const here = { chat: 'person' as const, id: userId, name, avatarUrl: other?.avatarUrl ?? null };
  const ground = useChatGround(here);
  const offersGround = useGroundOffered(ground);
  const [dressing, setDressing] = useState(false);
  const reportGround = ({ id }: ChatBackground): void => report({ target: { type: 'chat_background', backgroundId: id }, name: name || null, blockable: { userId, name: name || null } });
  const footGround = ground ? { backgroundColor: colors.background } : null;

  // The person, not one message: their profile, the chat's background, a report, or a block.
  const personActions = useMemo<SheetAction[]>(
    () => [
      { label: t('chat.viewProfile'), symbol: 'person.crop.circle', onPress: () => navigation.navigate('UserProfile', { userId }) },
      ...(offersGround ? [{ label: t('chat.ground'), symbol: 'photo', onPress: () => setDressing(true) }] : []),
      { label: t('report.title.named', { name }), symbol: 'flag', onPress: () => report({ target: { type: 'user', userId }, name: name || null, blockable: { userId, name: name || null } }) },
      {
        label: t('report.done.block', { name }),
        symbol: 'nosign',
        destructive: true,
        onPress: () =>
          Alert.alert(t('moderation.blockWhoTitle', { name }), t('moderation.blockNote'), [
            { text: t('common.cancel'), style: 'cancel' },
            {
              text: t('moderation.block'),
              style: 'destructive',
              // Blocked: the conversation is over for you at once; a refusal is said wherever you are.
              onPress: () => {
                blockNow(userId);
                onExit();
              },
            },
          ]),
      },
    ],
    [blockNow, name, navigation, offersGround, onExit, report, t, userId],
  );

  const sendVoice = useRef<(voice: VoiceTake) => void>(() => undefined);
  const recorder = useVoiceTake((voice) => sendVoice.current(voice));
  const pull = useVoicePull();
  const voiceField = useMemo(() => ({ desk: recorder, pull }), [recorder, pull]);
  const { putBack: waitAgain } = recorder;

  /** What was not sent, back in the field: its words before anything typed since, or its recording, and the message or the post it was about. */
  const putBack = useCallback(
    (said: Said, unlessTyped = false) => {
      if (said.voice) waitAgain(said.voice);
      const passed = postLinkOf(said.body);
      const words = passed?.answers ? passed.rest : said.body;
      if (words) setDraft((now) => (unlessTyped && now ? now : restoredDraft(words, now)));
      if (passed?.answers) setAbout((now) => now ?? passed.link);
      setReplyTo((now) => now ?? said.replyTo ?? null);
    },
    [setDraft, setReplyTo, waitAgain],
  );

  const send = useCallback(async () => {
    const words = draft.trim();
    if (!words) return;
    const body = about ? aboutPost(linkUrl(about), words) : words;
    setDraft('');
    setReplyTo(null);
    setAbout(null);
    setSendError(null);
    // Felt as it goes; and if it did not go, felt again as an error — it is in the way.
    haptic('tap');
    // Sending scrolls back down to the newest message, wherever you were reading.
    toLatest();
    const refused = await post({ body, replyTo: answering });
    if (!refused) return;
    haptic('error');
    // A refused message is put back, before anything typed since, so nothing typed is lost.
    setSendError(refused);
    putBack({ body, replyTo: answering });
  }, [draft, answering, about, post, toLatest, setDraft, setReplyTo, putBack]);

  /** Try again: the not-sent message goes once more; refused this time, its words come back as a fresh send's do. */
  const retry = useCallback(
    async (id: string) => {
      const said = resend(id);
      if (!said) return;
      setSendError(null);
      const refused = await post(said, id);
      if (!refused) return;
      haptic('error');
      setSendError(refused);
      putBack(said);
    },
    [post, resend, putBack],
  );

  /** Cancel: the not-sent message leaves the thread, its words back in the field unless something is typed there. */
  const cancel = useCallback(
    (id: string) => {
      const said = discard(id);
      if (said?.body) putBack(said, true);
      void discardRecording(said?.voice?.uri);
    },
    [discard, putBack],
  );

  // The same handlers for every row, each given its message, so a row is drawn again only when its message changes.
  const retryOne = useCallback((id: string) => void retry(id), [retry]);
  const reportMessage = useCallback(
    (message: ShownMessage) => report({ target: { type: 'dm_message', messageId: message.id }, blockable: { userId, name: name || null } }),
    [report, userId, name],
  );

  /** Sent as it is with one tap: a sticker, a recording, or a greeting from the welcome. */
  const sendAtOnce = useCallback(
    async (said: Said) => {
      setSendError(null);
      haptic('tap');
      toLatest();
      const refused = await post(said);
      if (!refused) return;
      haptic('error');
      setSendError(refused);
      if (said.voice) putBack(said);
    },
    [post, toLatest, putBack],
  );
  const greet = useCallback((greeting: string) => sendAtOnce({ body: greeting }), [sendAtOnce]);
  const sendPiece = useCallback(
    (piece: { sticker: AnySticker } | { voice: VoiceTake }) => {
      setReplyTo(null);
      setAbout(null);
      const go = (): void => void sendAtOnce({ body: null, ...piece, replyTo: answering });
      // Neither has words to carry a link, so the post goes before it.
      if (about) void sendAtOnce({ body: linkUrl(about) }).then(go);
      else go();
    },
    [sendAtOnce, answering, about, setReplyTo],
  );
  useEffect(() => {
    sendVoice.current = (voice) => sendPiece({ voice });
  }, [sendPiece]);
  const sendSticker = useCallback((sticker: AnySticker) => sendPiece({ sticker }), [sendPiece]);
  const voicePath = useCallback((id: string) => `/chat/${userId}/messages/${id}/voice`, [userId]);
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
  const reactorsPath = useCallback((id: string) => `/chat/${userId}/messages/${id}/reactions`, [userId]);

  // Their picture: the conversation list's, or the one their own messages carry.
  const face = other?.avatarUrl ?? messages.find((m) => m.senderId === userId)?.avatarUrl ?? null;

  return (
    <GradientBackground>
      <View style={styles.screen}>
        {/* Report and block at the top of the conversation, about the person, as well as on a held message about that message. */}
        <ScreenHeader
          title={name}
          titleAvatar={
            <View>
              <Avatar name={name} size={HEADER_FACE} photoUrl={face} />
              {/* Online now: a green dot on the face, ringed in the page colour so it reads on any picture. */}
              {other?.online ? <View style={[styles.online, { backgroundColor: colors.success, borderColor: colors.background }]} testID="header-online" /> : null}
            </View>
          }
          onTitlePress={() => openPerson(navigation, userId, { username, displayName: name, avatarUrl: face })}
          titleHint={t('chat.viewProfile')}
          onBack={onExit}
          hairline
          right={<HeaderMenu label={t('chat.moreAbout', { name })} title={name} actions={personActions} cancel={t('common.cancel')} />}
        />
        <ChatGround ground={ground} foot={bottom + FOOT_AT_REST}>
          <SafetyNote kind="dm" />
          <KeyboardFollow newestBelow={thread.length > 0} behind={behind}>
            {loading ? (
              <ThreadSkeleton mirrored={mirrored} />
            ) : loadError && messages.length === 0 ? (
              <ScrollView contentContainerStyle={styles.welcome}>
                <ErrorRetry
                  message={describeError(loadError, t)}
                  onRetry={() => {
                    setLoading(true);
                    setAttempt((n) => n + 1);
                  }}
                  style={styles.failed}
                />
              </ScrollView>
            ) : thread.length === 0 ? (
              // Nothing said yet: who it is with, and a first hello to send.
              <ScrollView contentContainerStyle={styles.welcome} keyboardShouldPersistTaps="handled">
                <DmWelcome name={name} photoUrl={face} sign={other?.kurdishSign} onGreet={(greeting) => void greet(greeting)} />
                <TypingBubble names={typing} face={{ id: userId, name, photoUrl: face }} />
              </ScrollView>
            ) : (
              <ChatVoices thread={thread} pathOf={voicePath} onAsk={canReact ? askAgain : undefined}>
                <GiftLoopViewportProvider viewport={viewport}>
                  <View style={styles.flex}>
                    {/* Newest at the bottom and opening there: an inverted list, as a club's thread is, so new replies land in view. */}
                    <FlatList
                      ref={list}
                      data={newestFirst}
                      inverted
                      keyboardDismissMode="interactive"
                      testID="chat-thread"
                      keyExtractor={(m) => keyOf(m.id)}
                      viewabilityConfigCallbackPairs={viewport.pairs}
                      contentContainerStyle={styles.list}
                      onScroll={onScroll}
                      onScrollToIndexFailed={onMissed}
                      scrollEventThrottle={64}
                      onEndReached={() => void loadOlder()}
                      onEndReachedThreshold={0.4}
                      // Under the newest message, where theirs is about to land (an inverted list's header is its foot).
                      ListHeaderComponent={<TypingBubble newest={newestFirst[0]?.id} names={typing} face={{ id: userId, name, photoUrl: face }} />}
                      // Above the oldest message held: the older ones on their way.
                      ListFooterComponent={<PageFoot state={loadingOlder ? 'loading' : olderFailed ? 'failed' : 'more'} onRetry={() => void loadOlder(true)} />}
                      renderItem={({ item }) => {
                        const mine = item.senderId === me;
                        return (
                          <GiftLoopRow id={keyOf(item.id)}>
                            {/* One view, so the line stays above its message: an inverted list lays a cell’s children out bottom first. */}
                            <View>
                              {item.id === unreadFrom ? <UnreadLine /> : null}
                              <MessageRow
                                message={item}
                                mine={mine}
                                place={places.get(item.id) ?? LONE}
                                senderName={mine ? item.username || name : name}
                                other={withWhom}
                                receipt={mine && item.id === receiptOn ? t(item.readAt ? 'chat.receipt.read' : item.deliveredAt ? 'chat.receipt.delivered' : 'chat.receipt.sent') : null}
                                onOpenGift={startUnwrap}
                                // The controls inside a message (a gift, an invite link) report it too.
                                onReport={mine ? undefined : reportMessage}
                                onPick={canReact ? actions.pick : undefined}
                                onFaceGone={actions.faceGone}
                                onReactors={actions.ask}
                                onReply={canReact ? reply : undefined}
                                onQuote={toQuoted}
                                quoteGone={item.replyTo ? quoteGone(item.replyTo.id) : false}
                                marked={item.id === marked}
                                onUnsend={mine ? actions.unsend : undefined}
                                onRetry={retryOne}
                                onDiscard={cancel}
                                arriving={isArriving(keyOf(item.id))}
                              />
                            </View>
                          </GiftLoopRow>
                        );
                      }}
                    />
                    {away ? <JumpToLatest unseen={unseen} onPress={toLatest} /> : null}
                  </View>
                </GiftLoopViewportProvider>
              </ChatVoices>
            )}

            <SendErrorNotice error={sendError} onDismiss={() => setSendError(null)} heldShownBeside />

            {held ? (
              <View onLayout={footBar} style={[styles.heldRow, footGround, { paddingBottom: bottom, borderTopColor: colors.separator }]}>
                <HeldNotice />
              </View>
            ) : (
              <View onLayout={footBar} style={[styles.foot, footGround, { paddingBottom: bottom, borderTopColor: colors.separator }]}>
                <Reveal open={answering !== null || about !== null}>
                  {about ? (
                    <PostStrip key={about.id} link={about} onClose={() => setAbout(null)} />
                  ) : answering ? (
                    <ReplyStrip key={answering.id} quote={answering} onClose={() => setReplyTo(null)} />
                  ) : null}
                </Reveal>
                <MentionPeople of={naming} />
                <VoiceOver desk={recorder} pull={pull}>
                  <View style={[styles.inputRow, { flexDirection: dir.row }]}>
                    <BarSlot style={styles.beside}>
                      {canGiveGifts(user) ? (
                        <Pressable
                          onPress={() => setPicking(true)}
                          accessibilityRole="button"
                          accessibilityLabel={t('gift.button')}
                          style={({ pressed }) => [styles.giftBtn, pressed && { backgroundColor: colors.controlTrack }]}
                        >
                          <Icon name="gift" size={22} color={colors.textPrimary} />
                        </Pressable>
                      ) : null}
                      <ChatGameButton target={{ kind: 'dm', friendId: userId }} />
                    </BarSlot>
                    <MessageField ref={field} value={draft} onChangeText={onType} naming={naming.field} onSend={() => void send()} onSticker={sendSticker} madeStickers={madeStickers} voice={voiceField} maxLength={MAX_LEN - (about ? linkUrl(about).length + 1 : 0)} placeholder={writeKurdishTo(other?.kurdishSign) ? t('chat.kurdishPlaceholder') : undefined} />
                  </View>
                </VoiceOver>
              </View>
            )}
          </KeyboardFollow>
        </ChatGround>
      </View>
      <ChatGroundSheet visible={dressing} onClose={() => setDressing(false)} chat={here} ground={ground} onReport={reportGround} />

      <MessageReactions actions={actions} path={reactorsPath} seenBy={t('chat.face.who', { name })} />

      {flying ? <GiftSendAnimation key={flying.key} tier={flying.tier} item={flying.item} caption={sendCaption([name], t, locale)} onDone={() => setFlying(null)} /> : null}

      <GiftPickerSheet
        visible={picking}
        chat={{ kind: 'dm', userId }}
        friends={giftFriends}
        onClose={() => setPicking(false)}
        onSent={(result, item) => {
          setPicking(false);
          const sent = result.message;
          if (sent) setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
          setFlying({ tier: item.tier, item, key: Date.now() });
        }}
      />

      {unwrapping ? (
        <GiftUnwrap
          target={unwrapping}
          onClose={() => setUnwrapping(null)}
          onOpened={(card: GiftCard) => setMessages((prev) => withCard(prev, card))}
          onThanks={thank}
          // back to the friend this chat is with, the bag first; offered to a known adult only, as a prompt to spend
          onSendBack={canGiveGifts(user) && isKnownAdult(user) ? () => setPicking(true) : undefined}
        />
      ) : null}
    </GradientBackground>
  );
}

/**
 * The loading placeholder: grey bubbles, theirs at the start and yours at the end, sitting on the composer since
 * the thread opens at its foot.
 */
function ThreadSkeleton({ mirrored }: { mirrored: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const shape: Array<[boolean, number]> = [
    [false, 0.62],
    [false, 0.4],
    [true, 0.55],
    [false, 0.7],
    [true, 0.34],
    [true, 0.6],
    [false, 0.48],
  ];
  return (
    <View style={[styles.flex, styles.list, styles.skeletonThread]} accessibilityLabel={t('common.loading')}>
      {shape.map(([mine, share], i) => (
        <View key={i} style={[styles.skeletonRow, mine !== mirrored ? styles.rowEnd : styles.rowStart, { width: `${Math.round(share * 100)}%` }]}>
          <Skeleton height={BUBBLE_LINE} radius={radii.lg} />
        </View>
      ))}
    </View>
  );
}

/** A message in the thread: the server's, or one sent from here still awaiting its answer. */
type ShownMessage = RowMessage;

/** Is a reaction or an unsend about this chat: between the reader and `other`, in either direction? */
function inThisChat(ev: { from?: string; to?: string }, other: string, me: string): boolean {
  return (ev.from === other && ev.to === me) || (ev.from === me && ev.to === other);
}

/** A message the thread has not placed yet (it arrived between two draws): a bubble on its own. */
const LONE = { day: null, first: true, last: true, timed: false } as const;

/** A one-line bubble: 9 above and below a 17pt line. */
const BUBBLE_LINE = 18 + lineOf(typography.sizes.text);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  skeletonThread: { justifyContent: 'flex-end', overflow: 'hidden', gap: spacing.sm },
  skeletonRow: { maxWidth: '86%' },
  screen: { flex: 1 },
  // The runs keep their own distance (chat/MessageRow.tsx); the tails reach a little into the margin.
  list: { paddingHorizontal: spacing.ms, paddingVertical: spacing.md },
  welcome: { flexGrow: 1 },
  // The error in the middle of what the thread would fill.
  failed: { flexGrow: 1, justifyContent: 'center' },
  // Your own words at the end of the line and theirs at its start, whichever side that is.
  rowEnd: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  rowStart: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  online: { position: 'absolute', right: -2, bottom: -2, width: ONLINE_DOT, height: ONLINE_DOT, borderRadius: radii.pill, borderWidth: 2 },
  // The buttons stay by the last line as a long message grows the field upwards.
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
  },
  beside: { gap: spacing.xs },
  foot: { borderTopWidth: StyleSheet.hairlineWidth },
  // In place of the composer for a held account: the notice where the field was, over the same divider.
  heldRow: { paddingHorizontal: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  // A plain glyph beside the field, as the tools by a message field are; the touch is still 44pt.
  giftBtn: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
