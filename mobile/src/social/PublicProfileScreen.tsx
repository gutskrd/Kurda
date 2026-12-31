import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Share, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Alert } from '../theme/Alert';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { useAccountGate } from '../auth/AccountGate';
import { useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { AsyncBoundary } from '../net/AsyncBoundary';
import type { RootNavigation } from '../navigation/rootStack';
import { useInTime } from '../theme/useInTime';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useLargeText } from '../a11y/useFontScale';
import { ClayButton, GradientBackground } from '../theme/glass';
import { VisitGarden } from '../garden/ProfileGarden';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { HeaderMenu } from '../navigation/HeaderButton';
import { ActionMenu } from '../theme/ActionMenu';
import type { SheetAction } from '../theme/actionSheet';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { SITE_ORIGIN } from '../feed/api';
import { followLabel } from './format';
import { useEndings } from './FriendMenu';
import { MentionText } from './MentionText';
import { useMentionsOf, useTakeOut } from './mentions';
import { useFollow, type Followed } from './useFollow';
import { knownTier } from '../leagues/format';
import { badgesInOrder, doesFollow, hasAsked, isFollowedBy, type FriendStatus, type ProfileBadge, type ProfileCounts, type ProfileLeague, type ProfileWordTag, type ShowcaseBadge, type GardenGlimpse, type KurdishSign, type Mention, type RojSign } from '@kurda/shared';
import { DressedFace, wearsFrame } from '../profile/DressedFace';
import { Avatar } from '../profile/Avatar';
import { ActivityGrid, ActivityTabs, ProfileActivitySkeleton, nearEnd, useProfileActivity } from '../profile/ProfileActivity';
import { PROFILE_FRIENDS_SHOWN, ProfileFriends, ProfileFriendsSkeleton, type FriendOf } from '../profile/ProfileFriends';
import { ProfileFacts } from '../profile/ProfileFacts';
import { usePeopleFacts } from '../profile/usePeopleFacts';
import { aboutOf, AboutAccount } from '../profile/AboutAccount';
import { FACE, FRAMED, ProfileHead, ProfileHeadSkeleton } from '../profile/ProfileHead';
import { DayFace } from '../roj/DayFace';
import { BadgePill, BadgePillSkeleton } from '../profile/BadgeRow';
import { CollectionSheet } from '../profile/CollectionSheet';
import type { LevelInfo, ProfileBackground, ProfileIcon } from '../profile/types';
import type { ProfileSections } from '../profile/sections';
import { useMemories } from '../roj/memories';
import { MemoriesRow } from '../roj/MemoriesRow';
import { useReport } from '../reports/ask';
import { useBlock } from './blocks';
import { useRealtimeListener } from '../realtime/RealtimeProvider';
import { useI18n } from '../i18n/I18nContext';
import { PlayWithButton } from '../play/PlayWithButton';
import { useAnnouncer } from '../stories/ui';
import { useDirection } from '../reports/direction';
import { usePageWidth } from '../theme/pageWidth';
import { Icon } from '../theme/Icon';
import { ParentalNote } from '../parental/ParentalNote';
import { useParentalOff } from '../parental/supervision';
import { atHandle } from '../profile/handle';
import { met } from './openPerson';

