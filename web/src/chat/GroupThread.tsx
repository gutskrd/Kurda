import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { canModerateGroup, isMessageMark, type GroupChatCleared, type GroupNotifications, type GroupNotifyMute, type MessageMark } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import type { ApiError, GroupDetail, GroupMessage } from '../lib/types';
import { useProfileModal } from '../profile/ProfileModal';
import { useMessages } from './MessagesProvider';
import { useRail } from '../social/RailProvider';
import { railEdits } from '../social/useSocialRail';
import { useOptimisticSend } from '../lib/optimistic';
import { MessageList } from './MessageList';
import { voiceBody } from './VoiceMessage';
import { Composer } from './Composer';
import { ChatGameButton } from '../play/PlayButtons';
import { gameCardBody } from '../play/ChatGameCard';
import { useStickyScroll, useUnseenBelow } from './useStickyScroll';
import { useOutbox, type Unsent } from './useOutbox';
import { playMessageSound } from '../lib/sounds';
import { useTypingSignal, useTypingWatch } from './useTyping';
import { TypingBubble } from './TypingBubble';
import { useRealtimeEvent, useRealtimeRoom, useRealtimeTyping } from '../realtime/RealtimeProvider';
import type { RealtimeEventEnvelope } from '../realtime/events';
import { sendError } from './DmThread';
import { byTime, THREAD_POLL_FALLBACK } from './threadShared';
import { asUnsent, useMessageActions } from './useMessageActions';
import { useCatchUp, type CatchUpReason } from '../realtime/useCatchUp';
import { ParentalOffPlace, useParentalOff } from '../parental/ParentalNote';
import { ThreadSkeleton } from '../components/skeletons';
import { Modal } from '../components/Modal';
import { ArrowIcon, BellIcon, BellSlashIcon, ChevronIcon, TrashIcon } from '../components/icons';
import { CloseButton } from '../components/CloseButton';
import { SendError } from '../reports/SendError';
import { ReportSheet } from '../reports/ReportSheet';
import { restrictionOf } from '../reports/restriction';
import { useChatGifts } from '../gifts/useChatGifts';
import { useDigits, useLocale, useT } from '../i18n/I18nProvider';
import { GroupAvatar } from '../groups/GroupAvatar';
import { GroupInfo } from '../groups/GroupInfo';
import { membersLine } from '../groups/memberCount';
import { GroupAsk } from '../groups/GroupAsk';
import { GroupMissing, GroupOutside } from '../groups/GroupOutside';
import { ClearedLine, GroupWelcome, clearedWords } from '../groups/GroupWelcome';
import { AddFriendsSheet } from '../groups/AddFriendsSheet';
import { SafetyNote } from './SafetyNote';
import { OptionsMenu } from '../groups/OptionsMenu';
import { MuteChoices } from '../groups/MuteChoices';
import { announceGroupsChanged } from '../groups/groupsChanged';
import { isGroupMissing, isOutOfGroup, shownClear, sinceCleared, standingOf } from '../groups/standing';

/** A message as the thread draws it: the server's, or one of the reader's own that is not sent yet. */
type Shown = GroupMessage & { pending?: Unsent['pending'] };

/**
 * A group conversation, as a page or (with `onClose`) a dock beside the social rail. An empty chat shows
 * groups/GroupWelcome. The header's ⋯ mutes the group's notifications for a while or turns them back on, and clears the
 * chat for the reader, or for everyone for owners and admins, after a confirmation; clears and removed messages reach
 * every open thread at once.
 *
 * Groups are private: a banned reader sees the ban and may appeal, a reader removed while it is open sees that at the
 * next read or send, and anyone else is told there is no such group.
 */
interface GroupThreadProps {
  groupId: string;
  /** extra class for the docked variant */
  className?: string;
  /** given: this is a dock, and the header closes instead of going back */
  onClose?: () => void;
  /** open on the group's own page (a notification about requests to come back links there) */
  openInfo?: boolean;
  /** open with the add-friends sheet up: the group was made a moment ago and has nobody else in it */
  addFriends?: boolean;
}

