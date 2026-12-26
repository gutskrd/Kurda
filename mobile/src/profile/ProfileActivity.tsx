import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Text } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { dateText, gameEmblemNamed } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { onPostDeleted, samePost, useDeleting } from '../composer/postDeleted';
import { PostArt, SmallMark, smallPost, useSmallGround } from '../feed/PostArt';
import { CARD_LABEL_KEY, feedImages, type FeedItem } from '../feed/types';
import { GameArt } from '../games/GameArt';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { Icon, type IconName } from '../theme/Icon';
import { duration } from '../theme/motion';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { haptic } from '../feedback/haptics';
import { Pressable } from '../theme/Pressable';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { PROFILE_TABS, isShareable, sectionOf, type ProfileSections, type ProfileTab } from './sections';

/** How many tiles a page brings. */
const PAGE = 12;
/** The hairline between tiles. */
const GAP = 2;
const TAB_HEIGHT = 48;
/** Of a tile of words, the strip its count stands on and its turned up corner. */
const TILE_FOOT = 32;
const TILE_FOLD = 22;
/** How near the end of the page, in points, the next page is asked for. */
const NEAR_END = 600;

const LABEL = {
  photos: 'profile.tab.photos',
  notes: 'profile.tab.notes',
  games: 'nav.games',
  likes: 'profile.tab.likes',
  reposts: 'repost.tab',
  saved: 'saved.title',
} as const;

const GLYPH: Record<ProfileTab, IconName> = {
  photos: 'photos',
  notes: 'notes',
  games: 'game',
  likes: 'smiley',
  reposts: 'repost',
  saved: 'bookmark',
};

/** A game played, which the route answers as a line in a history rather than a post. */
interface ActivityEntry {
  id: string;
  title: string;
  detail: string | null;
  at: string;
}

interface ActivityPage {
  entries?: ActivityEntry[];
  items?: FeedItem[];
  /** Which half of the posts came, when the first of them was asked for. */
  half?: 'photos' | 'notes';
}

/** The tab a profile opens on: its photos, or the notes of somebody without any, which the server settles in one answer. */
const FIRST = 'first';

const query = (tab: ProfileTab | typeof FIRST): string => (tab === FIRST || sectionOf(tab) === 'posts' ? `kind=posts&half=${tab}` : `kind=${tab}`);

/** One profile's tabs and the grid under them; the screen places both, so the tabs can stay under the top bar. */
export interface ProfileActivityState {
  shown: ProfileTab[];
  active: ProfileTab | null;
  choose: (tab: ProfileTab) => void;
  /** Tabs of a section the owner hid from others; only the owner is shown them. */
  hidden: (tab: ProfileTab) => boolean;
  entries: ActivityEntry[];
  items: FeedItem[];
  loading: boolean;
  /** The last page asked for did not come: what came before stays, and the grid says so where it stops. */
  failed: boolean;
  /** Asks again for the page that did not come. */
  retry: () => void;
  /** Asks for the next page, when there is one and none is on its way. */
  more: () => void;
}

/** True when a scroll has come near enough to the end of the page that the next tiles should be on their way. */
export function nearEnd(e: NativeSyntheticEvent<NativeScrollEvent>): boolean {
  const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
  return layoutMeasurement.height + contentOffset.y >= contentSize.height - NEAR_END;
}

/**
 * What somebody posted, played, reacted to, reposted and saved, a tab at a time and a page at a time. A section the owner
 * turned off is not offered to anybody else; on your own profile it stays, marked, so turning it off does not hide it
 * from you.
 */