interface Profile {
  userId: string;
  /** While they have a day the reader may open. */
  day?: RojSign;
  username: string;
  displayName: string | null;
  /** What they say about themselves, and where they are from: sent with a profile you may see. */
  bio?: string | null;
  /** The people it calls; absent where it calls nobody. */
  bioMentions?: Mention[];
  country?: string | null;
  /** The year they joined; absent on an older server. */
  joinedYear?: number;
  /** "Kurdish and you", sent to friends of someone who shows it. */
  kurdishSign?: KurdishSign | null;
  /** The server resolves this (uploaded photo, else chosen avatar). */
  avatarUrl?: string | null;
  friendStatus: FriendStatus;
  private: boolean;
  /** Their account is private: following them is asked for. */
  asks?: boolean;
  /** Their posts, followers and whom they follow; null for a private profile, but for the front of a private account. */
  counts?: ProfileCounts | null;
  /** Their XP as older servers sent it; current ones send it inside `level`. */
  xp?: number;
  /** Their level and the XP behind it: where their XP is, on a profile you may see. */
  level?: LevelInfo | null;
  streak?: number;
  /** Their league tier, or null for someone not in the leagues (never a made-up "bronze"). */
  tier?: string | null;
  league?: ProfileLeague | null;
  /** The background behind their picture and the icon on its shoulder, while they may wear them; null for none. */
  background?: ProfileBackground | null;
  icon?: ProfileIcon | null;
  /** Whether they are a Hevalo+ member: the gold seal beside their name. */
  premium?: boolean;
  /** The season frame they wear round their avatar. */
  frameSku?: string | null;
  /** The picture of a frame from the shop; a season frame is drawn from its SKU. */
  frameUrl?: string | null;
  /** The word tag worn by the name, while it is owned. */
  tag?: ProfileWordTag | null;
  /** Badges earned (and the legacy tournament win). */
  achievements?: number;
  /** The three badges they chose to show. */
  badges?: ShowcaseBadge[];
  /** Every badge they earned, newest first; absent on an older server. */
  earnedBadges?: ProfileBadge[];
  /** Which activity sections they let people see; null when private. */
  sections?: ProfileSections | null;
  /** Their garden as it stands today; null when private, absent on a server without gardens. */
  garden?: GardenGlimpse | null;
}

/**
 * Somebody else's profile: who they are first (their sky and face, the name they chose, where they are from, their
 * bio), then the one thing most people came to do as the filled button (write to a friend, follow anybody else), then
 * what they made. Ending a friendship is behind the friend's own button; sharing, reporting and blocking behind the ⋯ in
 * the top bar.
 */
