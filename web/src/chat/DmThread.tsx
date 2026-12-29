import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import type { ApiError, Conversation, DmMessage } from '../lib/types';
import { useProfileModal } from '../profile/ProfileModal';
import { useMessages } from './MessagesProvider';
import { MessageList } from './MessageList';
import { voiceBody } from './VoiceMessage';
import { Composer } from './Composer';
import { useStickyScroll, useUnseenBelow } from './useStickyScroll';
import { useOutbox, type Unsent } from './useOutbox';
import { playMessageSound } from '../lib/sounds';
import { useTypingSignal, useTypingWatch } from './useTyping';
import { TypingBubble } from './TypingBubble';
import { DmWelcome } from './DmWelcome';
import { ReadReceipt } from './ReadReceipt';
import { useDigits, useT } from '../i18n/I18nProvider';
import type { Translate } from '../i18n/I18nProvider';

import { useRealtimeEvent, useRealtimeTyping } from '../realtime/RealtimeProvider';
import { useCatchUp, type CatchUpReason } from '../realtime/useCatchUp';
import type { RealtimeEventEnvelope } from '../realtime/events';
import { ThreadSkeleton } from '../components/skeletons';
import { ArrowIcon, ChevronIcon } from '../components/icons';
import { Avatar } from '../components/Avatar';
import { CloseButton } from '../components/CloseButton';
import { ChatGameButton } from '../play/PlayButtons';
import { gameCardBody } from '../play/ChatGameCard';
import { SendError } from '../reports/SendError';
import { ReportSheet } from '../reports/ReportSheet';
import { useChatGifts } from '../gifts/useChatGifts';
import { ParentalOffPlace, useParentalOff } from '../parental/ParentalNote';
import { byTime, THREAD_POLL_FALLBACK } from './threadShared';
import { useMessageActions } from './useMessageActions';
import { SafetyNote } from './SafetyNote';
import { restrictionOf } from '../reports/restriction';
import { isMessageMark, type MessageMark } from '@kurda/shared';

/** A message as the thread draws it: the server's, or one of the reader's own that is not sent yet. */
type Shown = DmMessage & { pending?: Unsent['pending'] };

/**
 * Plain words for the server's moderation and anti-bot refusals. Account limits such as a mute are shown by
 * reports/SendError on every send path instead.
 */
export function sendError(err: ApiError, t: Translate): string {
  switch (err.code) {
    case 'TRUST_VELOCITY':
      return t('chat.error.tooFast');
    case 'AUTO_MODERATED':
      return t('chat.error.restricted');
    case 'CONTENT_BLOCKED':
      return t('chat.error.blocked');
    case 'NOT_FRIENDS':
      return t('chat.error.notFriends');
    default:
      return describeError(err, t);
  }
}

/**
 * One direct conversation, used by the Messages page and the social rail's dock so both share read receipts, typing
 * and realtime subscriptions. With `onClose` it is a dock, and the header offers a close button instead of a link back.
 */
interface DmThreadProps {
  otherId: string;
  otherName?: string;
  onSent: () => void;
  /** present when docked: closes the panel rather than navigating away */
  onClose?: () => void;
  className?: string;
}

export function DmThread(props: DmThreadProps): React.JSX.Element {
  // A teen whose parent switched chats off cannot read them either, so the thread gives way to the calm line unread.
  if (useParentalOff('chat')) return <ParentalOffPlace control="chat" className={props.className} />;
  return <Thread {...props} />;
}

