import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions, type ViewToken } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { LeagueView } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { formatNumber } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { usePullRefresh } from '../net/usePullRefresh';
import { ownAvatarUrl } from '../profile/Avatar';
import { FlatList } from '../theme/Scroll';
import { useListEntrance } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { Rise } from '../theme/MotionParts';
import { PageFoot } from '../theme/PageFoot';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { Podium } from './Podium';
import { Stage } from './Stage';
import { STAGE, STAGE_TOP } from './stagePalette';
import { ROW_HEIGHT, RowsSkeleton, StandingRow, ZoneLine } from './StandingRow';
import { PODIUM, fromBoard, fromLeague, linesAfterPodium, type Line, type Standing } from './standing';
import type { BoardRead, BoardScope } from './useBoard';

/** Where your own row is against the screen: on it, scrolled past, still below, or not on the page yet. */
type MeAt = 'shown' | 'above' | 'below' | 'absent';

/** An empty table: what it says, and the one thing that would fill it. */
interface Empty {
  title: TranslationKey;
  body: TranslationKey;
  way: 'lesson' | 'people' | 'profile';
}

/** What the list draws of whichever table is open. */
interface Table {
  /** Which one it is; the list goes back to its top when it changes. */
  id: string;
  /** Null until it is read. */
  people: Standing[] | null;
  /** A league group with one line for moving up and one for moving down. */
  zoned: boolean;
  error: ApiError | null;
  /** Where the reader stands when the rows have not reached them. */
  me: Standing | null;
  /** Said under the podium when nobody, or not even the reader, is on it. */
  empty: Empty | null;
  foot: ReactNode;
  /** How far down a board goes, for the reader below it. */
  depth?: number;
}

/** The week's own league group, whole as it arrives; before the week's first lesson nobody is in it. */
export function leagueTable(league: LeagueView | null, error: ApiError | null): Table {
  const people = league ? league.standings.map(fromLeague) : null;
  const tiers = new Set(league?.standings.map((row) => row.tier));
  return { id: 'league', people, zoned: tiers.size === 1, error: league ? null : error, me: people?.find((p) => p.self) ?? null, empty: null, foot: null };
}

/** One of the XP boards, as far as it was read. */
export function useBoardTable(id: string, read: BoardRead, scope: BoardScope, week: boolean): Table {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const { board, entries } = read;
  const myId = user?.id ?? null;
  const noCountry = scope === 'country' && board !== null && board.country == null;
  const ended = board !== null && entries.length > 0 && entries.length >= board.total;
  const topOnly = ended && board.depth !== undefined && board.total >= board.depth;
  const me: Standing | null =
    board?.me && !noCountry
      ? {
          key: myId ?? 'me',
          userId: myId,
          name: user?.displayName ?? user?.username ?? t('games.you'),
          avatarUrl: ownAvatarUrl(user),
          xp: board.me.score,
          rank: board.me.rank,
          self: true,
          zone: 'stay',
        }
      : null;
  return {
    id,
    people: board ? (noCountry ? [] : entries.map((entry) => fromBoard(entry, myId))) : null,
    zoned: false,
    error: read.error,
    me,
    empty: noCountry ? { title: 'rankings.noCountry', body: 'rankings.noCountryBody', way: 'profile' } : emptyOf(scope, week),
    foot:
      entries.length > 0 && !noCountry ? (
        <PageFoot
          state={ended ? 'end' : read.next}
          onRetry={read.more}
          endLabel={topOnly ? t('rankings.topOnly', { count: formatNumber(board.depth!, locale) }) : undefined}
        />
      ) : null,
    depth: board?.depth,
  };
}

/** What an empty board says: its scope, and for this week what would put someone on it. */
function emptyOf(scope: BoardScope, week: boolean): Empty {
  if (scope === 'friends') return { title: 'rankings.empty.friends', body: 'rankings.empty.friendsBody', way: 'people' };
  if (scope === 'country') return { title: 'rankings.empty.country', body: week ? 'rankings.empty.countryBody' : 'rankings.empty.countryEver', way: 'lesson' };
  return { title: 'rankings.empty.global', body: 'rankings.empty.globalBody', way: 'lesson' };
}

/** Nobody on the board: why, and a button to what would change it. */
function Nobody({ empty }: { empty: Empty }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const navigation = useNavigation<RootNavigation>();
  const way = {
    lesson: { label: t('leagues.notJoined.start'), icon: 'book' as const, go: () => navigation.popTo('Tabs', { screen: 'Learn', params: { view: 'lessons' } }) },
    people: { label: t('messages.findFriends'), icon: 'people-add' as const, go: () => navigation.navigate('Search') },
    profile: { label: t('profile.edit'), icon: 'pencil' as const, go: () => navigation.navigate('EditProfile') },
  }[empty.way];
  return (
    <View style={styles.nobody}>
      <Text style={[styles.title, { color: colors.textPrimary }]}>{t(empty.title)}</Text>
      <Text style={[styles.hint, styles.center, { color: colors.textSecondary }]}>{t(empty.body)}</Text>
      <ClayButton label={way.label} icon={way.icon} tone="primary" onPress={way.go} style={styles.way} />
    </View>
  );
}