export function PublicProfileScreen({ userId, onExit }: { userId: string; onExit: () => void }) {
  const { client } = useAuth();
  // Anyone's profile is open to a guest; writing to or following them needs an account (auth/AccountGate).
  const { require } = useAccountGate();
  // A supervised teen whose parent turned friends off is told so where the button would be.
  const friendsOff = useParentalOff('friends');
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t } = useI18n();
  // In right-to-left languages the numbers start on the right, as reading does.
  const dir = useDirection();
  const windowWidth = usePageWidth();
  const large = useLargeText();
  const [profile, setProfile] = useKept<Profile | null>(`profile:${userId}`, null);
  // Who they know, read with the profile so the line arrives with the rest.
  const memories = useMemories(userId);
  const [circle, setCircle] = useKept<{ friends: FriendOf[]; total: number }>(`profile:${userId}:friends`, { friends: [], total: 0 });
  // The page comes with the memories in it, which stand over the posts.
  const { waiting } = useInTime(profile !== null, memories.asking);
  // Gone or hidden from you, or an account that is suspended or banned, which is said as that.
  const [notFound, setNotFound] = useState<false | 'profile' | 'account'>(false);
  const report = useReport({ onBlocked: onExit });
  // Their collection: badges, icons and gifts, opened from the row beside the handle.
  const [collecting, setCollecting] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const { announce, region } = useAnnouncer();
  const blockNow = useBlock();

  const load = useCallback(() => {
    const id = encodeURIComponent(userId);
    void Promise.all([
      client.get<Profile>(`/users/${id}`),
      client.get<{ friends: FriendOf[]; total?: number }>(`/users/${id}/friends?limit=${PROFILE_FRIENDS_SHOWN}`),
    ]).then(([res, f]) => {
      // An API that predates paging sends no total; it sent every friend.
      const friends = f.ok ? (f.data.friends ?? []) : [];
      if (f.ok) setCircle({ friends, total: f.data.total ?? friends.length });
      if (res.ok) {
        setProfile(res.data);
        setError(null);
      } else if (res.error.kind === 'client' && res.error.status === 404) {
        // Genuinely unavailable, as distinct from offline or a server error.
        setProfile(null);
        setNotFound(res.error.code === 'ACCOUNT_UNAVAILABLE' ? 'account' : 'profile');
      } else {
        setError(res.error);
      }
    });
  }, [client, userId, setCircle, setProfile]);

  useFocusEffect(useCallback(() => load(), [load]));
  // They followed or stopped while this page was open: the server pings, and the button follows at once.
  useRealtimeListener((event) => {
    if (event.type === 'friends_changed') load();
  });

  const following = useFollow(
    useCallback(
      (id: string, now: FriendStatus) => {
        if (id !== userId) return;
        setProfile((p) => p && { ...p, friendStatus: now, counts: countsAfter(p.counts, p.friendStatus, now) });
        // Being friends opens what only friends see.
        load();
      },
      [userId, setProfile, load],
    ),
  );
  const person: Followed = { userId, name: profile?.displayName ?? profile?.username ?? '', status: profile?.friendStatus ?? 'none', asks: profile?.asks };
  const status = following.standing(person);
  const endings = useEndings(person, following);

  // Friends from this tap on, which is worth saying; not on arriving at somebody who already was one.
  const lastStatus = useRef(status);
  useEffect(() => {
    const before = lastStatus.current;
    lastStatus.current = status;
    if (before === 'follower' && status === 'friends') announce(t('friends.nowFriends', { name: person.name }));
  }, [status, announce, t, person.name]);

  // Named as the menu names them: the name they chose, else their handle.
  const { name } = person;
  const block = useCallback(() => {
    Alert.alert(t('moderation.blockWhoTitle', { name }), t('moderation.blockNote'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('moderation.block'),
        style: 'destructive',
        onPress: () => {
          // Blocked: their profile is gone for you at once; a refusal (at the block limit) is said wherever you are.
          blockNow(userId);
          onExit();
        },
      },
    ]);
  }, [blockNow, userId, onExit, t, name]);

  /** Their profile's address, as anybody can open it: the same link the website shares. */
  const share = useCallback(() => {
    if (!profile) return;
    void Share.share({ message: t('profile.shareMessage', { name, url: `${SITE_ORIGIN}/app/users/${profile.userId}` }) }).catch(() => undefined);
  }, [profile, name, t]);

  const mentions = useMentionsOf('bio', userId, profile?.bioMentions);
  const takeOut = useTakeOut('bio', userId, profile?.bioMentions);
  /** A profile that is not the reader's to see says nothing more behind the dots either. */
  const open = profile != null && !profile.private;
  /** The menu about them: everything but the one thing most people came to do. */
  const moreActions = useMemo<SheetAction[]>(
    () => [
      { label: t('profile.share'), symbol: 'square.and.arrow.up', onPress: share },
      ...(open ? [{ label: t('profile.about'), symbol: 'person.crop.circle', onPress: () => setAboutOpen(true) }] : []),
      ...(takeOut ? [{ label: t('mention.takeOut'), symbol: 'at', onPress: takeOut }] : []),
      // A friend's are behind their own button, and following is stopped by its button.
      ...(status === 'follower' ? endings : []),
      { label: t('moderation.report'), symbol: 'flag', onPress: () => report({ target: { type: 'user', userId }, name, blockable: { userId, name } }) },
      { label: t('moderation.block'), symbol: 'nosign', destructive: true, onPress: block },
    ],
    [status, open, share, takeOut, endings, report, userId, name, block, t],
  );
  // Nothing to end, report or block about yourself.
  const menu =
    profile && profile.friendStatus !== 'self' ? (
      <HeaderMenu label={t('moderation.moreAbout', { name })} title={name} actions={moreActions} cancel={t('common.cancel')} testID="profile-more" />
    ) : null;

  // What they posted and played, for a profile you may see; the tabs stay under the top bar while the grid scrolls.
  const activity = useProfileActivity({ userId: profile && !profile.private ? profile.userId : null, sections: profile?.sections });
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    if (nearEnd(e)) activity.more();
  };

  // The posts stand right under the head, which the page scrolls past to them.
  const page = useRef<ScrollView>(null);
  const postsAt = useRef(0);
  // The number moves with the button, before the server has answered.
  const counts = profile?.private && !profile.asks ? null : countsAfter(profile?.counts, person.status, status);
  const facts = usePeopleFacts({ userId, name }, counts ?? null, () => page.current?.scrollTo({ y: postsAt.current, animated: true }), profile?.private === true);

  if (notFound) {
    return (
      <GradientBackground>
        <View style={styles.screen}>
          <Header onExit={onExit} />
          <View style={styles.centered}><Text style={[styles.dim, { color: colors.textSecondary }]}>{t(notFound === 'account' ? 'account.unavailable' : 'profile.unavailable')}</Text></View>
        </View>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <View style={styles.screen}>
        <Header onExit={onExit} right={menu} />
        <ScrollView
          ref={page}
          testID="profile-page"
          contentContainerStyle={styles.scroll}
          // Runs to the screen's edges, so the banner, the tabs and the grid can; the words keep the page's gutter.
          showsVerticalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={64}
          stickyHeaderIndices={[1]}
        >
          <View
            onLayout={(e) => {
              postsAt.current = e.nativeEvent.layout.height;
            }}
          >
            <AsyncBoundary loading={!profile || waiting} error={!profile ? error : null} onRetry={load} skeleton={<PublicProfileSkeleton userId={userId} width={windowWidth} />}>
              {() => {
                if (!profile) return null;
                const framed = wearsFrame(profile);
                const labelKey = status === 'friends' ? null : followLabel(status);
                const shownName = profile.displayName ?? profile.username;
                const league = profile.league ?? (knownTier(profile.tier) ? { tier: knownTier(profile.tier)! } : null);
                return (
                  <>
                    <ProfileHead
                      width={windowWidth}
                      background={profile.background}
                      face={
                        <DayFace userId={userId} name={shownName} sign={profile.day} size={framed ? FRAMED : FACE}>
                          <DressedFace look={profile}>
                            <Avatar name={shownName} size={FACE} photoUrl={profile.avatarUrl} />
                          </DressedFace>
                        </DayFace>
                      }
                      framed={framed}
                      stats={counts ? <ProfileFacts facts={facts} head testID="profile-facts" /> : undefined}
                      name={shownName}
                      premium={profile.premium}
                      tag={profile.private ? null : profile.tag}
                      handle={atHandle(profile.username)}
                      handleAside={
                        profile.private ? null : (
                          <BadgePill
                            league={knownTier(league?.tier)}
                            garden={profile.garden}
                            badges={badgesInOrder(profile.badges, profile.earnedBadges)}
                            own={profile.friendStatus === 'self'}
                            title={profile.friendStatus === 'self' ? t('collection.title.own') : t('collection.title.other', { name: shownName })}
                            onOpen={() => setCollecting(true)}
                          />
                        )
                      }
                      actions={
                        profile.friendStatus !== 'self' ? (
                          <View style={styles.actions}>
                            <View style={[styles.actions, styles.wraps, { flexDirection: dir.row }]}>
                              {status === 'friends' ? (
                                <>
                                  {/* In large letters "Message" has a row of its own, over the other two. */}
                                  <View style={[styles.action, large && styles.wholeRow]}>
                                    <ClayButton
                                      label={t('profile.message')}
                                      icon="send"
                                      tone="primary"
                                      size="large"
                                      onPress={() => require('message') && navigation.navigate('Chat', { userId: profile.userId, username: profile.username, displayName: profile.displayName ?? null })}
                                    />
                                  </View>
                                  {/* A challenge is any game, through the invite sheet. */}
                                  <View style={styles.action}>
                                    <PlayWithButton friendId={profile.userId} name={shownName} />
                                  </View>
                                  <FriendButton name={shownName} endings={endings} />
                                </>
                              ) : null}
                              {labelKey && friendsOff && !doesFollow(status) ? (
                                // A parent turned friends off: a calm line where the button would be.
                                <View style={styles.action}>
                                  <ParentalNote part="friends" />
                                </View>
                              ) : labelKey || status === 'blocked' ? (
                                <View style={styles.action}>
                                  <ClayButton
                                    label={t(labelKey ?? 'profile.blocked')}
                                    icon={status === 'none' || status === 'follower' ? 'user-plus' : undefined}
                                    // Following or asked already: a tap stops it, which is no invitation, so it stays quiet.
                                    tone={doesFollow(status) || hasAsked(status) || !labelKey ? 'neutral' : 'primary'}
                                    size="large"
                                    disabled={!labelKey}
                                    onPress={() => (doesFollow(status) || hasAsked(status) ? following.stop(person) : following.follow(person))}
                                    testID="profile-follow"
                                  />
                                </View>
                              ) : null}
                            </View>
                            {/* A friend's garden is theirs to show: one tap in, to look round and water. */}
                            {status === 'friends' && profile.garden && profile.garden.things.length > 0 ? (
                              <VisitGarden garden={profile.garden} onPress={() => navigation.navigate('FriendGarden', { userId: profile.userId })} />
                            ) : null}
                          </View>
                        ) : null
                      }
                    >
                      {isFollowedBy(status) ? (
                        <Text style={[styles.followsYou, { alignSelf: dir.rtl ? 'flex-end' : 'flex-start', color: colors.textPrimary, backgroundColor: colors.controlTrack }]}>
                          {t('follow.you')}
                        </Text>
                      ) : null}
                      {/* Their own words: the one part of a profile that is not a number. */}
                      {(!profile.private || profile.asks) && profile.bio ? <MentionText text={profile.bio} mentions={mentions} look={{ color: colors.accentText }} style={[styles.bio, dir.own, { color: colors.textPrimary }]} /> : null}
                      {profile.private && !profile.asks ? (
                        <View style={[styles.private, { flexDirection: dir.row }]}>
                          <Icon name="lock" size={15} tone="secondary" grows />
                          <Text style={[styles.dim, dir.text, { color: colors.textSecondary }]}>{t('profile.private')}</Text>
                        </View>
                      ) : null}
                      {profile.private ? null : <ProfileFriends of={{ userId, name: shownName }} friends={circle.friends} total={circle.total} />}
                    </ProfileHead>
                    {profile.private && profile.asks ? <ClosedAccount name={shownName} waiting={hasAsked(status)} /> : null}
                    {profile.private ? null : <MemoriesRow of={memories} name={profile.displayName || profile.username} own={profile.friendStatus === 'self'} />}

                    {profile.private ? null : (
                      <AboutAccount
                        visible={aboutOpen}
                        onClose={() => setAboutOpen(false)}
                        person={aboutOf(profile)}
                      />
                    )}
                    {profile.private ? null : (
                      <CollectionSheet
                        visible={collecting}
                        onClose={() => setCollecting(false)}
                        owner={{
                          userId: profile.userId,
                          name: shownName,
                          own: profile.friendStatus === 'self',
                          league,
                          garden: profile.garden,
                          showcase: profile.badges,
                          earned: profile.earnedBadges,
                        }}
                      />
                    )}
                  </>
                );
              }}
            </AsyncBoundary>
          </View>
          <View style={styles.bleed}>{profile && !waiting ? <ActivityTabs activity={activity} width={windowWidth} /> : null}</View>
          <View style={styles.bleed}>{profile && !waiting ? <ActivityGrid activity={activity} width={windowWidth} /> : <ProfileActivitySkeleton width={windowWidth} />}</View>
        </ScrollView>
      </View>
      {region}
    </GradientBackground>
  );
}

