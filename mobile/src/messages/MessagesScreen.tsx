import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { KeyboardController } from 'react-native-keyboard-controller';
import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { groupLimits, unreadLabel, type LettersHome, type LimitDetails } from '@kurda/shared';
import { PressableScale, Rise } from '../theme/MotionParts';
import { useListEntrance } from '../theme/animate';
import { refreshFelt } from '../feedback/haptics';
import { useAuth } from '../auth/AuthContext';
import { useAccountGate } from '../auth/AccountGate';
import type { TabNavigation } from '../navigation/rootStack';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { display } from '../theme/fonts';
import { ClayButton, ErrorRetry, GradientBackground, Segmented } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Chips } from '../theme/Chips';
import { RojRow } from '../roj/RojRow';
import { useRojOpen } from '../roj/store';
import { SearchField } from '../theme/SearchField';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { EmptyState } from '../theme/EmptyState';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useTabBarInset } from '../navigation/tabBarLayout';
import { useTabBarScroll } from '../navigation/tabBarScroll';
import { TabHeader } from '../navigation/TopBar';
import { ActionPill, HeaderButton } from '../navigation/HeaderButton';
import { useOpenSlide } from '../social/SocialSlide';
import { Avatar } from '../profile/Avatar';
import { TicketBadge } from '../play/Ticket';
import { GroupAvatar } from '../groups/GroupAvatar';
import { NewGroupSheet } from '../groups/NewGroupSheet';
import { PlusMenu } from '../theme/PlusMenu';
import { resolveDeepLink, type InboxItem } from '../notifications/inbox';
import { messagePreview, previewIcon } from '../chat/preview';
import type { Translate } from '../api/errors';
import { useKept } from '../api/kept';
import { CaringMessageDialog, type CaringMessage } from '../reports/CaringMessage';
import { useLeftGroups, type Group } from '../groups/api';
import { membersLine } from '../groups/memberCount';
import {
  KEPT_CHATS,
  FILTER_LABEL,
  MESSAGE_FILTERS,
  listTime,
  messageRows,
  type DirectConversation,
  type GroupConversation,
  type MessageFilter,
  type MessageRow,
} from './list';
import { useUnread } from './unread';
import { useHiddenByBlock } from '../social/blocks';
import { BirdBadge } from '../letters/LetterParts';
import { LETTERS_HOME_PATH } from '../letters/homePath';
import { useRealtimeListener } from '../realtime/RealtimeProvider';
import { NotificationList } from '../notifications/NotificationList';
import { MESSAGES_VIEWS, isMessagesView, type MessagesView } from '../navigation/tabs';
import { useParentalOff } from '../parental/supervision';
import { ParentalWallBody } from '../parental/ParentalNote';

/** The live events that change a row: a new message, a read receipt, a group's new message, and one unsent or removed. */
const LIST_EVENTS = new Set(['dm', 'dm_read', 'dm_unsent', 'group_msg', 'group_msg_deleted']);
/** How long the list waits after such an event, so a burst of them reads it once. */
const LIVE_RELOAD_MS = 400;

interface RequestRow {
  userId: string;
  username: string;
  displayName?: string | null;
  /** Their picture, as the server resolves it (an uploaded photo, else the avatar they chose). */
  avatarUrl?: string | null;
}

/**
 * Messages: every conversation, with one person or a group, and friend requests; and, in the switch at the top,
 * Activity, the notifications (notifications/NotificationList.tsx), with its unread count and its settings in the
 * corner where the conversations keep their "+".
 *
 * Requests are one row at the top ("Friend requests (2)") rather than rows among chats, since they are the one
 * thing waiting on the reader and would sink in a time-sorted list. The row of days from Home stands over them all.
 * While somebody is being looked for, only who was found is shown. Chats follow, newest first, unread in bold
 * with a count. The field filters what is loaded, and chips narrow to unread or groups. A moderator wellbeing
 * check is pinned above everything until read.
 *
 * New group is the two-people glyph beside the "+" (and the empty state's button). It asks for a name, then opens the
 * group's chat with the add-friends sheet, since groups are private and only their owner adds people.
 *
 * `view` opens the tab on one view (a notification's banner or push); the screen applies it once and calls
 * `onViewShown`. With chat switched off by a parent, the conversations give way to the parent's wall and Activity
 * stays.
 */