/**
 * A table on its stage: what stands on the green (`head`), the podium at its foot, and everybody after the third on a
 * card. The stage stays while the table loads, fails or is empty. Your own card is kept at the foot of the screen while
 * the rows have not reached it or it is still further down.
 */
export function Leaderboard({
  table,
  head,
  after,
  onRetry,
  onRefresh,
  onMore,
}: {
  table: Table;
  head: ReactNode;
  /** Goes between the podium and the rows. */
  after?: ReactNode;
  onRetry: () => void;
  onRefresh: () => Promise<unknown>;
  onMore?: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const { height } = useWindowDimensions();
  const refresh = usePullRefresh(onRefresh, STAGE.textPrimary);
  const bottom = useScreenBottomInset(spacing.sm);
  const people = table.people ?? [];
  const lines = linesAfterPodium(people, table.zoned);
  const mine = people.findIndex((p) => p.self);
  const mineLine = lines.findIndex((line) => line.kind === 'row' && line.row.self);
  // The first screenful rises in once as the first table arrives, and the podium with each (theme/animate.ts).
  const enter = useListEntrance(people.length > 0);

  const list = useRef<FlatList<Line>>(null);
  const [meAt, setMeAt] = useState<MeAt>(mine >= 0 ? 'shown' : 'absent');
  useEffect(() => setMeAt(mine >= 0 ? 'shown' : 'absent'), [mine, table.id]);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current) list.current?.scrollToOffset({ offset: 0, animated: false });
    first.current = false;
  }, [table.id]);
  // The rows on screen say where yours is; kept in a ref, since the list reads its handler once.
  const mineRef = useRef(mineLine);
  mineRef.current = mineLine;
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const at = mineRef.current;
    if (at < 0) return;
    const seen = viewableItems.map((v) => v.index ?? -1).filter((i) => i >= 0);
    if (seen.length === 0) return;
    setMeAt(seen.includes(at) ? 'shown' : at > Math.max(...seen) ? 'below' : 'above');
  }).current;

  const pinned = table.me !== null && (meAt === 'absent' || meAt === 'below');
  const nobody = table.people !== null && people.length === 0;
  return (
    <View style={styles.fill}>
      {/* Pulled down, the page above the stage is the stage's own green. */}
      <View style={[styles.above, { backgroundColor: STAGE_TOP }]} />
      <FlatList
        ref={list}
        testID="rankings-list"
        data={lines}
        keyExtractor={(line) => line.key}
        contentContainerStyle={[styles.list, { backgroundColor: colors.background, paddingBottom: pinned ? spacing.lg : bottom + spacing.lg }]}
        refreshControl={refresh}
        onEndReached={onMore}
        onEndReachedThreshold={0.6}
        onViewableItemsChanged={onViewable}
        ListHeaderComponent={
          <View style={styles.top}>
            <Stage>
              {head}
              <Podium key={table.id} people={people} loading={table.people === null && !table.error} entering={(i) => (table.people ? (PODIUM - 1 - i) * BEAT_MS : null)} />
            </Stage>
            {after ? <View style={styles.after}>{after}</View> : null}
          </View>
        }
        renderItem={({ item, index }) => (
          <Rise delay={enter(index)} style={styles.line}>
            {item.kind === 'line' ? <ZoneLine zone={item.zone} /> : <StandingRow person={item.row} depth={table.depth} />}
          </Rise>
        )}
        ListEmptyComponent={
          table.people === null ? (
            <View style={styles.line}>
              <AsyncBoundary loading={!table.error} error={table.error} onRetry={onRetry} skeleton={<RowsSkeleton rows={Math.max(3, Math.ceil((height - 560) / ROW_HEIGHT))} />}>
                {null}
              </AsyncBoundary>
            </View>
          ) : nobody && table.empty ? (
            <Nobody empty={table.empty} />
          ) : null
        }
        ListFooterComponent={table.foot ? <View style={styles.line}>{table.foot}</View> : null}
      />
      {/* Your standing, at the foot of the screen while the rows above have not reached you. */}
      {pinned && table.me ? (
        <View
          style={[styles.pinned, { backgroundColor: colors.background, borderTopColor: colors.separator, paddingBottom: bottom }]}
          testID="rankings-pinned"
          // On the board as well, further down: a screen reader finds it there.
          {...(mine >= 0 ? { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const } : {})}
        >
          <StandingRow person={table.me} depth={table.depth} />
          {/* Said in words for everyone who reads the screen; the row already says it to a screen reader. */}
          {table.me.rank === null && table.depth ? (
            <Text style={[styles.hint, styles.note, { color: colors.textSecondary }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {t('rankings.notInTop', { count: formatNumber(table.depth, locale) })}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Between one of the first three rising onto the podium and the next: the third first, the leader last. */
const BEAT_MS = 60;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  above: { position: 'absolute', top: 0, left: 0, right: 0, height: '50%' },
  list: { flexGrow: 1 },
  top: { marginBottom: spacing.sm },
  after: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
  line: { paddingHorizontal: layout.gutter, marginBottom: spacing.sm },
  pinned: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  hint: { fontSize: typography.sizes.text, lineHeight: 23 },
  note: { paddingHorizontal: spacing.sm },
  center: { textAlign: 'center' },
  nobody: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  way: { marginTop: spacing.sm },
});