/** The profile while it loads, in the shape it arrives in: the same three figures as every profile. */
function PublicProfileSkeleton({ userId, width }: { userId: string; width: number }): React.JSX.Element {
  const { t } = useI18n();
  const [shown] = useState(() => met(userId));
  const name = shown?.displayName || shown?.username;
  const dir = useDirection();
  const figures = usePeopleFacts(NOBODY, null, () => undefined);
  return (
    <View accessibilityLabel={t('common.loading')}>
      <ProfileHeadSkeleton
        width={width}
        face={name ? <Avatar name={name} size={FACE} photoUrl={shown?.avatarUrl} /> : undefined}
        name={name}
        handle={shown?.username ? atHandle(shown.username) : null}
        stats={<ProfileFacts facts={figures} head />}
        handleAside={<BadgePillSkeleton />}
        actions={
          <View style={[styles.actions, { flexDirection: dir.row }]}>
            <Skeleton height={LARGE_BUTTON} radius={radii.pill} style={styles.action} />
            <Skeleton height={LARGE_BUTTON} radius={radii.pill} style={styles.action} />
          </View>
        }
      >
        <SkeletonText size={typography.sizes.text} width={112} />
        <View>
          <SkeletonText size={typography.sizes.text} lineHeight={styles.bio.lineHeight} />
          <SkeletonText size={typography.sizes.text} lineHeight={styles.bio.lineHeight} width="58%" />
        </View>
        <ProfileFriendsSkeleton />
      </ProfileHeadSkeleton>
    </View>
  );
}