export function useProfileActivity({
  userId,
  sections,
  own = false,
  reload = 0,
}: {
  userId: string | null | undefined;
  /** What the owner lets people see; null when the profile is private. */
  sections?: ProfileSections | null;
  own?: boolean;
  /** Changed by a pull to refresh, which asks for the open tab again. */
  reload?: number;
}): ProfileActivityState {
  const { client } = useAuth();
  const shown = userId && (own || sections) ? PROFILE_TABS.filter((tab) => own || (isShareable(sectionOf(tab)) && sections?.[sectionOf(tab)] !== false)) : [];
  const [chosen, setChosen] = useState<ProfileTab | null>(null);
  const [half, setHalf] = useState<'photos' | 'notes'>('photos');
  // Recomputed rather than stored, so a tab that disappears is replaced instead of leaving an empty grid.
  const picked = chosen && shown.includes(chosen) ? chosen : null;
  const opening = shown[0] === 'photos';
  const active = picked ?? (opening ? half : (shown[0] ?? null));
  const wanted = picked ?? (opening ? FIRST : (shown[0] ?? null));
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  // The request that is still wanted; an answer for a tab left meanwhile is dropped.
  const asked = useRef(0);
  const fetching = useRef(false);

  const load = useCallback(
    (tab: ProfileTab | typeof FIRST, offset: number) => {
      if (!userId) return;
      const ticket = offset === 0 ? ++asked.current : asked.current;
      fetching.current = true;
      if (offset === 0) setLoading(true);
      void client.get<ActivityPage>(`/users/${userId}/activity?${query(tab)}&limit=${PAGE}${offset ? `&offset=${offset}` : ''}`).then((res) => {
        if (ticket !== asked.current) return;
        fetching.current = false;
        // A section that did not load says so in the grid, not as an empty section, and the profile above stays.
        setFailed(!res.ok);
        const rows = res.ok ? (res.data.entries ?? []) : [];
        const posts = res.ok ? (res.data.items ?? []) : [];
        if (tab === FIRST) setHalf(res.ok && res.data.half === 'notes' ? 'notes' : 'photos');
        setEntries((prev) => (offset === 0 ? rows : [...prev, ...rows]));
        setItems((prev) => (offset === 0 ? posts : [...prev, ...posts]));
        // A short page means the end; asking again would return nothing.
        setHasMore(res.ok && (rows.length || posts.length) === PAGE);
        setLoading(false);
      });
    },
    [client, userId],
  );

  useEffect(() => {
    if (wanted) load(wanted, 0);
  }, [load, wanted, reload]);

  // The grid loads a page at a time, so a post deleted from its own page is taken off it here.
  useEffect(() => onPostDeleted((gone) => setItems((prev) => prev.filter((i) => !samePost(i, gone)))), []);
  const deleting = useDeleting();

  const count = active === 'games' ? entries.length : items.length;
  const more = useCallback(() => {
    if (!active || !hasMore || fetching.current || loading) return;
    load(active, count);
  }, [active, hasMore, loading, load, count]);
  const retry = useCallback(() => {
    if (active && wanted && !fetching.current) load(count === 0 ? wanted : active, count);
  }, [active, wanted, load, count]);
  // The tab already open stays as it is: asking for it again would empty the grid for a moment.
  const choose = useCallback(
    (tab: ProfileTab) => {
      if (tab !== active) setChosen(tab);
    },
    [active],
  );

  return {
    shown,
    active,
    choose,
    hidden: (tab) => own && sections?.[sectionOf(tab)] === false,
    entries,
    // A post being deleted is gone at once; the last one gone leaves the empty state.
    items: items.filter((item) => !deleting(item)),
    loading,
    failed,
    retry,
    more,
  };
}

/**
 * The row of icon tabs: one icon each, named to a screen reader, with a line that slides under the open one. It stands
 * on the page's colour, so the grid scrolls under it while it stays below the top bar.
 */
