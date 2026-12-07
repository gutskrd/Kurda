import { useCallback, useMemo, useRef, useState, type Ref } from 'react';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { PressableScale, Rise, heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useListEntrance } from '../theme/animate';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { gameOfTheDay, type DailyPlays, type IncomingInvite } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import type { RootNavigation } from '../navigation/rootStack';
import { useTabBarInset } from '../navigation/tabBarLayout';
import { useTabBarScroll } from '../navigation/tabBarScroll';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton, ErrorRetry } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { sectionLabel } from '../theme/fonts';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { Avatar } from '../profile/Avatar';
import { acceptInvite, dailyPlays, listInvites } from '../play/api';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { formatCountdown } from '../i18n/format';
import { applyInviteEvent, liveInvites } from '../play/invites';
import { joining } from '../play/joining';
import { PodiumArt } from '../games/PodiumArt';
import { JoinCodeCard } from '../play/JoinByCode';
import { GAME_NAME_KEY } from '../play/labels';
import { lobbyRoute } from '../play/routes';
import { usePullRefresh } from '../net/usePullRefresh';
import { useUserEvents } from '../realtime/useUserEvents';
import { PHONE_LEARN_GAMES, useLearnGamesListing } from '../games/learnGames';
import { GAME_CARDS, GAME_MEANING, learnGameCard, type GameCard, type GameMode, type GameWay } from '../games/gameCards';
import { GameArt } from '../games/GameArt';
import { GameStamp } from '../games/GameStamp';
import { usePageWidth } from '../theme/pageWidth';

type Mode = GameMode;
type Way = GameWay;

const MODE_LABEL: Record<Mode, TranslationKey> = {
  solo: 'games.mode.solo',
  friends: 'games.mode.friends',
  both: 'games.mode.both',
};

/** Today's featured game: one of the playable ones, the same as the web features. Pure, for the tests. */
export function featuredCard(cards: readonly GameCard[], now: number): GameCard | null {
  const open = cards.filter((c) => !c.soon);
  const today = gameOfTheDay(open.length, now);
  return today === null ? null : open[today]!;
}

/**
 * Learn's third group: the games.
 *
 * At the top, small, the way to the rankings, out of the way of people who only came to play. Then any
 * game a friend invited you to (invites expire), then today's featured game and joining by code.
 *
 * Every game is a stamp (games/GameStamp.tsx): its drawn cover on paper of its own hue, its Kurdish name and its
 * meaning. The featured game is a large stamp with a line about it and its ways in below. The rest stand two to a
 * row like a collection page. A stamp with one way opens the game; one with two (alone or with friends) opens a
 * small sheet describing the game and offering each way, since two buttons do not fit on a stamp. No filter: a
 * handful of games reads faster than a sort control. Games still short of approved content are only named, under
 * the stamps. A game whose free round today is played wears a postmark, as a used stamp does, and still opens:
 * going back to a round, or joining a friend's, costs nothing.
 */