export function GroupThread(props: GroupThreadProps): React.JSX.Element {
  // A teen whose parent switched chats off cannot read group chats either, so the thread gives way to the calm line.
  if (useParentalOff('chat')) return <ParentalOffPlace control="chat" className={props.className} />;
  return <Group {...props} />;
}

function Group({ groupId, className, onClose, openInfo = false, addFriends = false }: GroupThreadProps): React.JSX.Element {
  const navigateAway = useNavigate();
  const { client, user } = useAuth();
  const t = useT();
  const digits = useDigits();
  const locale = useLocale();
  const [name, setName] = useState<string>(t('groups.title'));
  const [detail, setDetail] = useState<GroupDetail | null>(null);
  /** the group has been asked for once, so an empty chat can say whose it is */
  const [detailTried, setDetailTried] = useState(false);
  /** the server answered that there is no such group for this reader */
  const [missing, setMissing] = useState(false);
  const [showInfo, setShowInfo] = useState(openInfo);
  const [messages, setMessages] = useState<GroupMessage[] | null>(null);
  const [cleared, setCleared] = useState<GroupChatCleared | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [text, setText] = useState('');
  const [sendErr, setSendErr] = useState<ApiError | null>(null);
  /** the message being reported, while the report sheet is open */
  const [reporting, setReporting] = useState<GroupMessage | null>(null);
  /** a read or a send was refused because the reader was taken out while the chat was open */
  const [gone, setGone] = useState(false);
  /** the chat has been read as a member: a refusal after that means they were taken out */
  const inside = useRef(false);
  /** which clear is waiting for a yes */
  const [clearing, setClearing] = useState<'me' | 'everyone' | null>(null);
  const [clearBusy, setClearBusy] = useState(false);
  const [clearErr, setClearErr] = useState<string | null>(null);
  /** the choice of how long to mute the group is open */
  const [muting, setMuting] = useState(false);
  const [muteBusy, setMuteBusy] = useState(false);
  const [muteErr, setMuteErr] = useState<string | null>(null);
  const [addingFriends, setAddingFriends] = useState(addFriends);
  /** what just happened here, for a screen reader */
  const [said, setSaid] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { refreshUnread, markSeen } = useMessages();
  const { adjust } = useRail();
  const sendShown = useOptimisticSend();
  const { openProfile } = useProfileModal();
  /*
   * Sent messages show at once (chat/useOutbox.ts). A refusal removes the message with the reason shown and its words
   * back in an empty box, or shows the removal when the reader was taken out of the group; one that could not reach
   * the server stays, marked with a retry.
   */
  const refuseOut = useRef<() => void>(() => undefined);
  const outbox = useOutbox<GroupMessage>({
    post: (body) => client.post<GroupMessage>(`/groups/${groupId}/chat`, { body }),
    onDelivered: (message) => {
      playMessageSound('message-sent');
      setMessages((m) => {
        const list = m ?? [];
        return list.some((x) => x.id === message.id) ? list : [...list, message];
      });
    },
    onRefused: (error, body) => {
      if (isOutOfGroup(error)) {
        refuseOut.current();
        return;
      }
      setSendErr(error);
      setText((now) => now || body);
    },
  });
  // the thread as it is read: what the server has, then what is still the reader's alone
  const thread = useMemo<Shown[]>(
    () => [
      ...(messages ?? []),
      ...outbox.unsent.map((u) => ({
        id: u.id,
        senderId: user?.id ?? '',
        username: user?.username ?? '',
        avatarUrl: null,
        body: u.body,
        createdAt: u.createdAt,
        deleted: false,
        pending: u.pending,
      })),
    ],
    [messages, outbox.unsent, user?.id, user?.username],
  );
  const { typing, note, clear: clearTyping } = useTypingWatch();
  // the thread follows what is new at its foot: a message, or the bubble of somebody writing one
  const isTyping = typing.length > 0;
  const following = useMemo(() => ({ thread, isTyping }), [thread, isTyping]);
  const { ref: scrollRef, atBottom, scrollToBottom } = useStickyScroll(following);
  const unseen = useUnseenBelow(thread, atBottom, user?.id);
  // over the live connection when it is open, which costs a frame rather than a request
  const sendTyping = useRealtimeTyping();
  const signalTyping = useTypingSignal(
    useCallback(() => {
      if (!sendTyping({ group: groupId })) void client.post(`/groups/${groupId}/chat/typing`).catch(() => undefined);
    }, [client, groupId, sendTyping]),
  );

  // join the live room for as long as this channel is open (ref-counted, cross-tab)
  useRealtimeRoom(`group:${groupId}`);

  /**
   * Loads the roster, the reader's role and standing. Not found means the reader is no longer a member; the last
   * detail is kept for the name and picture of a group they were just removed from.
   */
  const loadDetail = useCallback(async () => {
    const r = await client.get<GroupDetail>(`/groups/${groupId}`);
    setDetailTried(true);
    if (r.ok) {
      setMissing(false);
      setDetail(r.data);
      // an answer without a name keeps the one already shown
      if (r.data.name) setName(r.data.name);
    } else if (isGroupMissing(r.error)) {
      setMissing(true);
    }
  }, [client, groupId]);

  /** Not in the group any more: the group is read again for where the reader now stands. */
  const refusedOut = useCallback(() => {
    if (inside.current) {
      setGone(true);
      // the lists of groups on the page lose this one
      announceGroupsChanged();
    }
    inside.current = false;
    void loadDetail();
  }, [loadDetail]);
  refuseOut.current = refusedOut;

  // gifts: only ever between friends, so the picker offers your friends among
  // the members (the roster you can see, met with your friends list)
  const gifts = useChatGifts<GroupMessage>({
    chat: useMemo(() => ({ kind: 'group' as const, groupId }), [groupId]),
    loadPeople: useCallback(async () => {
      const [res, roster] = await Promise.all([
        client.get<{ friends: Array<{ userId: string; username: string; avatarUrl: string | null }> }>('/friends'),
        // the roster as it is now: someone may have joined or left since the
        // thread opened, and the button can be pressed before it has loaded
        client.get<GroupDetail>(`/groups/${groupId}`).then((r) => (r.ok ? r.data.members : [])),
      ]);
      const friends = new Set((res.ok ? (res.data.friends ?? []) : []).map((f) => f.userId));
      return (roster ?? [])
        .filter((m) => m.userId !== user?.id && friends.has(m.userId))
        .map((m) => ({ userId: m.userId, name: m.username, avatarUrl: m.avatarUrl }));
    }, [client, groupId, user?.id]),
    setMessages,
    sendText: useCallback(
      async (body: string, thanksFor?: string) => {
        const res = await client.post<GroupMessage>(`/groups/${groupId}/chat`, thanksFor ? { body, thanksFor } : { body });
        // the reveal that asked says why it did not go, where the reader is looking
        if (!res.ok) {
          if (isOutOfGroup(res.error)) refusedOut();
          return res.error;
        }
        setMessages((m) => {
          const list = m ?? [];
          return list.some((x) => x.id === res.data.id) ? list : [...list, res.data];
        });
        return null;
      },
      [client, groupId, refusedOut],
    ),
    onSentScroll: () => scrollToBottom('smooth'),
  });
  const { adopt } = gifts;

  /**
   * Clears this group's unread badge at once, here and on the rail, and sends the read receipt; on open and on each
   * arrival while open. A receipt that did not go brings the badge back without a notice, since it is sent for
   * arrivals the reader did nothing about.
   */
  const markRead = useCallback(async () => {
    markSeen('group', groupId);
    await sendShown(() => client.post(`/groups/${groupId}/chat/read`), adjust(railEdits.groupRead(groupId)), { onFailed: () => undefined });
    refreshUnread();
  }, [client, groupId, markSeen, adjust, sendShown, refreshUnread]);

  // fetching history also refreshes the server-side grant that authorizes the WS join
  const load = useCallback(async () => {
    const res = await client.get<{ messages: GroupMessage[]; cleared?: GroupChatCleared }>(`/groups/${groupId}/chat`);
    if (res.ok) {
      inside.current = true;
      setCleared(res.data.cleared ?? null);
      setMessages(byTime(res.data.messages));
    } else if (isOutOfGroup(res.error)) {
      setMessages((m) => m ?? []);
      refusedOut();
    } else {
      setMessages((m) => m ?? []);
      setLoadError(res.error);
    }
  }, [client, groupId, refusedOut]);

  const standing = detail && !missing ? standingOf(detail) : null;
  const banned = standing?.kind === 'banned' ? standing : null;
  const outside = gone || missing || banned !== null;
  // a poll or a return to the tab has nothing to read for someone outside the group
  const outsideRef = useRef(outside);
  outsideRef.current = outside;

  useEffect(() => {
    setMessages(null);
    setLoadError(null);
    void load();
    void loadDetail();
    void markRead();
  }, [load, loadDetail, markRead]);
  // The connection back after a gap reads everything opening does, since any of it may have changed unsaid.
  useCatchUp(
    useCallback(
      (why: CatchUpReason) => {
        if (why === 'reconnect') {
          void load();
          void loadDetail();
          void markRead();
        } else if (!outsideRef.current) void load();
      },
      [load, loadDetail, markRead],
    ),
    THREAD_POLL_FALLBACK,
  );

  const onGroupMsg = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { groupId?: unknown; message?: GroupMessage };
      if (ev.groupId !== groupId || !ev.message?.id) return;
      // a gift's card in the room is nobody's; yours may already have come
      const message = adopt(ev.message);
      setMessages((m) => {
        const list = m ?? [];
        if (list.some((x) => x.id === message.id)) return list;
        return [...list, message];
      });
      clearTyping(message.username);
      // someone else's words, heard while the tab is in front; the room's echo of our own is not
      if (message.senderId !== user?.id) playMessageSound('message-received');
      void markRead(); // it is on screen, so it counts as read
    },
    [adopt, groupId, markRead, user?.id, clearTyping],
  );
  useRealtimeEvent('group_msg', onGroupMsg);

  const onDeleted = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { groupId?: unknown; id?: unknown; unsent?: unknown };
      if (ev.groupId !== groupId || typeof ev.id !== 'string') return;
      // its writer took it back, or a moderator removed it, which the line in its place says
      const gone = (x: GroupMessage): GroupMessage => (ev.unsent === true ? asUnsent(x) : { ...x, deleted: true, unsent: false, body: '', reactions: [] });
      setMessages((m) => (m ?? []).map((x) => (x.id === ev.id ? gone(x) : x)));
    },
    [groupId],
  );
  useRealtimeEvent('group_msg_deleted', onDeleted);

  // an owner or admin cleared the chat for everyone: every open view empties at once, and says who did it
  const onCleared = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { groupId?: unknown; at?: unknown; by?: unknown };
      if (ev.groupId !== groupId || typeof ev.at !== 'string') return;
      const everyone = { at: ev.at, by: typeof ev.by === 'string' ? ev.by : null };
      setCleared((c) => ({ forMe: c?.forMe ?? null, forEveryone: everyone }));
      setMessages((m) => (m ? sinceCleared(m, { forMe: null, forEveryone: everyone }) : m));
      setSaid(clearedWords(t, locale, everyone.by, everyone.at, everyone.by !== null && everyone.by === user?.username));
      refreshUnread();
    },
    [groupId, locale, refreshUnread, t, user?.username],
  );
  useRealtimeEvent('group_chat_cleared', onCleared);

  // somebody was banned with their messages: theirs go from every open view, as a deleted one does
  const onSenderWiped = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { groupId?: unknown; senderId?: unknown };
      if (ev.groupId !== groupId || typeof ev.senderId !== 'string') return;
      setMessages((m) => (m ?? []).map((x) => (x.senderId === ev.senderId ? { ...x, deleted: true, unsent: false, body: '', reactions: [] } : x)));
    },
    [groupId],
  );
  useRealtimeEvent('group_msgs_deleted', onSenderWiped);

  // the room includes us, so our own pings come back — ignore those
  const onTyping = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { groupId?: string; userId?: string; username?: string };
      if (ev.groupId !== groupId || !ev.username || ev.userId === user?.id) return;
      note(ev.username);
    },
    [groupId, user?.id, note],
  );
  useRealtimeEvent('group_typing', onTyping);

  // reactions and unsending: shown at once, then settled by the server, or put back with the refusal said below
  const actions = useMessageActions<GroupMessage>({
    setMessages,
    reactPath: useCallback((id: string) => `/groups/${groupId}/chat/${id}/reaction`, [groupId]),
    unsendPath: useCallback((id: string) => `/groups/${groupId}/chat/${id}`, [groupId]),
    onRefused: setSendErr,
  });
  const onReaction = useCallback(
    (env: RealtimeEventEnvelope) => {
      const ev = env.event as { groupId?: unknown; messageId?: unknown; userId?: unknown; emoji?: unknown; was?: unknown };
      if (ev.groupId !== groupId || typeof ev.messageId !== 'string') return;
      const known = (v: unknown): MessageMark | null => (isMessageMark(v) ? v : null);
      actions.live(ev.messageId, { was: known(ev.was), now: known(ev.emoji), mine: ev.userId === user?.id });
    },
    [actions, groupId, user?.id],
  );
  useRealtimeEvent('group_reaction', onReaction);

  /** Put a message in the thread and send it behind that (`outbox`, above). */
  function post(body: string): void {
    setSendErr(null);
    outbox.send(body);
    scrollToBottom('smooth');
  }

  function send(): void {
    const body = text.trim();
    if (!body) return;
    setText('');
    post(body);
  }

  /** A greeting from the empty chat's card; then the box is where the conversation goes on. */
  function greet(greeting: string): void {
    post(greeting);
    rootRef.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
  }

  function openMute(): void {
    setMuteErr(null);
    setMuting(true);
  }

  /** Mutes the group's notifications for a while or until turned back on, or with null turns them on again. */
  async function setMute(mutedFor: GroupNotifyMute | null): Promise<void> {
    setMuteBusy(true);
    setMuteErr(null);
    const res = await client.put<GroupNotifications>(`/groups/${groupId}/notifications`, { mutedFor });
    setMuteBusy(false);
    if (!res.ok) {
      if (isOutOfGroup(res.error)) {
        setMuting(false);
        refusedOut();
      } else setMuteErr(describeError(res.error, t));
      return;
    }
    setMuting(false);
    setDetail((d) => (d ? { ...d, notifications: res.data } : d));
    setSaid(res.data.muted ? t('groups.notify.muted') : t('groups.notify.on'));
    // the list's muted bell follows
    announceGroupsChanged();
  }

  async function clear(scope: 'me' | 'everyone'): Promise<void> {
    setClearBusy(true);
    setClearErr(null);
    const res = await client.post<{ cleared?: GroupChatCleared }>(`/groups/${groupId}/chat/clear`, { for: scope });
    setClearBusy(false);
    if (!res.ok) {
      if (isOutOfGroup(res.error)) {
        setClearing(null);
        refusedOut();
      } else setClearErr(describeError(res.error, t));
      return;
    }
    setClearing(null);
    const now = res.data.cleared ?? null;
    if (now) setCleared(now);
    // what the server keeps from view goes from this one too (everything so far, when it did not say)
    setMessages((m) => (now ? sinceCleared(m ?? [], now) : []));
    setSaid(scope === 'me' ? t('groups.clear.doneMe') : t('groups.clear.doneEveryone'));
    refreshUnread();
    announceGroupsChanged();
  }

  // the group's real size; an older answer has only the roster to count
  const memberCount = detail?.memberCount ?? detail?.members?.length;
  const moderates = canModerateGroup(detail?.myRole ?? null);
  const shown = shownClear(cleared);
  // a send refused for a limit on the account, or a mute in this group: no greetings to tap
  const canPost = restrictionOf(sendErr) === null;
  // the owner or an admin, alone in the group: nobody else can be in it unless they are added
  const alone = detail !== null && moderates && (memberCount ?? 0) <= 1;

  return (
    <div className={`chat-thread${className ? ` ${className}` : ''}`} ref={rootRef}>
      <header className="chat-thread-head">
        {/* a page goes back to the list; a dock has no list to go back to */}
        {!onClose && (
          <Link to="/app/messages?group=" className="chat-back" aria-label={t('chat.backToGroups')}>
            <ArrowIcon size={18} />
          </Link>
        )}
        {outside ? (
          // out of the group there is no page of it to open: its name, when the reader may know it, and nothing to press
          <div className="ghead is-plain">
            {!(missing && !gone) && <GroupAvatar name={name} photoUrl={detail?.photoUrl} size={36} />}
            <span className="ghead-text">
              <span className="ghead-name" dir="auto" aria-current="page">
                {missing && !gone ? t('groups.title') : name}
              </span>
            </span>
          </div>
        ) : (
          // the group's picture and name open its page: who is in it, adding friends, and for the owner and admins, changing it
          <button type="button" className="ghead" aria-haspopup="dialog" title={t('groups.info')} onClick={() => setShowInfo(true)}>
            <GroupAvatar name={name} photoUrl={detail?.photoUrl} size={36} />
            <span className="ghead-text">
              <span className="ghead-name" dir="auto" aria-current="page">
                {name}
              </span>
              <span className="ghead-sub">
                {typeof memberCount === 'number' ? membersLine(t, memberCount, locale) : t('groups.members')}
              </span>
            </span>
          </button>
        )}
        {detail && !outside && (
          <OptionsMenu
            className="ghead-menu"
            label={t('groups.chatOptions')}
            items={[
              // only once the server says how the group buzzes this reader
              ...(detail.notifications?.muted
                ? [{ key: 'unmute', label: t('groups.notify.unmute'), icon: <BellIcon size={18} />, run: () => void setMute(null) }]
                : detail.notifications
                  ? [{ key: 'mute', label: t('groups.notify.mute'), icon: <BellSlashIcon size={18} />, run: openMute }]
                  : []),
              { key: 'me', label: t('groups.clear.forMe'), icon: <TrashIcon size={18} />, run: () => setClearing('me') },
              ...(moderates
                ? [{ key: 'everyone', label: t('groups.clear.forEveryone'), icon: <TrashIcon size={18} />, danger: true, run: () => setClearing('everyone') }]
                : []),
            ]}
          />
        )}
        {onClose && <CloseButton className="chat-dock-close is-inline" label={t('chat.closeWith', { name })} onClick={onClose} />}
      </header>

      <Modal open={showInfo && !outside} onClose={() => setShowInfo(false)} label={t('groups.info')}>
        {detail?.members && !outside && (
          <GroupInfo
            detail={detail}
            showRequests={openInfo}
            onChanged={loadDetail}
            // reloading the detail of a group you just left would only 403, so
            // leave it: a dock closes, a page goes back to the list
            onLeft={() => {
              setShowInfo(false);
              if (onClose) onClose();
              else navigateAway('/app/messages?group=');
            }}
          />
        )}
      </Modal>

      <Modal open={muting && !outside} onClose={() => setMuting(false)} label={t('groups.notify.mute')}>
        {muting && <MuteChoices busy={muteBusy} error={muteErr} onPick={(mutedFor) => void setMute(mutedFor)} />}
      </Modal>

      <Modal open={clearing !== null} onClose={() => setClearing(null)} label={clearing === 'everyone' ? t('groups.clear.forEveryone') : t('groups.clear.forMe')}>
        {clearing && (
          <GroupAsk
            title={clearing === 'me' ? t('groups.clear.meTitle') : t('groups.clear.everyoneTitle', { count: memberCount ?? 0 })}
            body={clearing === 'me' ? t('groups.clear.meBody') : t('groups.clear.everyoneBody')}
            action={clearing === 'me' ? t('groups.clear.meAction') : t('groups.clear.everyoneAction')}
            danger
            busy={clearBusy}
            error={clearErr}
            onCancel={() => setClearing(null)}
            onConfirm={() => void clear(clearing)}
          />
        )}
      </Modal>

      {!outside && <SafetyNote kind="group" />}
      <div className="chat-scroll">
        <div className="chat-messages" ref={scrollRef}>
          {messages === null || !detailTried ? (
            <ThreadSkeleton />
          ) : missing && !gone ? (
            <GroupMissing />
          ) : outside ? (
            <GroupOutside
              group={{ id: groupId, name, photoUrl: detail?.photoUrl }}
              banned={banned}
              gone={gone}
              onChanged={async () => {
                setGone(false);
                await loadDetail();
                void load();
              }}
            />
          ) : (
            <>
              {shown?.kind === 'everyone' && <ClearedLine by={shown.by} at={shown.at} mine={shown.by !== null && shown.by === user?.username} />}
              {thread.length === 0 ? (
                loadError ? (
                  <p className="muted chat-hint">{describeError(loadError, t)}</p>
                ) : (
                  <GroupWelcome
                    group={{ id: groupId, name, photoUrl: detail?.photoUrl }}
                    cleared={shown?.kind === 'me' ? shown : shown ? { kind: 'everyone' } : null}
                    canPost={canPost}
                    onGreet={greet}
                    onAddFriends={alone ? () => setAddingFriends(true) : undefined}
                  />
                )
              ) : (
                <MessageList
                  messages={thread}
                  myId={user?.id}
                  named
                  onOpenProfile={(userId, username) => openProfile({ kind: 'user', userId, username })}
                  onReport={setReporting}
                  renderBody={(m) => gifts.renderBody(m) ?? gameCardBody(m) ?? voiceBody(m, `/groups/${groupId}/chat`, user?.id, t('chat.someone'))}
                  renderEvent={gifts.renderEvent}
                  onRetry={(m) => outbox.retry(m.id)}
                  // taken back: its words return to the box, unless something else has been typed there since
                  onDiscard={(m) => {
                    const words = outbox.discard(m.id);
                    if (words) setText((now) => now || words);
                  }}
                  onReact={canPost && !outside ? (m, emoji) => actions.react(m, emoji) : undefined}
                  onUnsend={outside ? undefined : (m) => actions.unsend(m)}
                />
              )}
            </>
          )}
          {!outside && <TypingBubble names={typing} named />}
        </div>

        {!atBottom && !outside && messages !== null && messages.length > 0 && (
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
      <p className="sr-only" role="status">
        {said}
      </p>

      {!outside && gifts.notice}
      {/* turning notifications back on happens from the menu, so a failure to do it is said here */}
      {!outside && !muting && muteErr && (
        <div className="msg msg-error chat-senderr" role="alert">
          {muteErr}
        </div>
      )}
      {!outside && <SendError error={sendErr} describe={(e) => sendError(e, t)} className="chat-senderr" heldShownBeside />}
      <ReportSheet
        open={reporting !== null}
        onClose={() => setReporting(null)}
        target={{ targetType: 'group_message', targetId: reporting?.id ?? '' }}
        block={reporting ? { userId: reporting.senderId, name: reporting.username } : null}
        // an owner cannot leave (the server refuses), so is not offered it
        leaveGroup={detail && detail.myRole !== 'owner' ? { groupId, name } : null}
        onLeftGroup={() => (onClose ? onClose() : navigateAway('/app/messages?group='))}
      />
      {!outside && (
        <Composer
          value={text}
          onChange={(next) => {
            setText(next);
            if (next) signalTyping();
          }}
          onSubmit={send}
          placeholder={t('chat.messageTheGroup')}
          tools={
            <>
              {gifts.button}
              <ChatGameButton target={{ kind: 'group', groupId, groupName: name }} />
            </>
          }
        />
      )}
      {gifts.overlays}
      {detail && !outside && (
        <AddFriendsSheet
          open={addingFriends && moderates}
          groupId={groupId}
          groupName={name}
          memberIds={new Set((detail.members ?? []).map((m) => m.userId))}
          onClose={() => setAddingFriends(false)}
          onAdded={() => void loadDetail()}
        />
      )}
    </div>
  );
}