export function ActivityTabs({ activity, width }: { activity: ProfileActivityState; width: number }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const { shown, active } = activity;
  const n = Math.max(1, shown.length);
  const tab = width / n;
  const at = active ? shown.indexOf(active) : 0;
  // Right to left, the first tab is on the right, and so is its line.
  const x = (dir.row === 'row-reverse' ? n - 1 - at : at) * tab;
  const ink = useRef(new Animated.Value(x)).current;
  useEffect(() => {
    if (reduce) ink.setValue(x);
    else timing(ink, x, duration.slow).start();
  }, [ink, x, reduce]);

  if (!active) return null;
  return (
    <View style={[styles.tabs, { width, backgroundColor: colors.background, borderBottomColor: colors.separator, flexDirection: dir.row }]} accessibilityRole="tablist">
      {shown.map((s) => {
        const on = s === active;
        const hidden = activity.hidden(s);
        return (
          <Pressable
            key={s}
            onPress={() => {
              // Felt as the choice changes, as the app's other tabs and chips are.
              if (!on) haptic('select');
              activity.choose(s);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={hidden ? `${t(LABEL[s])}, ${t('profile.hidden')}` : t(LABEL[s])}
            style={({ pressed }) => [styles.tab, pressed && heldDim]}
          >
            <Icon name={GLYPH[s]} size={24} color={on ? colors.textPrimary : colors.textSecondary} />
            {hidden ? (
              <View style={[styles.lock, { backgroundColor: colors.controlTrack }]}>
                <Icon name="lock" size={11} tone="secondary" />
              </View>
            ) : null}
          </Pressable>
        );
      })}
      <Animated.View pointerEvents="none" style={[styles.ink, { width: tab, backgroundColor: colors.textPrimary, transform: [{ translateX: ink }] }]} />
    </View>
  );
}

/** The open tab's tiles, three to a row: posts as their picture or their words, games as their cover. */
export function ActivityGrid({ activity, width }: { activity: ProfileActivityState; width: number }): React.JSX.Element | null {
  const { t } = useI18n();
  const dir = useDirection();
  const { colors } = useTheme();
  const tile = Math.floor((width - 2 * GAP) / 3);
  const size = { width: tile, height: Math.round(tile * 1.25) };
  if (!activity.active) return null;

  const games = activity.active === 'games';
  if (activity.loading) return <TileSkeletons size={size} width={width} games={games} />;
  const count = games ? activity.entries.length : activity.items.length;
  if (count === 0 && activity.failed) return <SectionFailed onRetry={activity.retry} />;
  if (count === 0) {
    return (
      <View style={styles.empty}>
        <View style={[styles.emptyMark, { borderColor: colors.textPrimary }]}>
          <Icon name={GLYPH[activity.active]} size={34} color={colors.textPrimary} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{t('profile.nothingHere')}</Text>
      </View>
    );
  }
  return (
    <>
      <View style={[styles.grid, { width, flexDirection: dir.row }]} testID="profile-grid">
        {games ? activity.entries.map((e) => <GameTile key={e.id} entry={e} size={size} />) : activity.items.map((item) => <PostTile key={item.key} item={item} size={size} />)}
      </View>
      {activity.failed ? <SectionFailed onRetry={activity.retry} /> : null}
    </>
  );
}

/** A section, or its next page, that did not load: one quiet line and the way to ask again. */
function SectionFailed({ onRetry }: { onRetry: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.failed, { flexDirection: dir.row }]} testID="profile-section-failed">
      <Text style={[styles.failedText, dir.text, { color: colors.textSecondary }]}>{t('net.loadFailed')}</Text>
      <Pressable onPress={onRetry} accessibilityRole="button" reachSize={{ height: FAILED_LINE }} style={({ pressed }) => pressed && heldDim}>
        <Text style={[styles.failedRetry, { color: colors.textPrimary }]}>{t('common.retry')}</Text>
      </Pressable>
    </View>
  );
}

/** The failed line's height, which its Try again reaches to a fingertip from. */
const FAILED_LINE = 22;

/** The tabs and two rows of tiles, for a profile still loading: the tabs' icons in their cells, the first one marked. */
export function ProfileActivitySkeleton({ width }: { width: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const tile = Math.floor((width - 2 * GAP) / 3);
  const tab = width / PROFILE_TABS.length;
  return (
    <View>
      <View style={[styles.tabs, { width, flexDirection: dir.row, borderBottomColor: colors.separator }]}>
        {PROFILE_TABS.map((s) => (
          <View key={s} style={styles.tab}>
            <Skeleton width={24} height={24} radius={radii.sm} />
          </View>
        ))}
        <View style={[styles.ink, { left: dir.row === 'row' ? 0 : width - tab, width: tab, backgroundColor: colors.textPrimary }]} />
      </View>
      <TileSkeletons size={{ width: tile, height: Math.round(tile * 1.25) }} width={width} />
    </View>
  );
}

/** The game captions' first lines, varied so the row reads as different games. */
const CAPTION_WIDTHS = ['72%', '56%', '64%'] as const;

/** Two rows of tiles in the grid's own layout: posts as plain tiles, games as a square cover over the result and the day. */
function TileSkeletons({ size, width, games = false }: { size: { width: number; height: number }; width: number; games?: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.grid, { width, flexDirection: dir.row }]} accessibilityLabel={t('common.loading')}>
      {Array.from({ length: 6 }, (_, i) =>
        games ? (
          // A game tile is painted the placeholder grey, so its boxes take the raised grey to show on it.
          <View key={i} style={[styles.tile, { width: size.width, backgroundColor: colors.controlTrack }]}>
            <Skeleton width={size.width} height={size.width} radius={radii.none} raised />
            <View style={styles.gameCaption}>
              <SkeletonText size={typography.sizes.text} width={CAPTION_WIDTHS[i % CAPTION_WIDTHS.length]} raised />
              <SkeletonText size={typography.sizes.text} width="40%" raised />
            </View>
          </View>
        ) : (
          <Skeleton key={i} width={size.width} height={size.height} radius={radii.none} />
        ),
      )}
    </View>
  );
}