export function GamesView({
  scrollRef,
  code,
  onCodeShown,
}: {
  scrollRef?: Ref<ScrollView>;
  /** An invite link's join code, opened in Join with a code (play/JoinByCode). */
  code?: string;
  onCodeShown?: () => void;
}): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { client, isGuest } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const tabBarInset = useTabBarInset();
  const tabScroll = useTabBarScroll();
  const windowWidth = usePageWidth();
  // Two stamps to a row, three where there is room; never wider than a reading column, nor narrower than the
  // narrowest phone, which a window reports before it is measured.
  const column = Math.max(NARROWEST, Math.min(windowWidth, layout.column)) - layout.gutter * 2;
  const columns = column >= 560 ? 3 : 2;
  const stampWidth = Math.floor((column - STAMP_GAP * (columns - 1)) / columns);
  const heroWidth = Math.min(HERO_STAMP, column - spacing.xl * 2);
  // The game whose ways in are being offered, while its sheet is up.
  const [choosing, setChoosing] = useState<GameCard | null>(null);
  // The stamps are laid down one after another on arrival, and stand still on later visits.
  const enter = useListEntrance(true);
  const [invites, setInvites] = useState<IncomingInvite[]>([]);
  // Today's free rounds (shared daily-play.ts): a member plays without a count, and a guest asks nothing.
  const [daily, setDaily] = useState<DailyPlays | null>(null);
  const played = useMemo(() => new Set<string>(daily && !daily.unlimited ? daily.used : []), [daily]);
  // The way to Hevalo+ only for a known adult whose checkout is open (checkout/CheckoutProvider.tsx).
  const offerPlus = useCanBuy('plus') && PLUS_PAGE_OPEN;
  // The learning games (games/learnGames.ts): all of them, those without enough approved content as coming soon.
  const { games: learnGames, failed: gamesFailed, reload: reloadGames } = useLearnGamesListing();
  // Read by the focus callback, so a failure does not itself count as coming back to the tab.
  const gamesUnread = useRef(gamesFailed);
  gamesUnread.current = gamesFailed;
  // The emblems act while this screen is the one being looked at, and rest while another is.
  const watching = useIsFocused();
  const cards: GameCard[] = [
    ...GAME_CARDS,
    ...learnGames.flatMap(({ game: g, ready }): GameCard[] => {
      const phone = PHONE_LEARN_GAMES[g.id];
      const mode: Mode = g.mode === 'solo' ? 'solo' : g.mode === 'multi' ? 'friends' : 'both';
      return phone ? [learnGameCard({ id: g.id, ...phone, mode, ready })] : [];
    }),
  ];
  // The game put forward stands above the cards, and is not said twice among them.
  const featured = featuredCard(cards, Date.now());
  // The featured game's meaning, unless the interface is Kurdish and the two are the same.
  const featuredMeaningKey = featured ? GAME_MEANING[featured.emblem] : undefined;
  const featuredMeaning = featured && featuredMeaningKey && t(featuredMeaningKey) !== t(featured.name) ? t(featuredMeaningKey) : null;
  const shelf = cards.filter((c) => !c.soon && c !== featured);
  const upcoming = cards.filter((c) => c.soon);

  /**
   * Load the invites, on focus and on pull. `live` says whether the answer is still wanted; a screen left meanwhile
   * ignores it.
   */
  const read = useCallback(
    async (live: () => boolean): Promise<void> => {
      // A guest is sent no invites, and the server refuses the question.
      if (isGuest) return;
      const [res, plays] = await Promise.all([listInvites(client), dailyPlays(client)]);
      if (!live()) return;
      if (res.ok) setInvites(res.data.incoming);
      if (plays.ok) setDaily(plays.data);
    },
    [client, isGuest],
  );

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void read(() => live);
      // The learning games are read once; coming back asks again only after that read failed.
      if (gamesUnread.current) reloadGames();
      return () => {
        live = false;
      };
    }, [read, reloadGames]),
  );

  // Pull to refresh reloads, as Lessons and Stories do, so invites need not wait for a tab change.
  const pull = usePullRefresh(() => {
    reloadGames();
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
      setChoosing(null);
      // Only Who Am I?'s screen takes a way to open on; every other game has a screen per way.
      if (way.route === 'WhoAmI' && way.params) navigation.navigate('WhoAmI', way.params);
      else navigation.navigate(way.route);
    },
    [navigation],
  );

  const shown = liveInvites(invites, Date.now());
  // A played stamp says so to a screen reader too.
  const playedSaid = (card: GameCard): string => (played.has(card.emblem) ? ` ${t('games.daily.played')}.` : '');

  const page = (
    <ScrollView
      ref={scrollRef}
      onScroll={tabScroll}
      scrollEventThrottle={64}
      contentContainerStyle={[styles.content, { paddingBottom: tabBarInset }]}
      showsVerticalScrollIndicator={false}
      refreshControl={pull}
    >
      {/* The rankings, at the top: the same card as "Join with a code" below, its podium in the ticket's place. */}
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
        <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip} />
      </PressableScale>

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

      {featured ? (
        <View style={styles.hero}>
          <Text style={[styles.heading, { color: colors.textSecondary }]}>{t('games.featured')}</Text>
          <Rise delay={enter(0)} style={styles.heroStamp}>
            <PressableScale
              onPress={() => (featured.ways.length === 1 ? open(featured.ways[0]!) : setChoosing(featured))}
              accessibilityRole="button"
              accessibilityLabel={`${t(featured.name)}${featuredMeaning ? `, ${featuredMeaning}` : ''}. ${t(featured.line)}${playedSaid(featured)}`}
              testID="game-featured"
            >
              <View>
                <GameStamp game={featured.emblem} name={t(featured.name)} meaning={featuredMeaning} width={heroWidth} large moving={watching} />
                {played.has(featured.emblem) ? <Postmark width={heroWidth} /> : null}
              </View>
            </PressableScale>
          </Rise>
          <Text style={[styles.heroLine, { color: colors.textSecondary }]}>{t(featured.line)}</Text>
          <View style={styles.heroWays}>
            {featured.ways.map((way, i) => (
              // Labelled with the game's name, like the other way beside it: "Play" alone tells a screen reader nothing.
              <ClayButton
                key={way.key}
                label={t(way.label)}
                accessibilityLabel={`${t(featured.name)}, ${t(way.label)}`}
                tone={i === 0 ? 'primary' : 'neutral'}
                size="large"
                icon={i === 0 ? undefined : 'people'}
                onPress={() => open(way)}
                testID={`game-${way.key}`}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* A code a friend read out or sent opens their game, whichever of the games it is. */}
      <JoinCodeCard code={code} onCodeShown={onCodeShown} />

      <View style={styles.section}>
        <Text style={[styles.heading, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
          {t('nav.games')}
        </Text>
        {/* Said once a free round is played: when new ones come and, to an adult who could join, the way past the count. */}
        {daily && played.size > 0 ? (
          <View style={[styles.dailyLine, { flexDirection: dir.row }]} testID="games-daily">
            <Text style={[styles.dailyText, dir.text, { color: colors.textSecondary }]}>
              {t('games.daily.note', { duration: formatCountdown(daily.resetsInSec * 1000, t) })}
            </Text>
            {offerPlus ? (
              <Pressable onPress={() => navigation.navigate('Plus')} accessibilityRole="link" style={({ pressed }) => [styles.dailyPlus, pressed && heldDim]}>
                <Text style={[styles.dailyPlusText, { color: colors.primary }]}>{t('games.daily.plus')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <View style={[styles.stamps, { flexDirection: dir.row }]}>
          {shelf.map((card, place) => {
            const name = t(card.name);
            const meaningKey = GAME_MEANING[card.emblem];
            // What the name means, unless the interface is Kurdish and the two are the same words.
            const meaning = meaningKey && t(meaningKey) !== name ? t(meaningKey) : null;
            const single = card.ways.length === 1 ? card.ways[0]! : null;
            return (
              <Rise key={card.key} delay={enter(place + 1)}>
                <PressableScale
                  onPress={() => (single ? open(single) : setChoosing(card))}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}, ${t(MODE_LABEL[card.mode])}. ${t(card.line)}${playedSaid(card)}`}
                  // One way in: the stamp is the game. Two: the stamp is the card that offers them.
                  testID={single ? `game-${card.key}` : `card-${card.key}`}
                >
                  {/* Each cover a little after the one before, so the page never moves as one. */}
                  <View>
                    <GameStamp game={card.emblem} name={name} meaning={meaning} width={stampWidth} moving={watching} after={900 + place * 1300} />
                    {played.has(card.emblem) ? <Postmark width={stampWidth} /> : null}
                  </View>
                </PressableScale>
              </Rise>
            );
          })}
        </View>
      </View>

      {/* Without the learning games' list only the games with friends are shown, so the gap is said and can be filled. */}
      {gamesFailed ? <ErrorRetry onRetry={reloadGames} /> : null}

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
  );

  return (
    <>
      {page}
      {/* Beside the page, not in it: a sheet among the page's rows would get a row gap of its own. */}
      <WaysSheet card={choosing} onClose={() => setChoosing(null)} onOpen={open} />
    </>
  );
}

/**
 * The postmark over a played stamp's upper corner, as the website draws it (games-page.css): two rings round a tick
 * and the wavy lines that cancel a stamp, in plain ink. It sits on the same corner in either direction, as a postmark
 * would, and never takes a tap.
 */
function Postmark({ width }: { width: number }): React.JSX.Element {
  const { colors } = useTheme();
  const w = width * 0.52;
  return (
    <View pointerEvents="none" style={[styles.postmark, { top: width * 0.06, right: width * 0.03 }]}>
      <Svg width={w} height={(w * 64) / 96} viewBox="0 0 96 64">
        <G stroke={colors.textSecondary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Circle cx={64} cy={32} r={26} />
          <Circle cx={64} cy={32} r={20.5} />
          <Path d="M54 32.5l6.5 6.5 13-14" strokeWidth={3.2} />
          <Path d="M2 22c5-4 9-4 14 0s9 4 14 0M2 32c5-4 9-4 14 0s9 4 14 0M2 42c5-4 9-4 14 0s9 4 14 0" />
        </G>
      </Svg>
    </View>
  );
}

/**
 * The ways into a game with more than one: a line about the game and a button per way, the app's own first. It
 * opens from the pressed stamp and closes when a way is chosen or it is dismissed, keeping the last game while it
 * leaves so its text does not vanish early.
 */
function WaysSheet({ card, onClose, onOpen }: { card: GameCard | null; onClose: () => void; onOpen: (way: Way) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [last, setLast] = useState<GameCard | null>(card);
  if (card && card !== last) setLast(card);
  const shown = card ?? last;
  return (
    <BottomSheet visible={card !== null} onClose={onClose} title={shown ? t(shown.name) : undefined} testID="game-ways">
      {shown ? (
        <View style={styles.ways}>
          <View style={[styles.waysTop, { flexDirection: dir.row }]}>
            <GameArt game={shown.emblem} size={72} />
            <Text style={[styles.waysLine, dir.text, { color: colors.textSecondary }]}>{t(shown.line)}</Text>
          </View>
          {shown.ways.map((way, i) => (
            <ClayButton
              key={way.key}
              label={t(way.label)}
              accessibilityLabel={`${t(shown.name)}, ${t(way.label)}`}
              tone={i === 0 ? 'primary' : 'neutral'}
              size="large"
              icon={way.label === 'games.mode.friends' ? 'people' : undefined}
              onPress={() => onOpen(way)}
              testID={`game-${way.key}`}
            />
          ))}
        </View>
      ) : null}
    </BottomSheet>
  );
}

/**
 * Join is drawn as tall as the avatar beside it, and its Pressable reaches above and below to a full fingertip,
 * inside the invite card's padding.
 */
const JOIN_HEIGHT = 36;
/** The gap between stamps, across and down: room for each one's glow to fade before the next. */
const STAMP_GAP = 20;
/** The stamp put forward today, at its widest. */
const HERO_STAMP = 228;
/** The narrowest screen the page is laid out for. */
const NARROWEST = 320;

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: spacing.md, gap: spacing.lg },
  // As the join card (play/JoinByCode.tsx), so the two read as a pair.
  entry: {
    alignItems: 'center',
    gap: spacing.md - 4,
    minHeight: MIN_TOUCH_TARGET + 28,
    paddingHorizontal: layout.gutter,
    paddingVertical: spacing.md - 4,
    borderRadius: radii.lg,
  },
  entryText: { flex: 1, gap: 2 },
  entryTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  entryDetail: { fontSize: typography.sizes.text, lineHeight: 23 },

  section: { gap: spacing.sm },
  heading: { ...sectionLabel },
  invite: { alignItems: 'center', gap: spacing.md - 4, borderRadius: radii.md, padding: spacing.md - 4 },
  inviteText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  joinButton: { minHeight: JOIN_HEIGHT, paddingHorizontal: spacing.md, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  joinText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },

  // The game put forward: its stamp in the middle of the page, its line and its ways in under it.
  hero: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.xs },
  heroStamp: { marginVertical: spacing.sm },
  heroLine: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center', paddingHorizontal: spacing.md },
  heroWays: { alignSelf: 'stretch', gap: spacing.sm },

  // When new free rounds come, under the shelf's word, with the way past the count beside it where it fits.
  dailyLine: { flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.xs },
  dailyText: { flexShrink: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  dailyPlus: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  dailyPlusText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  postmark: { position: 'absolute', opacity: 0.78, transform: [{ rotate: '-12deg' }] },

  // A collection page: stamps in level rows, with air between for their glow.
  stamps: { flexWrap: 'wrap', columnGap: STAMP_GAP, rowGap: STAMP_GAP + 4, paddingTop: spacing.sm },

  ways: { gap: spacing.sm, paddingBottom: spacing.sm },
  waysTop: { alignItems: 'center', gap: spacing.md, marginBottom: spacing.sm },
  waysLine: { flex: 1, fontSize: typography.sizes.text, lineHeight: 24 },

  // A game not open yet is only named: quieter than a card, and nothing to press.
  soonRow: { flexWrap: 'wrap', gap: spacing.sm },
  soon: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.pill, paddingVertical: 6, paddingStart: 6, paddingEnd: spacing.md },
  // Mirrored by hand: the picture's side is the right, and keeps the narrow edge.
  soonMirrored: { paddingStart: spacing.md, paddingEnd: 6 },
  soonArt: { opacity: 0.7 },
  soonName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