/** ClayButton's large size. */
const LARGE_BUTTON = 50;

/** No title: on a profile the person is the title, and their name is on the card below. */
function Header({ onExit, right }: { onExit: () => void; right?: React.ReactNode }) {
  return <ScreenHeader onBack={onExit} right={right} />;
}

/** The figures before anybody's are read lead nowhere. */
const NOBODY = { userId: '', name: '' };

/** What ends a friendship, behind the friend's own button, so it is never one tap from "Message". */
function FriendButton({ name, endings }: { name: string; endings: readonly SheetAction[] }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <ActionMenu title={name} actions={endings} cancel={t('common.cancel')}>
      {(open) => (
        <Pressable
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={t('follow.friends')}
          testID="profile-friend"
          style={({ pressed }) => [styles.friend, { backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
        >
          <Icon name="user-check" size={24} color={colors.textPrimary} />
        </Pressable>
      )}
    </ActionMenu>
  );
}

/** Where the posts of a private account would stand, for somebody it has not let in: that it is private, and what to do. */
function ClosedAccount({ name, waiting }: { name: string; waiting: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <View style={styles.closed} testID="profile-asks">
      <View style={[styles.lock, { backgroundColor: colors.controlTrack }]}>
        <Icon name="lock" size={32} color={colors.textPrimary} />
      </View>
      <Text style={[styles.closedTitle, { color: colors.textPrimary }]}>{t('profile.asks.title')}</Text>
      <Text style={[styles.dim, { color: colors.textSecondary }]}>{waiting ? t('profile.asks.waiting') : t('profile.asks.body', { name })}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  closed: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl },
  lock: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill, marginBottom: spacing.sm },
  closedTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  screen: { flex: 1 },
  scroll: { paddingHorizontal: layout.gutter, paddingBottom: spacing.xxl },
  // The tabs and the grid run to the screen's edges.
  bleed: { marginHorizontal: -layout.gutter },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // The flag and the name of where they are from, as your own profile draws them.
  followsYou: { fontSize: typography.sizes.text, borderRadius: radii.pill, overflow: 'hidden', paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  bio: { fontSize: typography.sizes.text, lineHeight: 22 },
  private: { alignItems: 'center', gap: spacing.xs },
  dim: { fontSize: typography.sizes.text, textAlign: 'center' },
  // Two buttons share the row evenly, as a social app's do.
  actions: { gap: spacing.sm },
  wraps: { flexWrap: 'wrap' },
  wholeRow: { flexBasis: '100%' },
  action: { flex: 1, minWidth: 0 },
  friend: { width: LARGE_BUTTON, height: LARGE_BUTTON, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center' },
});

/** Their followers once the reader stands elsewhere with them; the next read brings the server's own number. */
function countsAfter(counts: ProfileCounts | null | undefined, before: FriendStatus, now: FriendStatus): ProfileCounts | null | undefined {
  return counts && { ...counts, followers: Math.max(0, counts.followers + Number(doesFollow(now)) - Number(doesFollow(before))) };
}