/**
 * A post as a tile, with how often it was seen: its first picture, marked when there are several, or its words on their
 * paper, a corner of the sheet turned up. Of two sides the other one stands small in a corner. A sheet with something
 * drawn on it is shown small.
 */
function PostTile({ item, size }: { item: FeedItem; size: { width: number; height: number } }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { t, locale } = useI18n();
  const pictures = feedImages(item);
  const small = useMemo(() => smallPost(item), [item]);
  const ground = useSmallGround(small);
  const labelKey = CARD_LABEL_KEY[item.kind];
  const label = labelKey ? t(labelKey) : item.kind;
  const name = item.title || item.excerpt || label;
  // a slideshow shows its first picture with a small mark, and says how many it has
  const count = pictures.length > 1 ? `, ${t('pictures.count', { count: pictures.length })}` : '';
  return (
    <PressableScale
      onPress={() => (item.targetType === 'library' ? navigation.navigate('LibraryPost', { postId: item.id }) : navigation.navigate('MemeDetail', { postId: item.id }))}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name}${count}`}
      style={[styles.tile, size, { backgroundColor: ground }]}
    >
      <PostArt item={item} small={small} size={size} bed={TILE_FOOT} fold={small.other ? 0 : TILE_FOLD} />
      <SmallMark small={small} width={size.width} />
      {item.viewCount > 0 ? (
        <Foot onArt={small.picture !== null}>
          <Icon name="eye" size={14} color={small.ink} />
          <Text style={[styles.footText, { color: small.ink }]} numberOfLines={1}>
            {formatCompact(item.viewCount, locale)}
          </Text>
        </Foot>
      ) : null}
    </PressableScale>
  );
}

/** A game played: its whole square cover, uncropped, with the result and the day in a caption under it. */
function GameTile({ entry, size }: { entry: ActivityEntry; size: { width: number; height: number } }): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const dir = useDirection();
  const emblem = gameEmblemNamed(entry.title);
  const date = when(entry.at, locale);
  return (
    <View
      style={[styles.tile, { width: size.width, backgroundColor: colors.controlTrack }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={[entry.title, entry.detail, date].filter(Boolean).join(', ')}
    >
      <View style={[styles.gameCover, { width: size.width, height: size.width }]}>
        {emblem ? <GameArt game={emblem} size={size.width} square /> : <Icon name="game" size={32} tone="secondary" />}
      </View>
      <View style={styles.gameCaption}>
        <Text style={[styles.footText, dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
          {entry.detail ?? entry.title}
        </Text>
        <Text style={[styles.footDate, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
          {date}
        </Text>
      </View>
    </View>
  );
}

/** The tile's foot: over a picture, on a soft shade so it reads on a pale one as on a dark one. */
function Foot({ onArt, children }: { onArt: boolean; children: React.ReactNode }): React.JSX.Element {
  const dir = useDirection();
  const row = [styles.foot, { flexDirection: dir.row }];
  if (!onArt) return <View style={row} pointerEvents="none">{children}</View>;
  return (
    <LinearGradient colors={['transparent', 'rgba(0,0,0,0.72)']} style={row} pointerEvents="none">
      {children}
    </LinearGradient>
  );
}

/** "3 Sep" / "3 Sep 2024": a year only when it is not this one. */
function when(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return dateText(d, locale, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

const styles = StyleSheet.create({
  tabs: { height: TAB_HEIGHT, borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  lock: { position: 'absolute', top: 6, start: '50%', marginStart: 6, width: 18, height: 18, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  ink: { position: 'absolute', bottom: -StyleSheet.hairlineWidth, left: 0, height: 2 },
  grid: { flexWrap: 'wrap', gap: GAP, marginTop: GAP },
  tile: { overflow: 'hidden' },
  gameCover: { alignItems: 'center', justifyContent: 'center' },
  gameCaption: { paddingHorizontal: spacing.sm, paddingTop: 6, paddingBottom: spacing.sm },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 4, paddingTop: 28, paddingBottom: 6, paddingHorizontal: spacing.sm },
  footText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  footDate: { fontSize: typography.sizes.text, opacity: 0.85 },
  empty: { alignItems: 'center', gap: spacing.ms, paddingTop: spacing.xl + 8, paddingBottom: spacing.lg, paddingHorizontal: spacing.md },
  emptyMark: { width: 72, height: 72, borderWidth: 2, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  failed: { alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.lg, paddingHorizontal: spacing.md },
  failedText: { fontSize: typography.sizes.text, lineHeight: FAILED_LINE },
  failedRetry: { fontSize: typography.sizes.text, lineHeight: FAILED_LINE, fontWeight: typography.weights.semibold },
});