export function MessagesScreen({ view, onViewShown }: { view?: string; onViewShown?: () => void } = {}): React.JSX.Element {
  const { client } = useAuth();
  // A guest has no conversations and can start none, so the tab shows what an account opens (auth/AccountGate).
  const { isGuest, require } = useAccountGate();
  const navigation = useNavigation<TabNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const openSlide = useOpenSlide();
  const bottomInset = useTabBarInset();
  const tabScroll = useTabBarScroll();
  const { report, counts } = useUnread();
  const chatOff = useParentalOff('chat');

  const [shown, setShown] = useState<MessagesView>('messages');
  const viewShown = useEffectEvent(() => onViewShown?.());
  // Once per request: the caller clears the param it came with.
  useEffect(() => {
    if (!isMessagesView(view)) return;
    setShown(view);
    viewShown();
  }, [view]);

  // The first keyboard of the day takes a moment to come; a chat is next, so it is readied here.
  useEffect(() => KeyboardController.preload(), []);

  const [filter, setFilter] = useState<MessageFilter>('all');
  const [query, setQuery] = useState('');
  const [chats, setChats] = useKept<DirectConversation[] | null>(KEPT_CHATS, null);
  const [groups, setGroups] = useState<GroupConversation[]>([]);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [caringItems, setCaringItems] = useState<InboxItem[]>([]);
  // Letters by bird: your bird and your pen pals, for the row at the head of the list.
  const [letters, setLetters] = useState<LettersHome | null>(null);
  const [caring, setCaring] = useState<CaringMessage | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pulls, setPulls] = useState(0);
  const daysOpen = useRojOpen();
  // The conversations could not be loaded at all: say so and offer a retry, rather than "No messages yet".
  const [failed, setFailed] = useState(false);
  // Starting a group: the sheet, and the limit that could refuse it, counted from the reader's own groups as the server does.
  const [composing, setComposing] = useState(false);
  const [createLimit, setCreateLimit] = useState<LimitDetails | null>(null);
  // The header's "+" opened into its ways: a message, a group, or a friend's code.
  const [starting, setStarting] = useState(false);

  const listRef = useRef<FlatList<MessageRow>>(null);
  useScrollToTop(listRef);

  const load = useCallback(async () => {
    // Every one of these refuses guests, and chat a parent switched off, so the tab asks for none of it then.
    if (isGuest || chatOff) return;
    // Each shows as it arrives, so the conversations never wait for what stands around them.
    const requested = client.get<{ requests: RequestRow[] }>('/friends/requests').then((r) => {
      if (!r.ok) return;
      setRequests(r.data.requests);
      report({ requests: r.data.requests.length });
    });
    const cared = client.get<{ notifications: InboxItem[] }>('/me/notifications').then((n) => {
      if (n.ok) setCaringItems(n.data.notifications.filter((i) => !i.readAt && resolveDeepLink(i.data)?.screen === 'CaringMessage'));
    });
    const [c, g, gu, l] = await Promise.all([
      client.get<{ conversations: DirectConversation[] }>('/chat/conversations'),
      client.get<{ groups: Group[] }>('/me/groups'),
      client.get<{ unread: { groupId: string; unread: number }[] }>('/me/groups/unread'),
      // With the letters still to land, so listing them here never marks one as landed at the window (letters/homePath.ts).
      client.get<LettersHome>(LETTERS_HOME_PATH),
    ]);
    // A server from before letters answers with nothing to show: the row is simply not drawn.
    if (l.ok && Array.isArray(l.data?.penPals)) setLetters(l.data);
    const unreadByGroup = new Map((gu.ok ? gu.data.unread : []).map((u) => [u.groupId, u.unread]));
    const nextGroups: GroupConversation[] = g.ok
      ? g.data.groups
          .filter((x) => x.archivedAt === null)
          .map((x) => ({
            id: x.id,
            name: x.name,
            memberCount: x.memberCount,
            photoUrl: x.photoUrl ?? null,
            unread: unreadByGroup.get(x.id) ?? 0,
            lastMessage: x.lastMessage ?? null,
            lastKind: x.lastKind ?? null,
            lastAt: x.lastAt ?? null,
            lastFromMe: x.lastFromMe === true,
            lastSender: x.lastSender ?? null,
            muted: x.notificationsMuted === true,
          }))
      : [];
    setFailed(!c.ok);
    if (c.ok) setChats(c.data.conversations);
    setGroups(nextGroups);
    if (g.ok) setCreateLimit(groupLimits(g.data.groups).create);
    // The tab badge, from what was just loaded rather than fetched again.
    report({
      ...(c.ok ? { chats: c.data.conversations.reduce((sum, x) => sum + Math.max(0, x.unread), 0) } : {}),
      ...(gu.ok ? { groups: gu.data.unread.reduce((sum, x) => sum + Math.max(0, x.unread), 0) } : {}),
    });
    await Promise.all([requested, cared]);
  }, [client, report, isGuest, chatOff, setChats]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Kept up to date while open, as the website's list is.
  const liveReload = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (liveReload.current) clearTimeout(liveReload.current);
    },
    [],
  );
  useRealtimeListener(
    useCallback(
      (event) => {
        if (!LIST_EVENTS.has(event.type)) return;
        if (liveReload.current) clearTimeout(liveReload.current);
        liveReload.current = setTimeout(() => void load(), LIVE_RELOAD_MS);
      },
      [load],
    ),
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setPulls((n) => n + 1);
    await load();
    setRefreshing(false);
  }, [load]);

  const openCaring = useCallback(
    (item: InboxItem) => {
      const link = resolveDeepLink(item.data);
      if (link?.screen !== 'CaringMessage') return;
      setCaringItems((list) => list.filter((i) => i.id !== item.id));
      void client.post(`/me/notifications/${item.id}/read`);
      setCaring({ title: item.title, body: item.body, helplineUrl: link.helplineUrl });
    },
    [client],
  );

  const preview = useCallback(
    (chat: DirectConversation) => (chat.lastFromMe ? t('chat.lastFromYou', { preview: messagePreview(chat, t) }) : messagePreview(chat, t)),
    [t],
  );

  /*
   * Somebody just blocked, or a group just left, leaves the list at once (social/blocks.ts, groups/api.ts); the last
   * one gone leaves the list empty, with its empty state.
   */
  const blocked = useHiddenByBlock();
  const left = useLeftGroups();
  const shownChats = useMemo(() => chats && chats.filter((c) => !blocked.has(c.userId)), [chats, blocked]);
  const shownGroups = useMemo(() => groups.filter((g) => !left.has(g.id)), [groups, left]);
  const rows = useMemo(
    () => messageRows({ chats: shownChats ?? [], groups: shownGroups, filter, query, preview }),
    [shownChats, shownGroups, filter, query, preview],
  );
  // The first screenful of conversations rises in once, as the list arrives.
  const entering = useListEntrance(chats !== null && rows.length > 0);
  const unreadCount = useMemo(
    () => (shownChats ?? []).filter((c) => c.unread > 0).length + shownGroups.filter((g) => g.unread > 0).length,
    [shownChats, shownGroups],
  );

  /*
   * The conversation marks itself read as it opens, so its count leaves the row and the tab at once; the lists read on
   * coming back have the last word if that did not get through.
   */
  const open = (row: MessageRow) => {
    if (row.kind === 'direct') {
      const { userId, unread } = row.chat;
      if (unread > 0) {
        setChats((list) => list && list.map((c) => (c.userId === userId ? { ...c, unread: 0 } : c)));
        report((now) => ({ chats: Math.max(0, now.chats - unread) }));
      }
      navigation.navigate('Chat', { userId, username: row.chat.username, displayName: row.chat.displayName ?? null });
      return;
    }
    const { id, unread } = row.group;
    if (unread > 0) {
      setGroups((list) => list.map((g) => (g.id === id ? { ...g, unread: 0 } : g)));
      report((now) => ({ groups: Math.max(0, now.groups - unread) }));
    }
    navigation.navigate('GroupThread', { groupId: id, name: row.group.name });
  };

  const findFriends = () => navigation.navigate('Search');
  const newGroup = () => setComposing(true);
  const nothingAtAll = shownChats !== null && shownChats.length === 0 && shownGroups.length === 0;
  const typed = query.trim().length > 0;
  // Nothing to look through yet.
  const quiet = nothingAtAll && requests.length === 0;

  const header = (
    <View style={styles.listHead}>
      {caringItems.map((item) => (
        <PressableScale
          key={item.id}
          onPress={() => openCaring(item)}
          accessibilityRole="button"
          accessibilityLabel={item.title}
          style={[styles.pinned, { backgroundColor: colors.successFill, flexDirection: dir.row }]}
        >
          <Icon name="lifebuoy" size={22} color={colors.success} />
          <View style={styles.rowMain}>
            <Text style={[styles.rowName, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[styles.rowPreview, dir.free, { color: colors.textSecondary }]} numberOfLines={1}>
              {item.body}
            </Text>
          </View>
        </PressableScale>
      ))}

      {requests.length > 0 && filter !== 'groups' && !typed ? (
        <PressableScale
          onPress={() => navigation.navigate('FriendRequests')}
          accessibilityRole="button"
          accessibilityLabel={t('messages.requests', { count: requests.length })}
          testID="messages-requests"
          style={[styles.requests, { backgroundColor: colors.surface, flexDirection: dir.row }]}
        >
          <View style={styles.faces}>
            {requests.slice(0, 2).map((r, i) => (
              <View key={r.userId} style={[styles.face, i > 0 && styles.faceBehind, { borderColor: colors.surface }]}>
                <Avatar name={r.username} size={32} photoUrl={r.avatarUrl ?? undefined} />
              </View>
            ))}
            {/* Friend requests are tickets, as invites to play are: the glyph on the faces' corner. */}
            <View style={[styles.ticketBadge, dir.row === 'row-reverse' ? styles.ticketBadgeLeft : styles.ticketBadgeRight]}>
              <TicketBadge size={18} ring={colors.surface} />
            </View>
          </View>
          <View style={styles.rowMain}>
            <Text style={[styles.rowName, styles.unreadName, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
              {t('messages.requests', { count: requests.length })}
            </Text>
            <Text style={[styles.rowPreview, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
              {requests.map((r) => r.displayName ?? r.username).join(', ')}
            </Text>
          </View>
          <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} />
        </PressableScale>
      ) : null}

      {letters && filter !== 'groups' && !typed ? <LettersRow home={letters} onPress={() => navigation.navigate('Letters')} /> : null}
    </View>
  );

  const empty =
    chats === null && failed ? (
      <ErrorRetry onRetry={() => void load()} style={styles.error} />
    ) : chats === null ? (
      <ConversationsSkeleton />
    ) : typed ? (
      <Text style={[styles.note, { color: colors.textSecondary }]}>{t('messages.noMatch', { query: query.trim() })}</Text>
    ) : filter === 'unread' ? (
      <Text style={[styles.note, { color: colors.textSecondary }]}>{t('messages.noUnread')}</Text>
    ) : filter === 'groups' ? (
      <EmptyState title={t('groups.noGroupsYet')} body={t('groups.noGroupsBody')} action={{ label: t('groups.new'), onPress: newGroup }} />
    ) : (
      <EmptyState
        title={t('messages.empty')}
        body={t('messages.empty.body')}
        action={{ label: t('messages.findFriends'), onPress: findFriends }}
        secondary={{ label: t('groups.new'), onPress: newGroup }}
      />
    );

  /*
   * A guest's Messages: the same tab, title and pencil, with what an account opens instead of an empty list; the
   * pencil and the button both offer an account.
   */
  if (isGuest) {
    return (
      <GradientBackground>
        <TabHeader
          title={t('nav.messages')}
          action={<HeaderButton icon="compose" label={t('messages.new')} onPress={() => require('message')} />}
        />
        {/* Nothing here takes typing, but a keyboard still up from elsewhere must not swallow the first tap on the button. */}
        <ScrollView contentContainerStyle={[styles.list, { paddingBottom: bottomInset }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.guest} testID="messages-guest">
            <View style={[styles.guestMark, { backgroundColor: colors.controlTrack }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Icon name="send" size={30} tone="primary" />
            </View>
            <Text style={[styles.guestTitle, { color: colors.textPrimary }]} accessibilityRole="header">
              {t('guest.messages.title')}
            </Text>
            <Text style={[styles.guestBody, { color: colors.textSecondary }]}>{t('guest.messages.body')}</Text>
            <ClayButton
              label={t('guest.createAccount')}
              tone="primary"
              size="large"
              onPress={() => navigation.navigate('ClaimAccount')}
              style={styles.guestAction}
            />
          </View>
        </ScrollView>
      </GradientBackground>
    );
  }

  const activity = shown === 'activity';
  return (
    <GradientBackground>
      {/* The tab's name and its one action stay at the top, in reach however far the list goes: a new conversation, or Activity's settings. */}
      <TabHeader
        title={t('nav.messages')}
        action={
          activity ? (
            <HeaderButton icon="gear" label={t('settings.notifications')} onPress={() => navigation.navigate('Notifications')} testID="activity-settings" />
          ) : chatOff ? null : (
            <ActionPill>
              <HeaderButton icon="people-add" label={t('groups.new')} onPress={newGroup} testID="messages-new-group" />
              <HeaderButton icon="plus" label={t('messages.new')} onPress={() => setStarting(true)} testID="messages-plus" />
            </ActionPill>
          )
        }
      />
      <View style={styles.views}>
        <Segmented
          options={MESSAGES_VIEWS}
          value={shown}
          onChange={setShown}
          labelOf={(v) => t(v === 'activity' ? 'messages.activity' : 'nav.messages')}
          countOf={(v) => (v === 'activity' && counts.notifications > 0 ? counts.notifications : null)}
          size="large"
        />
      </View>
      <PlusMenu
        visible={starting}
        title={t('messages.new')}
        onClose={() => setStarting(false)}
        testID="messages-ways"
        items={[
          { key: 'message', label: t('messages.new'), art: <Icon name="compose" size={24} tone="primary" />, onPress: openSlide, testID: 'messages-way-message' },
          { key: 'group', label: t('groups.new'), art: <Icon name="people-add" size={24} tone="primary" />, onPress: newGroup, testID: 'messages-way-group' },
          {
            key: 'scan',
            label: t('friendCode.scan'),
            art: <Icon name="scan" size={24} tone="primary" />,
            onPress: () => navigation.navigate('ScanCode'),
            testID: 'messages-way-scan',
          },
        ]}
      />

      {activity ? (
        <NotificationList bottom={bottomInset} onScroll={tabScroll} />
      ) : chatOff ? (
        <ParentalWallBody part="chat" />
      ) : (
        <FlatList
          ref={listRef}
          onScroll={tabScroll}
          scrollEventThrottle={64}
          data={rows}
          keyExtractor={(r) => r.key}
          renderItem={({ item, index }) => (
            <Rise delay={entering(index)}>
              <ConversationRow row={item} locale={locale} preview={preview} onPress={() => open(item)} />
            </Rise>
          )}
          ListHeaderComponent={
            <>
              {quiet ? null : (
                <View style={styles.head}>
                  <SearchField value={query} onChangeText={setQuery} label={t('messages.search')} returnKeyType="done" />
                </View>
              )}
              {daysOpen && !typed ? (
                <View style={styles.days}>
                  <RojRow
                    refreshKey={pulls}
                    onPerson={(f) => navigation.navigate('Chat', { userId: f.userId, username: f.username, displayName: f.displayName ?? null })}
                  />
                </View>
              ) : null}
              {quiet ? null : (
                <View style={styles.head}>
                  <Chips
                    options={MESSAGE_FILTERS}
                    value={filter}
                    onChange={setFilter}
                    labelOf={(f) => t(FILTER_LABEL[f])}
                    countOf={(f) => (f === 'unread' && unreadCount > 0 ? unreadCount : null)}
                  />
                </View>
              )}
              {header}
            </>
          }
          ListEmptyComponent={empty}
          contentContainerStyle={[styles.list, { paddingBottom: bottomInset }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshFelt(refresh)} tintColor={colors.textSecondary} />}
          showsVerticalScrollIndicator={false}
        />
      )}
      <CaringMessageDialog message={caring} onClose={() => setCaring(null)} />
      <NewGroupSheet
        open={composing}
        limit={createLimit}
        onClose={() => setComposing(false)}
        onCreated={(id, name) => {
          setComposing(false);
          // On to its chat, where the sheet for adding friends opens by itself.
          navigation.navigate('GroupThread', { groupId: id, name, addFriends: true });
        }}
      />
    </GradientBackground>
  );
}

/** One conversation: who, the last line, when, and unread state shown three ways (bold name, count, announced), not by colour alone. */
function ConversationRow({
  row,
  locale,
  preview,
  onPress,
}: {
  row: MessageRow;
  locale: string;
  preview: (chat: DirectConversation) => string;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  const unread = row.unread > 0;
  const line = row.kind === 'direct' ? preview(row.chat) : groupLine(row.group, t, locale);
  // A gift or a game has no words of its own: its mark goes before the line that stands in for them.
  const mark = previewIcon((row.kind === 'direct' ? row.chat.lastKind : row.group.lastKind) ?? undefined);
  const when = listTime(row.at, locale);
  const named = unread ? t('messages.unreadLabel', { name: row.name, count: digits(unreadLabel(row.unread)) }) : row.name;
  const muted = row.kind === 'group' && row.group.muted === true;
  const label = row.kind === 'direct' && row.chat.online ? t('feed.friends.online', { name: named }) : muted ? `${named}, ${t('groups.notify.muted')}` : named;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${line}`}
      testID={`conversation-${row.key}`}
      style={({ pressed }) => [styles.row, { flexDirection: dir.row }, pressed && { backgroundColor: colors.controlTrack }]}
    >
      {row.kind === 'direct' ? (
        <View>
          <Avatar name={row.name} size={52} photoUrl={row.chat.avatarUrl ?? undefined} />
          {row.chat.online ? (
            <View style={[styles.online, { backgroundColor: colors.success, borderColor: colors.background }]} testID={`online-${row.key}`} />
          ) : null}
        </View>
      ) : (
        // A group in its rounded square, so it is never mistaken for a person with that name.
        <GroupAvatar name={row.name} size={52} photoUrl={row.group.photoUrl} />
      )}
      <View style={styles.rowMain}>
        <View style={[styles.rowTop, { flexDirection: dir.row }]}>
          <Text
            style={[styles.rowName, dir.text, unread && styles.unreadName, { color: colors.textPrimary }]}
            numberOfLines={1}
          >
            {row.name}
          </Text>
          {when ? <Text style={[styles.when, { color: unread ? colors.textPrimary : colors.textSecondary }]}>{when}</Text> : null}
        </View>
        <View style={[styles.rowTop, { flexDirection: dir.row }]}>
          {mark ? <Icon name={mark} size={14} color={unread ? colors.textPrimary : colors.textSecondary} /> : null}
          <Text
            style={[styles.rowPreview, dir.free, { color: unread ? colors.textPrimary : colors.textSecondary }]}
            numberOfLines={1}
          >
            {line}
          </Text>
          {/* a muted group: its bell crossed out, and its count in grey, as it will not buzz the phone */}
          {muted ? <Icon name="bell-slash" size={16} color={colors.textSecondary} /> : null}
          {unread ? (
            <View style={[styles.count, { backgroundColor: muted ? colors.textSecondary : colors.primary }]} testID={muted ? `muted-count-${row.key}` : undefined}>
              <Text style={[styles.countText, { color: muted ? colors.background : colors.textOnPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                {digits(unreadLabel(row.unread))}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

/** A group's last line: who wrote its newest message and what, or how many are in it while nothing has been said. */
function groupLine(group: GroupConversation, t: Translate, locale: string): string {
  if (!group.lastKind) return membersLine(t, group.memberCount, locale);
  const said = messagePreview({ lastMessage: group.lastMessage ?? '', lastKind: group.lastKind }, t);
  if (group.lastFromMe) return t('chat.lastFromYou', { preview: said });
  return group.lastSender ? t('chat.lastFrom', { name: group.lastSender, preview: said }) : said;
}

/** The loading placeholder: grey conversation rows at the real size (52 pt picture, name and time, last message), as many as fit. */
function ConversationsSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const { height } = useWindowDimensions();
  const count = Math.max(4, Math.ceil(height / 72));
  const start = { alignItems: dir.row === 'row-reverse' ? 'flex-end' : 'flex-start' } as const;
  return (
    <View accessibilityLabel={t('common.loading')}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.row, { flexDirection: dir.row }]}>
          <Skeleton width={52} height={52} radius={radii.pill} />
          <View style={styles.rowMain}>
            <View style={[styles.rowTop, { flexDirection: dir.row }]}>
              <SkeletonText size={typography.sizes.text} width={i % 2 ? '42%' : '56%'} style={[styles.flex, start]} />
              <SkeletonText size={typography.sizes.text} width={36} />
            </View>
            <SkeletonText size={typography.sizes.text} width={i % 3 === 1 ? '58%' : '78%'} style={start} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * The way into letters by bird (letters/LettersScreen) at the head of the conversations, as on the web: your bird
 * and a few words on what is new (a bird at your window, a letter to answer, your bird out), or what letters are.
 */
function LettersRow({ home, onPress }: { home: LettersHome; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  const unread = home.penPals.reduce((n, p) => n + p.unread, 0);
  const waiting = home.penPals.find((p) => p.yourTurn);
  // A bird at your window waits for you first, then a pen pal's letter, then your own bird out.
  const visitor = home.visitor ?? null;
  const line = visitor
    ? t('letters.visitor.title', { name: visitor.person.name })
    : waiting
      ? t('letters.row.yourTurn', { name: waiting.person.name })
      : home.out
        ? t('letters.out.title')
        : t('letters.row.invite');
  // Drawn as an unread conversation is while a bird or a letter waits on you.
  const lit = unread > 0 || visitor !== null;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('letters.title')}, ${line}`}
      testID="messages-letters"
      style={[styles.requests, { backgroundColor: colors.surface, flexDirection: dir.row }]}
    >
      <View style={styles.faces}>
        <BirdBadge bird={home.bird} size={40} />
      </View>
      <View style={styles.rowMain}>
        <Text style={[styles.rowName, lit && styles.unreadName, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
          {t('letters.title')}
        </Text>
        <Text style={[styles.rowPreview, dir.text, { color: visitor ? colors.textPrimary : colors.textSecondary }]} numberOfLines={1}>
          {line}
        </Text>
      </View>
      {unread > 0 ? (
        <View style={[styles.count, { backgroundColor: colors.primary }]}>
          <Text style={[styles.countText, { color: colors.textOnPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
            {digits(unreadLabel(unread))}
          </Text>
        </View>
      ) : null}
      <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // The switch between the conversations and Activity, inside the page's gutter under its name.
  views: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  // The page's gutter, inside the list's own narrower one.
  head: { paddingHorizontal: layout.gutter - spacing.sm, paddingBottom: spacing.sm },
  // Out through the list's own gutter, so the cards run to the screen's edge.
  days: { marginHorizontal: -spacing.sm, paddingBottom: spacing.sm },
  list: { paddingHorizontal: spacing.sm, paddingTop: spacing.xs },
  listHead: { gap: spacing.sm, paddingHorizontal: spacing.sm, marginBottom: spacing.xs },
  error: { paddingTop: spacing.xxl },
  note: { textAlign: 'center', fontSize: typography.sizes.text, marginTop: spacing.xl, paddingHorizontal: layout.gutter },

  pinned: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, padding: spacing.ms },
  requests: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.ms, minHeight: MIN_TOUCH_TARGET + 12 },
  faces: { flexDirection: 'row', width: 52, justifyContent: 'center' },
  face: { borderRadius: radii.pill, borderWidth: 2 },
  faceBehind: { marginLeft: -14 },
  ticketBadge: { position: 'absolute', bottom: -4 },
  ticketBadgeRight: { right: 0 },
  ticketBadgeLeft: { left: 0 },

  row: {
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: 72,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
  },
  rowMain: { flex: 1, gap: 2 },
  rowTop: { alignItems: 'center', gap: spacing.sm },
  rowName: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  unreadName: { fontWeight: typography.weights.bold },
  rowPreview: { flex: 1, fontSize: typography.sizes.text },
  when: { fontSize: typography.sizes.text },
  // The same dot as on the conversation's header face, scaled to the row's larger face.
  online: { position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, borderRadius: radii.pill, borderWidth: 2 },
  count: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  countText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // A guest's tab: the offer, centred under the title with room above it.
  guest: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingTop: spacing.xl },
  guestMark: { width: 64, height: 64, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  guestTitle: { ...display(typography.sizes.text), textAlign: 'center' },
  guestBody: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center', maxWidth: 300 },
  guestAction: { alignSelf: 'stretch', marginTop: spacing.sm },
});
