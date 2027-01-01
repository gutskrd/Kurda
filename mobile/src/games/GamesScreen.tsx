import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { PressableScale } from '../theme/MotionParts';
import { gameEmblemHue, stampLook, type GameEmblem, type IncomingInvite } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { useReducedMotion } from '../a11y/useReducedMotion';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { ClayButton, ErrorRetry, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { sectionLabel } from '../theme/fonts';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { formatCountdown } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { useClock } from '../i18n/useClock';
import { useDirection } from '../reports/direction';
import { Avatar } from '../profile/Avatar';
import { acceptInvite, listInvites } from '../play/api';
import { applyInviteEvent, liveInvites } from '../play/invites';
import { joining } from '../play/joining';
import { PodiumArt } from './PodiumArt';
import { JoinCodeCard } from '../play/JoinByCode';
import { GAME_NAME_KEY } from '../play/labels';
import { lobbyRoute } from '../play/routes';
import { usePullRefresh } from '../net/usePullRefresh';
import { useUserEvents } from '../realtime/useUserEvents';
import { phoneGameCards, useLearnGamesListing } from './learnGames';
import { GAME_MEANING, featuredCard, type GameCard, type GameMode, type GameWay } from './gameCards';
import { GameArt } from './GameArt';
import { GameStamp } from './GameStamp';
import { PlayOnLink, Postmark, useDailyPlays } from './dailyRound';
import { StampRing } from './StampRing';
import { RingSkeleton } from './RingSkeleton';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { ringRoom } from './ringRoom';
import { usePageWidth } from '../theme/pageWidth';
import { useAnimated } from '../theme/useAnimated';
import { useNewest } from '../theme/useNewest';

type Mode = GameMode;
type Way = GameWay;

/** A game as the ring shows it, its words already in the reader's language. */
interface RingGame {
  key: string;
  emblem: GameEmblem;
  name: string;
  meaning: string | null;
  /** What you do in it, printed on the back of its stamp. */
  line: string;
  /** Said as the ring's hint: that it is played today, and what you do in it. */
  hint: string;
  /** Who it is played with. */
  company: string;
  /** Its round today is played: it wears a postmark, as a used stamp does. */
  played: boolean;
}

const MODE_LABEL: Record<Mode, TranslationKey> = {
  solo: 'games.mode.solo',
  friends: 'games.mode.friends',
  both: 'games.mode.both',
};

/**
 * The games, opened from the garden (garden/GamesDoor.tsx) and by every address that names their list.
 *
 * First any game a friend invited you to (invites expire), then every playable game as a stamp on a turning ring
 * (games/StampRing.tsx): it starts on today's game, or on the one the garden's picture showed, the front game's ways in stand under it in one row that keeps its
 * height whichever game is in front, and turning the front stamp over says what the game is. A game whose round today is
 * played (games/dailyRound.tsx) wears a postmark and still opens: a round begun can be gone back to, and a friend's game
 * joined. Then joining by code and
 * the rankings, as a pair. Games still short of approved content are only named, at the foot. Until the list of games
 * is known, a skeleton of the ring holds its place.
 */
export function GamesScreen({
  first,
  code,
  onCodeShown,
  onExit,
}: {
  /** The game to start on, by its card's key. */
  first?: string;
  /** An invite link's join code, opened in Join with a code (play/JoinByCode). */
  code?: string;
  onCodeShown?: () => void;
  onExit: () => void;
}): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { client, isGuest } = useAuth();
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const bottom = useScreenBottomInset(spacing.lg);
  const windowWidth = usePageWidth();
  const large = useLargeText();
  // The ring is seen across the whole screen, so its neighbours are cut by the screen and not the gutter.
  const { column, stamp: ringWidth } = ringRoom(windowWidth);
  // The game the ring was turned to; until then the one asked for, else today's.
  const [chosen, setChosen] = useState<string | null>(first ?? null);
  const [invites, setInvites] = useState<IncomingInvite[]>([]);
  // The learning games (games/learnGames.ts): all of them, those without enough approved content as coming soon.
  const { games: learnGames, known: gamesKnown, reading, failed: gamesFailed, unanswered, reload: reloadGames } = useLearnGamesListing();
  // Read by the focus callback, so a failure does not itself count as coming back to the page.
  const gamesUnread = useRef(unanswered);
  useNewest(gamesUnread, unanswered);
  // The hook reads the day's rounds as the page opens; coming back to it after a game reads them again.
  const beenHere = useRef(false);
  // The ring fades in where its skeleton was seen, and simply stands there where the list was known at once.
  const reduceMotion = useReducedMotion();
  const skeletonSeen = useRef(false);
  const arrive = useAnimated(1);
  useLayoutEffect(() => {
    if (!gamesKnown || !skeletonSeen.current) return;
    skeletonSeen.current = false;
    if (reduceMotion) return;
    arrive.setValue(0);
    Animated.timing(arrive, { toValue: 1, duration: ARRIVE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [gamesKnown, arrive, reduceMotion]);
  // The emblems act while this screen is the one being looked at, and rest while another is.
  const watching = useIsFocused();
  const cards = phoneGameCards(learnGames);
  const todays = useClock((now) => featuredCard(cards, now)?.key ?? null);
  const featured = cards.find((c) => c.key === todays) ?? null;
  const playable = cards.filter((c) => !c.soon);
  const upcoming = cards.filter((c) => c.soon);
  const frontIndex = Math.max(0, playable.findIndex((c) => c.key === (chosen ?? featured?.key)));
  const front = playable[frontIndex] ?? null;
  const { plays, reload: reloadPlays } = useDailyPlays();
  const ring = useRingGames(playable, plays?.used ?? NONE_PLAYED);

  /**
   * Load the invites, on focus and on pull. `live` says whether the answer is still wanted; a screen left meanwhile
   * ignores it.
   */
  const read = useCallback(
    async (live: () => boolean): Promise<void> => {
      // A guest is sent no invites, and the server refuses the question.
      if (isGuest) return;
      const res = await listInvites(client);
      if (live() && res.ok) setInvites(res.data.incoming);
    },
    [client, isGuest],
  );

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void read(() => live);
      // The learning games are read once; coming back asks again only after that read failed.
      if (gamesUnread.current) reloadGames();
      if (beenHere.current) reloadPlays();
      beenHere.current = true;
      return () => {
        live = false;
      };
    }, [read, reloadGames, reloadPlays]),
  );

  // Pull to refresh reloads, as Lessons and Stories do, so invites need not wait for a way out and back.
  const pull = usePullRefresh(() => {
    reloadGames();
    reloadPlays();
    return read(() => true);
  });

  // An invite that arrives, or is answered somewhere else, while this is open.
  useUserEvents(
    useCallback((ev) => {
      if (ev.type === 'play_invite' || ev.type === 'play_invite_update') setInvites((list) => applyInviteEvent(list, ev));
    }, []),
  );

  const join = useCallback(
    (invite: IncomingInvite) => {
      setInvites((list) => list.filter((i) => i.id !== invite.id));
      /*
       * The lobby opens at once and the invite is accepted behind it; its first read waits for that
       * (play/joining.ts). An invite that can no longer be accepted still opens the game, which explains why.
       */
      joining(invite.lobbyId, acceptInvite(client, invite.id));
      const route = lobbyRoute(invite.game, invite.lobbyId);
      navigation.navigate(route.name, route.params as never);
    },
    [client, navigation],
  );

  const open = useCallback(
    (way: Way) => {
      // Only Who Am I?'s screen takes a way to open on; every other game has a screen per way.
      if (way.route === 'WhoAmI' && way.params) navigation.navigate('WhoAmI', way.params);
      else navigation.navigate(way.route);
    },
    [navigation],
  );

  // Those that have run out go by themselves.
  const running = useClock((now) => liveInvites(invites, now).map((i) => i.id).join());
  const shown = useMemo(() => running.split(',').flatMap((id) => invites.find((i) => i.id === id) ?? []), [running, invites]);

  return (
    <GradientBackground>
      <ScreenHeader title={t('nav.games')} onBack={onExit} />
      <ScrollView
        // The moment the phone takes to say which games it knows: too short for placeholders, and nothing under the ring may jump.
        style={reading && styles.unread}
        contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
        showsVerticalScrollIndicator={false}
        refreshControl={pull}
      >
        {shown.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.heading, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
              {t('learn.games.invites')}
            </Text>
            {shown.map((invite) => {
              const game = t(GAME_NAME_KEY[invite.game]);
              const headline = invite.rematch
                ? t('play.banner.rematch', { name: invite.from.name, game })
                : t('play.banner.invited', { name: invite.from.name, game });
              return (
                <View key={invite.id} style={[styles.invite, { backgroundColor: colors.surface, flexDirection: dir.row }]}>
                  <Avatar name={invite.from.name} size={36} photoUrl={invite.from.avatarUrl} />
                  <Text style={[styles.inviteText, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
                    {headline}
                  </Text>
                  <PressableScale
                    onPress={() => join(invite)}
                    accessibilityRole="button"
                    accessibilityLabel={t('play.banner.joinLabel', { name: invite.from.name, game })}
                    style={[styles.joinButton, { backgroundColor: colors.primary }]}
                  >
                    <Text style={[styles.joinText, { color: colors.textOnPrimary }]}>{t('play.banner.join')}</Text>
                  </PressableScale>
                </View>
              );
            })}
          </View>
        ) : null}

        {reading ? null : !gamesKnown ? (
          // Until the learning games are known the ring's skeleton holds its place, so the page neither starts empty nor moves.
          <View style={styles.hero}>
            <SkeletonText size={typography.sizes.text} width={96} align="center" />
            <View style={{ marginHorizontal: -(windowWidth - column) / 2 }}>
              <RingSkeleton width={ringWidth} stageWidth={windowWidth} rtl={dir.row === 'row-reverse'} onShown={() => (skeletonSeen.current = true)}>
                <View style={[styles.heroWays, { width: Math.min(column, WAYS_WIDTH) }]}>
                  <Skeleton width="100%" height={WAY_HEIGHT} radius={radii.lg} />
                </View>
              </RingSkeleton>
            </View>
          </View>
        ) : front ? (
          <Animated.View style={[styles.hero, { opacity: arrive }]}>
            {/* Today's game says so while it is in front; the line keeps its room so nothing moves when it goes. */}
            <Text style={[styles.heading, { color: colors.textSecondary, opacity: front === featured ? 1 : 0 }]} accessibilityElementsHidden={front !== featured}>
              {t('games.featured')}
            </Text>
            <View style={{ marginHorizontal: -(windowWidth - column) / 2 }}>
              <StampRing
                items={ring}
                front={frontIndex}
                onFront={(i) => setChosen(playable[i]?.key ?? null)}
                width={ringWidth}
                stageWidth={windowWidth}
                rtl={dir.row === 'row-reverse'}
                label={t('nav.games')}
                face={(g, { moving }) => {
                  const look = stampLook(scheme, gameEmblemHue(g.emblem), true);
                  return (
                    <>
                      <GameStamp game={g.emblem} name={g.name} meaning={g.meaning} width={ringWidth} large moving={moving} />
                      {g.played ? <Postmark width={ringWidth * 0.42} ink={look.inkSoft} paper={look.paper} style={[styles.postmark, { top: ringWidth * 0.025, right: ringWidth * 0.02 }]} /> : null}
                    </>
                  );
                }}
                back={(g, ink) => (
                  <>
                    <Text style={[styles.backName, { color: ink }]} numberOfLines={2}>
                      {g.name}
                    </Text>
                    <View style={[styles.backRule, { backgroundColor: ink }]} />
                    <Text style={[styles.backLine, { color: ink }]}>{g.line}</Text>
                    <Text style={[styles.backCompany, { color: ink }]}>{g.company}</Text>
                  </>
                )}
                thumb={(g) => <GameArt game={g.emblem} size={28} />}
                tint={(g) => stampLook(scheme, gameEmblemHue(g.emblem), true).glow}
                moving={watching}
                testID="game-ring"
              >
                {/* The front game's ways in, right under its stamp: side by side in one row, so the row is as tall for a game
                    with one way as for one with two and nothing under the ring moves as it turns. */}
                <View style={[styles.heroWays, { width: Math.min(column, WAYS_WIDTH) }, large ? styles.heroWaysLarge : { flexDirection: dir.row }]}>
                  {front.ways.map((way, i) => (
                    // Labelled with the game's name, like the other way beside it: "Play" alone tells a screen reader nothing.
                    <ClayButton
                      key={way.key}
                      label={t(way.label)}
                      accessibilityLabel={`${t(front.name)}, ${t(way.label)}`}
                      tone={i === 0 ? 'primary' : 'neutral'}
                      size="large"
                      icon={i === 0 ? undefined : 'people'}
                      onPress={() => open(way)}
                      testID={`game-${way.key}`}
                      style={large ? null : styles.way}
                    />
                  ))}
                </View>
              </StampRing>
            </View>
            {/* One round of each game a day without Hevalo+, played or not, with when the next rounds come. */}
            {plays ? (
              <View style={styles.daily}>
                <Text style={[styles.dailyText, { color: colors.textSecondary }]}>
                  {t('games.daily.note', { duration: formatCountdown(plays.resetsInSec * 1000, t) })}
                </Text>
                <PlayOnLink />
              </View>
            ) : null}
          </Animated.View>
        ) : null}

        {/* Without the learning games' list only the games with friends are shown, so the gap is said and can be filled. */}
        {gamesFailed ? <ErrorRetry onRetry={reloadGames} /> : null}

        {/* A friend's code into their game, and the rankings: two cards of one kind, as a pair under the ring. */}
        <View style={styles.pair}>
          <JoinCodeCard code={code} onCodeShown={onCodeShown} />
          <PressableScale
            onPress={() => navigation.navigate('Rankings')}
            accessibilityRole="button"
            accessibilityLabel={`${t('rankings.title')}, ${t('learn.rankingsSub')}`}
            style={[styles.entry, { backgroundColor: colors.surface, flexDirection: dir.row }]}
          >
            <PodiumArt size={60} />
            <View style={styles.entryText}>
              <Text style={[styles.entryTitle, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
                {t('rankings.title')}
              </Text>
              <Text style={[styles.entryDetail, dir.text, { color: colors.textSecondary }]}>{t('learn.rankingsSub')}</Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip} grows />
          </PressableScale>
        </View>

        {upcoming.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.heading, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
              {t('games.comingSoon')}
            </Text>
            <View style={[styles.soonRow, { flexDirection: dir.row }]}>
              {upcoming.map((card) => (
                <View
                  key={card.key}
                  accessible
                  accessibilityLabel={`${t(card.name)}, ${t('games.comingSoon')}`}
                  testID={`game-${card.key}`}
                  style={[styles.soon, { backgroundColor: colors.surface, flexDirection: dir.row }, dir.row === 'row-reverse' && styles.soonMirrored]}
                >
                  <View style={styles.soonArt}>
                    <GameArt game={card.emblem} size={36} />
                  </View>
                  <Text style={[styles.soonName, { color: colors.textSecondary }]} numberOfLines={1}>
                    {t(card.name)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </GradientBackground>
  );
}

const NONE_PLAYED: readonly string[] = [];

/**
 * The ring's stamps, the same objects from one drawing to the next while the games, what is played and the language are,
 * so a stamp that has not changed is not drawn again as the ring turns or the list is answered anew.
 */
function useRingGames(playable: readonly GameCard[], played: readonly string[]): RingGame[] {
  const { t } = useI18n();
  const isPlayed = (card: GameCard): boolean => played.includes(card.emblem);
  const ringKey = playable.map((c) => `${c.key}${isPlayed(c) ? '*' : ''}`).join(' ');
  return useMemo(
    () =>
      playable.map((card) => {
        const name = t(card.name);
        const meaningKey = GAME_MEANING[card.emblem];
        return {
          key: card.key,
          emblem: card.emblem,
          name,
          // What the name means, unless the interface is Kurdish and the two are the same words.
          meaning: meaningKey && t(meaningKey) !== name ? t(meaningKey) : null,
          line: t(card.line),
          hint: isPlayed(card) ? `${t('games.daily.played')}. ${t(card.line)}` : t(card.line),
          company: t(MODE_LABEL[card.mode]),
          played: isPlayed(card),
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read again only when what the key names, or the language, changes
    [ringKey, t],
  );
}

/**
 * Join is drawn as tall as the avatar beside it, and its Pressable reaches above and below to a full fingertip,
 * inside the invite card's padding.
 */
const JOIN_HEIGHT = 36;
/** The widest the row of ways in gets: two buttons a thumb's reach apart, not a bar across a wide screen. */
const WAYS_WIDTH = 380;
/** How tall one way in is when its words are large. */
const WAY_LARGE = 64;
/** A large button's height (theme/glass.tsx), which the ways' placeholder takes while the games load. */
const WAY_HEIGHT = 50;
/** How long the ring takes to fade in over where its skeleton stood. */
const ARRIVE_MS = 240;

const styles = StyleSheet.create({
  unread: { opacity: 0 },
  content: { paddingHorizontal: layout.gutter, paddingTop: spacing.md, gap: spacing.lg },
  pair: { gap: spacing.ms },
  // As the join card (play/JoinByCode.tsx), so the two read as a pair.
  entry: {
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: MIN_TOUCH_TARGET + 28,
    paddingHorizontal: layout.gutter,
    paddingVertical: spacing.ms,
    borderRadius: radii.lg,
  },
  entryText: { flex: 1, gap: 2 },
  entryTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  entryDetail: { fontSize: typography.sizes.text, lineHeight: 23 },

  section: { gap: spacing.sm },
  heading: { ...sectionLabel },
  invite: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.md, padding: spacing.ms },
  inviteText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  joinButton: { minHeight: JOIN_HEIGHT, paddingHorizontal: spacing.md, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  joinText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },

  // The ring at the head of the page, today's word over it and the front game's ways in under it.
  hero: { alignItems: 'center', gap: spacing.xs },
  heroWays: { gap: spacing.sm },
  // In large letters one under the other, with the second one's place kept where a game has none.
  heroWaysLarge: { minHeight: 2 * WAY_LARGE + spacing.sm },
  way: { flex: 1 },
  postmark: { position: 'absolute', transform: [{ rotate: '-12deg' }] },
  daily: { alignItems: 'center', paddingTop: spacing.sm },
  dailyText: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  // The back of the front stamp: what the game is, and who it is played with.
  backName: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  backRule: { width: 28, height: 2, borderRadius: radii.pill, opacity: 0.4 },
  backLine: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center' },
  backCompany: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center', opacity: 0.8 },

  // A game not open yet is only named: quieter than a card, and nothing to press.
  soonRow: { flexWrap: 'wrap', gap: spacing.sm },
  soon: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.pill, paddingVertical: 6, paddingStart: 6, paddingEnd: spacing.md },
  // Mirrored by hand: the picture's side is the right, and keeps the narrow edge.
  soonMirrored: { paddingStart: spacing.md, paddingEnd: 6 },
  soonArt: { opacity: 0.7 },
  soonName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