function Thread({ otherId, otherName, onSent, onClose, className = '' }: DmThreadProps): React.JSX.Element {
  const { client, user } = useAuth();
  const t = useT();
  const digits = useDigits();
  const { openProfile } = useProfileModal();
  const { refreshUnread, markSeen } = useMessages();
  const [messages, setMessages] = useState<DmMessage[] | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [text, setText] = useState('');
  const [sendErr, setSendErr] = useState<ApiError | null>(null);
  /** the message being reported, while the report sheet is open */
  const [reporting, setReporting] = useState<DmMessage | null>(null);
  /** blocked from the report's done screen: the thread closes with the sheet */
  const [blockedHere, setBlockedHere] = useState(false);
  const navigate = useNavigate();

  /*
   * Sent messages show at once (chat/useOutbox.ts). One the server refuses leaves the thread with the reason shown and
   * its words back in the box if it is still empty; one that could not reach the server stays, marked with a retry.
   */
  const outbox = useOutbox<DmMessage>({
    post: (body) => client.post<DmMessage>(`/chat/${otherId}/messages`, { body }),
    onDelivered: (message) => {
      playMessageSound('message-sent');
      setMessages((m) => {
        const list = m ?? [];
        return list.some((x) => x.id === message.id) ? list : [...list, message];
      });
      onSent();
    },
    onRefused: (error, body) => {
      setSendErr(error);
      setText((now) => now || body);
    },
  });
  // the thread as it is read: what the server has, then what is still the reader's alone
  const shown = useMemo<Shown[]>(
    () => [
      ...(messages ?? []),
      ...outbox.unsent.map((u) => ({
        id: u.id,
        senderId: user?.id ?? '',
        username: user?.username ?? '',
        avatarUrl: null,
        body: u.body,
        createdAt: u.createdAt,
        deliveredAt: null,
        readAt: null,
        pending: u.pending,
      })),
    ],
    [messages, outbox.unsent, user?.id, user?.username],
  );
  const { typing, note, clear: clearTyping } = useTypingWatch();
  // the thread follows what is new at its foot: a message, or the bubble of somebody writing one
  const isTyping = typing.length > 0;
  const following = useMemo(() => ({ shown, isTyping }), [shown, isTyping]);
  const { ref: scrollRef, atBottom, scrollToBottom } = useStickyScroll(following);
  const unseen = useUnseenBelow(shown, atBottom, user?.id);
  /*
   * The other person's name, picture and presence for the header, from the conversation list, or from their messages
   * until the list answers or when it does not include them.
   */
  const [other, setOther] = useState<Pick<Conversation, 'username' | 'avatarUrl' | 'online'> | null>(null);
  useEffect(() => {
    let live = true;
    setOther(null);
    void client.get<{ conversations?: Conversation[] }>('/chat/conversations').then((res) => {
      if (!live || !res.ok) return;
      const found = (res.data?.conversations ?? []).find((c) => c.userId === otherId);
      if (found) setOther({ username: found.username, avatarUrl: found.avatarUrl, online: found.online });
    });
    return () => {
      live = false;
    };
  }, [client, otherId]);
  const theirs = useMemo(() => (messages ?? []).find((m) => m.senderId === otherId), [messages, otherId]);
  const name = otherName ?? other?.username ?? theirs?.username;
  const face = other?.avatarUrl ?? theirs?.avatarUrl ?? null;
  // over the live connection when it is open, which costs a frame rather than a request
  const sendTyping = useRealtimeTyping();
  const signalTyping = useTypingSignal(
    useCallback(() => {
      if (!sendTyping({ to: otherId })) void client.post(`/chat/${otherId}/typing`).catch(() => undefined);
    }, [client, otherId, sendTyping]),
  );

  // gifts: the composer's button, the bubbles, and the moments around them
  const gifts = useChatGifts<DmMessage>({
    chat: useMemo(() => ({ kind: 'dm' as const, userId: otherId }), [otherId]),
    loadPeople: useCallback(
      async () => [{ userId: otherId, name: name ?? t('chat.thisPerson'), avatarUrl: face }],
      [otherId, name, face, t],
    ),
    setMessages,
    sendText: useCallback(
      async (body: string, thanksFor?: string) => {
        const res = await client.post<DmMessage>(`/chat/${otherId}/messages`, thanksFor ? { body, thanksFor } : { body });
        // the reveal that asked says why it did not go, where the reader is looking
        if (!res.ok) return res.error;
        setMessages((m) => [...(m ?? []), res.data]);
        onSent();
        return null;
      },
      [client, otherId, onSent],
    ),
    onSentScroll: () => scrollToBottom('smooth'),
  });

  const load = useCallback(async () => {
    const res = await client.get<{ messages?: DmMessage[] }>(`/chat/${otherId}/messages`);
    if (res.ok) {
      // server order can vary; sort explicitly so it always reads oldest→newest
      setMessages(byTime(res.data?.messages));
    } else {
      setMessages((m) => m ?? []);
      setLoadError(res.error);
    }
  }, [client, otherId]);

  /**
   * Clears the unread badge at once and sends the read receipt, on open and on each arrival so the badge never returns.
   * The counts are read again after, so a receipt that did not go brings the badge back.
   */
  const markRead = useCallback(async () => {
    markSeen('dm', otherId);
    await client.post(`/chat/${otherId}/read`).catch(() => undefined);
    refreshUnread();
    onSent();
  }, [client, otherId, markSeen, refreshUnread, onSent]);

  useEffect(() => {
    setMessages(null);
    setLoadError(null);
    void load();
    void markRead();
  }, [load, markRead]);
  // What arrived while the connection was down is on screen once it is back, so it is read as well as shown.
  useCatchUp(
    useCallback(
      (why: CatchUpReason) => {
        void load();
        if (why === 'reconnect') void markRead();
      },
      [load, markRead],
    ),
    THREAD_POLL_FALLBACK,
  );

  // live receive: append a DM the moment it arrives from the person we're viewing
  const onDm = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { from?: unknown; message?: DmMessage };
      if (ev.from !== otherId || !ev.message?.id) return;
      setMessages((m) => {
        const list = m ?? [];
        if (list.some((x) => x.id === ev.message!.id)) return list; // dedupe vs. a catch-up read
        return [...list, ev.message!];
      });
      clearTyping(otherName ?? t('chat.they'));
      // heard while the tab is in front (lib/sounds.ts keeps a hidden tab quiet)
      playMessageSound('message-received');
      // it is on screen, so it is read — clear the badge instead of raising one
      void markRead();
    },
    [otherId, otherName, markRead, clearTyping, t],
  );
  useRealtimeEvent('dm', onDm);

  // they opened the thread, or their client acknowledged delivery: stamp our own
  // messages so the receipt updates without reading the thread again
  const stamp = useCallback(
    (field: 'deliveredAt' | 'readAt', from: string | undefined) => {
      if (from !== otherId) return;
      const now = new Date().toISOString();
      setMessages((m) =>
        (m ?? []).map((x) => (x.senderId === user?.id && !x[field] ? { ...x, [field]: now } : x)),
      );
    },
    [otherId, user?.id],
  );
  const onDelivered = useCallback(
    (env: RealtimeEventEnvelope) => stamp('deliveredAt', (env.event as { by?: string }).by),
    [stamp],
  );
  const onRead = useCallback(
    (env: RealtimeEventEnvelope) => stamp('readAt', (env.event as { by?: string }).by),
    [stamp],
  );
  useRealtimeEvent('dm_delivered', onDelivered);
  useRealtimeEvent('dm_read', onRead);

  const onTyping = useCallback(
    (env: RealtimeEventEnvelope) => {
      if ((env.event as { from?: string }).from !== otherId) return;
      note(otherName ?? t('chat.they'));
    },
    [otherId, otherName, note, t],
  );
  useRealtimeEvent('dm_typing', onTyping);

  // reactions and unsending: shown at once, then settled by the server, or put back with the refusal said below
  const actions = useMessageActions<DmMessage>({
    setMessages,
    reactPath: useCallback((id: string) => `/chat/${otherId}/messages/${id}/reaction`, [otherId]),
    unsendPath: useCallback((id: string) => `/chat/${otherId}/messages/${id}`, [otherId]),
    onRefused: setSendErr,
  });
  // a change in this chat, by either of the two, from any of their devices
  const inThisChat = useCallback(
    (ev: { from?: unknown; to?: unknown }) => (ev.from === otherId && ev.to === user?.id) || (ev.from === user?.id && ev.to === otherId),
    [otherId, user?.id],
  );
  const onReaction = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { from?: unknown; to?: unknown; messageId?: unknown; emoji?: unknown; was?: unknown };
      if (!inThisChat(ev) || typeof ev.messageId !== 'string') return;
      const known = (v: unknown): MessageMark | null => (isMessageMark(v) ? v : null);
      actions.live(ev.messageId, { was: known(ev.was), now: known(ev.emoji), mine: ev.from === user?.id });
    },
    [actions, inThisChat, user?.id],
  );
  useRealtimeEvent('dm_reaction', onReaction);
  const onUnsent = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { from?: unknown; to?: unknown; messageId?: unknown };
      if (!inThisChat(ev) || typeof ev.messageId !== 'string') return;
      actions.unsentLive(ev.messageId);
    },
    [actions, inThisChat],
  );
  useRealtimeEvent('dm_unsent', onUnsent);
  // a send refused for a limit on the account, or because they are no longer friends: nothing to react with either
  const canReact = restrictionOf(sendErr) === null && sendErr?.code !== 'NOT_FRIENDS';

  function send(): void {
    const body = text.trim();
    if (!body) return;
    setSendErr(null);
    setText('');
    outbox.send(body);
    scrollToBottom('smooth'); // your own message always brings you back down
  }

  return (
    <div className={`chat-thread${className ? ` ${className}` : ''}`}>
      <header className="chat-thread-head">
        {/* a page goes back; a dock closes, and the two do not belong in the
            same corner — a × on the left reads as "back" and gets missed */}
        {!onClose && (
          <Link to="/app/messages" className="chat-back" aria-label={t('chat.backToConversations')}>
            <ArrowIcon size={18} />
          </Link>
        )}
        {/* who it is with: their face, their name, and that they are here when they are; the way to their profile */}
        <button type="button" className="chat-head-who" onClick={() => openProfile({ kind: 'user', userId: otherId, username: name })}>
          <span className="chat-head-face">
            <Avatar url={face} glyphSize={20} online={other?.online} />
          </span>
          <span className="chat-head-text">
            <span className="chat-thread-title" dir="auto">
              {name ?? t('chat.conversation')}
            </span>
            {other?.online && <span className="chat-head-status">{t('profile.online')}</span>}
          </span>
        </button>
        {onClose && <CloseButton className="chat-dock-close is-inline" label={t('chat.closeWith', { name: otherName ?? t('chat.thisPerson') })} onClick={onClose} />}
      </header>

      <SafetyNote kind="dm" />
      <div className="chat-scroll">
        <div className="chat-messages" ref={scrollRef}>
          {messages === null && shown.length === 0 ? (
            <ThreadSkeleton />
          ) : shown.length === 0 ? (
            loadError ? (
              <p className="muted chat-hint">{describeError(loadError, t)}</p>
            ) : (
              <DmWelcome
                name={name ?? t('chat.thisPerson')}
                avatarUrl={face}
                onGreet={(words) => {
                  setSendErr(null);
                  outbox.send(words);
                }}
              />
            )
          ) : (
            <MessageList
              messages={shown}
              myId={user?.id}
              renderStatus={(m) => <ReadReceipt message={m} />}
              onOpenProfile={(userId, username) => openProfile({ kind: 'user', userId, username })}
              onReport={setReporting}
              renderBody={(m) => gifts.renderBody(m) ?? gameCardBody(m) ?? voiceBody(m, `/chat/${otherId}/messages`, user?.id, t('chat.someone'))}
              renderEvent={gifts.renderEvent}
              onRetry={(m) => outbox.retry(m.id)}
              // taken back: its words return to the box, unless something else has been typed there since
              onDiscard={(m) => {
                const words = outbox.discard(m.id);
                if (words) setText((now) => now || words);
              }}
              onReact={canReact ? (m, emoji) => actions.react(m, emoji) : undefined}
              onUnsend={(m) => actions.unsend(m)}
            />
          )}
          <TypingBubble names={typing} avatarUrl={face} />
        </div>

        {!atBottom && messages !== null && messages.length > 0 && (
          <button type="button" className="chat-jump" onClick={() => scrollToBottom('smooth')} aria-label={unseen > 0 ? t('chat.jumpToNew', { count: unseen }) : t('chat.jumpToLatest')} title={t('chat.jumpToLatest')}>
            <ChevronIcon size={18} className="chat-jump-icon" />
            {unseen > 0 && (
              <span className="chat-jump-count" aria-hidden="true">
                {unseen > 99 ? '99+' : digits(unseen)}
              </span>
            )}
          </button>
        )}
      </div>

      {gifts.notice}
      <SendError error={sendErr} describe={(e) => sendError(e, t)} className="chat-senderr" heldShownBeside />
      <ReportSheet
        open={reporting !== null}
        onClose={() => {
          setReporting(null);
          // a conversation with someone you have just blocked has nothing left
          // to send to; it goes once the done screen has been read and closed
          if (blockedHere) {
            onSent(); // the conversation list drops them
            if (onClose) onClose();
            else navigate('/app/messages');
          }
        }}
        target={{ targetType: 'dm_message', targetId: reporting?.id ?? '' }}
        block={{ userId: otherId, name: otherName ?? t('chat.thisPerson') }}
        onBlocked={() => setBlockedHere(true)}
        onBlockRefused={() => setBlockedHere(false)}
      />
      <Composer
        value={text}
        onChange={(next) => {
          setText(next);
          if (next) signalTyping();
        }}
        onSubmit={send}
        placeholder={t('chat.writeAMessage')}
        tools={
          <>
            {gifts.button}
            <ChatGameButton target={{ kind: 'new', friend: { userId: otherId, name: otherName ?? t('chat.thisPerson') } }} />
          </>
        }
      />
      {gifts.overlays}
    </div>
  );
}
