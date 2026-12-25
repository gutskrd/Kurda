import { memo, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Animated, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Text, AnimatedText } from '../theme/Text';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { useAuth } from '../auth/AuthContext';
import { useIntents } from '../api/optimistic';
import { useAccountGate } from '../auth/AccountGate';
import { howManyComments } from '../comments/howMany';
import { haptic } from '../feedback/haptics';
import { HeartBurst, heldDim } from '../theme/MotionParts';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { MIN_TOUCH_TARGET, REACH_OPEN, reachSlop } from '../a11y/a11y';
import { ActionMenu } from '../theme/ActionMenu';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { DayFace } from '../roj/DayFace';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { Icon, type IconName } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { noticeTime } from '../notifications/inbox';
import { formatCompact, formatNumber } from '../i18n/format';
import { springTo, timing } from '../theme/animate';
import { useDirection } from '../reports/direction';
import { setEngagement } from './api';
import { SharePostSheet } from './SharePostSheet';
import { PostGiftsRow, usePostGifts } from './PostGifts';
import { canGiveGifts } from '../gifts/access';
import { CARD_LABEL_KEY, feedImages, type EngagementKind, type FeedItem, type PostEngagement } from './types';
import { PostPictures } from '../composer/PostPictures';
import { usePostMenu } from '../composer/PostExtras';
import { useHiddenByBlock } from '../social/blocks';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { ReportSheet } from '../reports/ReportSheet';
import { pressedDim } from '../theme/motion';
import { HeldNote } from '../pictures/PictureReview';
import { usePageWidth } from '../theme/pageWidth';
import { DEFAULT_WRITING_FONT, drawnOn, paperOfPost, type LetterDecor } from '@kurda/shared';
import { PostOnPaper, PostStrip, decorated, sheetFor, useStripType } from './PostPaper';
import { fontOf } from '../writing/faces';
import { withStickers } from '../letters/stickerKit';
import { showSnack } from '../theme/snack';
import { SheetSlot } from '../theme/SheetSlot';
import { PollBlock } from './PollBlock';
import { QuoteCard } from './QuoteCard';
import { SidesCard } from './SidesCard';
import { sidesOf } from './postSides';
import { RepostSheet } from './RepostSheet';

/** The author's avatar: big enough to recognise, small enough for one line. */
const AUTHOR = 32;
/**
 * Two taps closer than this are a double tap. It is also how long a single tap waits before opening the post, so
 * it is as short as a comfortable double tap; the press shows feedback at once, so the wait is never silent.
 */
export const DOUBLE_TAP_MS = 220;

const FLAG = { like: 'liked', repost: 'reposted', bookmark: 'bookmarked' } as const;
const COUNT = { like: 'likes', repost: 'reposts', bookmark: 'bookmarks' } as const;

/** The server's engagement with each wanted flag laid over it, its count moved by one where the two differ. */
function withWishes(told: PostEngagement, wanted: (kind: EngagementKind) => boolean): PostEngagement {
  const shown = { ...told };
  for (const kind of ['like', 'repost', 'bookmark'] as const) {
    const on = wanted(kind);
    if (on === told[FLAG[kind]]) continue;
    shown[FLAG[kind]] = on;
    shown[COUNT[kind]] = Math.max(0, told[COUNT[kind]] + (on ? 1 : -1));
  }
  return shown;
}

/** A post's like, repost and save as drawn, and the taps that change them; shared by its card and its own page. */
export interface PostEngagementState {
  shown: PostEngagement;
  /** Goes up with each like made here, for the heart's burst. */
  likes: number;
  like: () => void;
  act: (kind: EngagementKind) => void;
  /** Whether a tap on one of the three may go ahead: a guest is offered an account instead. */
  may: (kind: EngagementKind) => boolean;
}

/**
 * Like, repost and save, each shown at once and sent on its own (api/optimistic.ts); the server's answer brings the
 * true totals, and a refusal goes back with a short message. Guests are offered an account first (auth/AccountGate).
 * `onChanged` is told the fresh totals.
 */
export function usePostEngagement(item: FeedItem, onChanged?: (next: FeedItem) => void): PostEngagementState {
  const { client } = useAuth();
  const { require } = useAccountGate();
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const [likes, setLikes] = useState(0);
  // The engagement as the server last told it: the item's, or a fresher answer to a tap here.
  const [told, setTold] = useState(item.engagement);
  useEffect(() => setTold(item.engagement), [item.engagement]);

  const wishes = useIntents<EngagementKind, boolean, { on: boolean; engagement: PostEngagement }>(
    async (kind, on) => {
      const res = await setEngagement(client, item, kind, on);
      if (res.ok) {
        setTold(res.data.engagement);
        onChanged?.({ ...item, engagement: res.data.engagement });
        // A save is said once it is kept, with the way to the list it joined; letting one go is said quietly.
        if (kind === 'bookmark') {
          showSnack(
            on
              ? { icon: 'bookmark-fill', text: t('feed.savedSnack'), action: { label: t('feed.seeAllSaved'), onPress: () => navigation.navigate('Saved') } }
              : { icon: 'bookmark', text: t('feed.unsavedSnack') },
          );
        }
      }
      return res;
    },
    { answered: (data) => data.on },
  );
  const shown = withWishes(told, (kind) => wishes.shown(kind, told[FLAG[kind]]));
  const now = useRef(shown);
  now.current = shown;

  /** Whether a tap on one of the three may go ahead: a guest is offered an account first, before any feedback. */
  const may = useCallback((kind: EngagementKind): boolean => require(kind === 'bookmark' ? 'save' : 'react'), [require]);

  const act = useCallback(
    (kind: EngagementKind) => {
      if (!may(kind)) return;
      const on = !now.current[FLAG[kind]];
      // Felt as a like is when it goes on; taking it back is quiet.
      if (on) haptic('tap');
      wishes.want(kind, on, told[FLAG[kind]]);
    },
    [may, wishes, told],
  );

  const like = useCallback(() => {
    if (!may('like')) return;
    // A like is felt and pops; taking one back is quiet.
    if (!now.current.liked) {
      haptic('tap');
      setLikes((n) => n + 1);
    }
    wishes.want('like', !now.current.liked, told.liked);
  }, [may, wishes, told]);

  return { shown, likes, like, act, may };
}

/** One thing that can be done with a post: a pill under it on a card, a button beside it on its page. */
export interface PostDeed {
  key: 'like' | 'comment' | 'repost' | 'share' | 'gift' | 'save';
  icon: IconName;
  label: string;
  /** The colour it wears once done; none while it is not. */
  tint?: string;
  /** The line round a filled glyph too light for the page on its own. */
  edge?: string;
  on?: boolean;
  count?: number;
  /** Goes up with each like made here, for the heart's burst. */
  burst?: number;
  onPress: () => void;
}

/**
 * What can be done with a post, in one order everywhere: like, comments, repost, share, gift and save, with the sheets
 * they open. Repost on a written post opens a small sheet of Repost and Quote (RepostSheet); an older picture post cannot
 * be quoted, so there it reposts at once. Share opens a sheet that passes the post on, out of the app or to a friend in
 * chat (SharePostSheet); gift opens the gift sheet for this post, which says in one line when the rules do not let a gift
 * go yet. A post still being checked cannot be passed on or given to yet, so it has neither repost, gift nor share; nor
 * is there a gift for one's own post, or for a child's profile.
 */
export function usePostDeeds(item: FeedItem, engage: PostEngagementState, onComment: () => void): { deeds: PostDeed[]; sheets: React.JSX.Element; gifts: ReturnType<typeof usePostGifts> } {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const [sharing, setSharing] = useState(false);
  const [reposting, setReposting] = useState(false);
  const gifts = usePostGifts(item);
  const e = engage.shown;
  const count = (n: number): number | undefined => (n > 0 ? n : undefined);
  const held = item.review === 'held';
  const giftable = !held && canGiveGifts(user) && user?.id !== item.author.id && !item.author.unavailable;
  const repost = (): void => {
    if (item.targetType !== 'library') engage.act('repost');
    else if (engage.may('repost')) setReposting(true);
  };
  const deeds: PostDeed[] = [
    { key: 'like', icon: e.liked ? 'heart-fill' : 'heart', tint: e.liked ? colors.like : undefined, on: e.liked, label: e.liked ? t('feed.unlike') : t('feed.like'), count: count(e.likes), burst: engage.likes, onPress: engage.like },
    {
      key: 'comment',
      icon: 'chat',
      label: howManyComments(item.commentCount, formatNumber(item.commentCount, locale), t),
      count: count(item.commentCount),
      onPress: onComment,
    },
  ];
  if (!held) {
    deeds.push(
      { key: 'repost', icon: e.reposted ? 'repost-done' : 'repost', on: e.reposted, tint: e.reposted ? colors.success : undefined, label: e.reposted ? t('repost.undo') : t('repost.do'), count: count(e.reposts), onPress: repost },
      // The paper plane, as on Messages: one picture for passing something on.
      { key: 'share', icon: 'share', label: t('share.post'), onPress: () => setSharing(true) },
    );
  }
  if (giftable) deeds.push({ key: 'gift', icon: 'gift', label: t('post.gift'), onPress: gifts.give });
  deeds.push({
    key: 'save',
    icon: e.bookmarked ? 'bookmark-fill' : 'bookmark',
    tint: e.bookmarked ? colors.saved : undefined,
    edge: e.bookmarked ? colors.savedEdge : undefined,
    on: e.bookmarked,
    label: e.bookmarked ? t('feed.removeFromSaved') : t('feed.save'),
    onPress: () => engage.act('bookmark'),
  });
  const sheets = (
    <>
      <SheetSlot>{sharing && !held ? <SharePostSheet item={item} onClose={() => setSharing(false)} /> : null}</SheetSlot>
      <SheetSlot>
        {reposting && !held ? (
          <RepostSheet
            item={item}
            reposted={e.reposted}
            onRepost={() => {
              setReposting(false);
              engage.act('repost');
            }}
            onQuote={() => {
              setReposting(false);
              navigation.navigate('Compose', { quoteOf: item.id });
            }}
            onClose={() => setReposting(false)}
          />
        ) : null}
      </SheetSlot>
      {giftable ? gifts.sheet : null}
    </>
  );
  return { deeds, sheets, gifts };
}

/** The row of pills under a post, save alone at the far end, with the post's gifts in a small row above them (PostGifts). */
export function PostActions({
  item,
  engage,
  onComment,
}: {
  item: FeedItem;
  engage: PostEngagementState;
  onComment: () => void;
}): React.JSX.Element {
  const dir = useDirection();
  const { deeds, sheets, gifts } = usePostDeeds(item, engage, onComment);
  const pill = ({ key, ...deed }: PostDeed): React.JSX.Element => <Action key={key} {...deed} inkCount={key === 'like'} counted={key === 'comment'} />;
  return (
    <>
    <PostGiftsRow item={item} gifts={gifts.gifts} />
    <View style={[styles.actions, { flexDirection: dir.row }]}>
      {/* The pills share the row's gap between them, and the 12 above them with what they are under. */}
      <ReachGroup gap={spacing.sm} rowGap={ACTIONS_ABOVE}>
        {deeds.slice(0, -1).map(pill)}
        {/* Save stands alone at the far end: it keeps the post for the reader, where the rest act on it for others. */}
        <View style={styles.spacer} />
        {deeds.slice(-1).map(pill)}
      </ReachGroup>
      {sheets}
    </View>
    </>
  );
}

/**
 * One post on the wall, written or a picture, in one shape: a header line (author, kind, age, "⋯"), the text, the
 * pictures, and a row of pills (`PostActions`). A double tap likes with a blooming heart; a single tap opens the post.
 * `standalone` is the post on its own page. Memoised, since liking one post re-renders the wall.
 */
export const FeedCard = memo(function FeedCard({
  item,
  onChanged,
  standalone = false,
  onDeleted,
  onComment,
  onWall = false,
}: {
  item: FeedItem;
  /** Told the fresh totals, so a like does not reload the wall. */
  onChanged?: (next: FeedItem) => void;
  /** The post on its own page. */
  standalone?: boolean;
  /** Told when its author deletes it from its menu, so a page showing it can close. */
  onDeleted?: () => void;
  /** On the post's own page, where its comments already are: the comments pill goes to them. */
  onComment?: () => void;
  /** On the home wall, whose menu offers Not interested and Mute (feed/quiet.ts); the wall leaves those posts out. */
  onWall?: boolean;
}): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  // A guest reads the wall; liking, reposting and saving are the account's (auth/AccountGate).
  const { require } = useAccountGate();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  // Each like made by a double tap, for the heart in the middle of the post.
  const [blooms, setBlooms] = useState(0);
  const [reporting, setReporting] = useState(false);
  const engage = usePostEngagement(item, onChanged);
  const { like } = engage;
  const liked = engage.shown.liked;

  const open = useCallback(() => {
    if (standalone) return;
    if (item.targetType === 'library') navigation.navigate('LibraryPost', { postId: item.id });
    else navigation.navigate('MemeDetail', { postId: item.id });
  }, [navigation, item.targetType, item.id, standalone]);
  // The post's menu, on a long press, the "⋯" (and as an action for a screen reader). Blocking the author on its own
  // page closes the page, as deleting does; on a wall the card simply leaves.
  const gone = item.author.unavailable === true;
  const menu = usePostMenu(
    {
      targetType: item.targetType,
      id: item.id,
      authorId: item.author.id,
      authorName: gone ? undefined : item.author.username,
      // Nobody else can open a post whose picture is still being checked, so it has no link to give yet.
      href: item.review === 'held' ? undefined : item.href,
      replyRule: item.replyRule,
    },
    { onDeleted, onActivate: open, onReport: () => setReporting(true), onBlocked: standalone ? onDeleted : undefined, onWall },
  );
  const blocked = useHiddenByBlock();
  const openAuthor = useCallback(() => navigation.navigate('UserProfile', { userId: item.author.id }), [navigation, item.author.id]);

  /*
   * One tap opens the post; two quick taps like it, so the first tap waits briefly for a second. A double tap on
   * a liked post keeps it liked: the gesture only adds a heart.
   */
  const lastTap = useRef(0);
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => (single.current ? clearTimeout(single.current) : undefined), []);
  const tap = useCallback(() => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      if (single.current) clearTimeout(single.current);
      single.current = null;
      // A guest's double tap asks for the account before any heart blooms.
      if (!require('react')) return;
      setBlooms((n) => n + 1);
      if (!liked) like();
      return;
    }
    lastTap.current = now;
    single.current = setTimeout(() => {
      single.current = null;
      open();
    }, DOUBLE_TAP_MS);
  }, [like, open, liked, require]);

  // An unfamiliar kind prints itself rather than an empty word.
  const badgeKey = CARD_LABEL_KEY[item.kind];
  const badge = badgeKey ? t(badgeKey) : item.kind;
  // Kept content of a suspended or banned account names nobody and opens nothing.
  const who = gone ? t('account.unavailableByline') : item.author.displayName || item.author.username;
  // Each picture with the stickers stuck on it.
  const pictures = withStickers(feedImages(item), item.decor);
  const when = noticeTime(item.at, t, locale);
  // A picture's words are its caption, under it; a written post's words are the post, on their sheet, as is a drawing alone.
  const pictured = pictures.length > 0;
  const strip = pictured && decorated(item.decor) ? item.decor : null;
  const drawn = !pictured && drawnOn(item.decor);
  const sided = useMemo(() => {
    const sides = sidesOf(item);
    return sides ? { sides, post: { id: item.id, title: item.title, text: item.excerpt, paper: paperOfPost(item), images: withStickers(feedImages(item), item.decor) } } : null;
  }, [item]);
  const words = !sided && (item.title || item.excerpt || drawn);
  // Somebody just blocked leaves the wall at once, before the server has the block (social/blocks.ts).
  if (blocked.has(item.author.id)) return null;

  return (
    <View style={[styles.post, !standalone && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator }]}>
      {/*
        One line: author, kind and age, with the "⋯" at the end. The picture, name and "⋯" each reach a fingertip
        up and down and split the gaps between them.
      */}
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <ReachGroup gap={spacing.sm}>
          {gone ? (
            <Avatar name="" size={AUTHOR} photoUrl={null} />
          ) : (
            <DayFace userId={item.author.id} name={who} sign={item.author.day} size={AUTHOR} onPress={openAuthor}>
              <Avatar name={who} size={AUTHOR} photoUrl={item.author.avatarUrl} />
            </DayFace>
          )}
          <View style={[styles.byline, { flexDirection: dir.row }]}>
            {gone ? (
              <Text style={[styles.who, styles.whoLink, dir.text, { color: colors.textSecondary }]} numberOfLines={1} testID="post-author">
                {who}
              </Text>
            ) : (
              // A control of its own, since a pressable run of text cannot reach past its letters.
              <Pressable
                onPress={openAuthor}
                accessibilityRole="link"
                reachSize={{ height: NAME_LINE }}
                testID="post-author"
                style={({ pressed }) => [styles.whoLink, pressed && heldDim]}
              >
                <Text style={[styles.who, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                  {who}
                </Text>
              </Pressable>
            )}
            <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>
              {`${item.firstPost ? t('firstPost.mark') : badge} · ${when}`}
            </Text>
          </View>
          {/* The menu hangs from the "⋯": the link, sharing, the author, Report and Block, or your own Edit and Delete. */}
          {menu.actions ? (
            <ActionMenu actions={menu.actions} cancel={t('common.cancel')} hitSlop={MORE_REACH}>
              {(openMenu) => <MoreButton label={t('post.menu')} onPress={openMenu} />}
            </ActionMenu>
          ) : null}
        </ReachGroup>
      </View>

      {/* Your own post while its pictures wait for a person: only you see it meanwhile. */}
      {item.review === 'held' ? <HeldNote style={styles.held} testID="post-held" /> : null}

      <Bloom fired={blooms}>
        {words ? (
          <Pressable
            onPress={tap}
            onLongPress={menu.open}
            {...menu.a11y}
            accessibilityRole={standalone ? undefined : 'button'}
            accessibilityLabel={item.title ? `${badge}: ${item.title}` : `${badge} — ${who}`}
            accessibilityHint={t('feed.doubleTapHint')}
            // Feedback is immediate, as for a held row; the tap itself waits briefly to see whether a second follows.
            style={({ pressed }) => [styles.words, pressed && !standalone && { backgroundColor: colors.controlTrack }]}
          >
            {!pictured ? (
              <WordsSheet item={item} />
            ) : strip ? (
              <WrittenWords decor={strip} title={item.title} excerpt={item.excerpt} standalone={standalone} />
            ) : (
              <>
                {item.title ? (
                  <Text style={[styles.title, dir.free, { color: colors.textPrimary }]} numberOfLines={standalone ? undefined : 3}>
                    {item.title}
                  </Text>
                ) : null}
                {item.excerpt ? (
                  <Text style={[styles.excerpt, dir.free, { color: colors.textPrimary }]} numberOfLines={standalone ? undefined : 4}>
                    {item.excerpt}
                  </Text>
                ) : null}
              </>
            )}
          </Pressable>
        ) : null}

        {sided ? (
          <View style={styles.pictures}>
            <SidesCard {...sided} onPress={tap} onLongPress={menu.open} />
          </View>
        ) : pictures.length > 0 ? (
          // Under the text, within the margins, each labelled by what it shows; the double tap reaches them too.
          <View style={styles.pictures}>
            <PostPictures images={pictures} onPress={tap} onLongPress={menu.open} wall />
          </View>
        ) : null}
      </Bloom>

      {/* A poll under the words and a quoted post under everything it shows, outside the double tap, which they would swallow. */}
      {item.poll ? (
        <View style={styles.answer}>
          <PollBlock postId={item.id} poll={item.poll} />
        </View>
      ) : null}
      {item.quoted ? (
        <View style={styles.answer}>
          <QuoteCard quoted={item.quoted} />
        </View>
      ) : null}

      <PostActions item={item} engage={engage} onComment={standalone && onComment ? onComment : open} />
      {menu.sheet}

      <SheetSlot>
        {reporting ? (
          <ReportSheet
            visible
            target={item.targetType === 'library' ? { type: 'library_post', postId: item.id } : { type: 'image_post', postId: item.id }}
            blockable={{ userId: item.author.id, name: item.author.username }}
            onClose={() => setReporting(false)}
          />
        ) : null}
      </SheetSlot>
    </View>
  );
});

/** On iOS the system menu's own button lies over the ⋯ and takes its taps, so it answers as far as the ⋯ would: up and down, not into the byline. */
const MORE_REACH = reachSlop(MIN_TOUCH_TARGET, MIN_TOUCH_TARGET, { edge: REACH_OPEN, axis: 'y' });

/** The "⋯" at a post's top corner. */
function MoreButton({ label, onPress }: { label: string; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} reach="open" style={({ pressed }) => [styles.more, pressed && heldDim]}>
      <Icon name="more" size={22} color={colors.textPrimary} />
    </Pressable>
  );
}

/** A written post on its sheet (PostPaper.tsx). A title joins the words there, or stands over a sheet that something is drawn on. */
function WordsSheet({ item }: { item: FeedItem }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const sheet = useMemo(() => sheetFor(item, item.title, item.excerpt), [item]);
  const over = item.title && drawnOn(item.decor) ? item.title : null;
  const titleType = useStripType(sheet, over ?? '', TITLE_SIZE, TITLE_LINE);
  return (
    <>
      {over ? (
        <Text style={[styles.title, fontOf(sheet.paper) !== DEFAULT_WRITING_FONT && styles.written, dir.free, { ...titleType, color: colors.textPrimary }]} numberOfLines={3}>
          {over}
        </Text>
      ) : null}
      <PostOnPaper title={over ? null : item.title} body={item.excerpt ?? ''} decor={sheet} card testID="post-paper" />
    </>
  );
}

/** Title and words over pictures, on a strip of the paper their writer chose. */
function WrittenWords({
  decor,
  title,
  excerpt,
  standalone,
}: {
  decor: LetterDecor;
  title: string | null;
  excerpt: string | null;
  standalone: boolean;
}): React.JSX.Element {
  const dir = useDirection();
  const titleType = useStripType(decor, title ?? '', TITLE_SIZE, TITLE_LINE);
  const wordsType = useStripType(decor, excerpt ?? '', typography.sizes.text, 24);
  // A writing face has no bold of its own, so its title is set at the face's weight.
  const written = fontOf(decor.paper) !== DEFAULT_WRITING_FONT && styles.written;
  return (
    <PostStrip decor={decor} testID="post-strip">
      {title ? (
        <Text style={[styles.title, written, dir.free, titleType]} numberOfLines={standalone ? undefined : 3}>
          {title}
        </Text>
      ) : null}
      {excerpt ? (
        <Text style={[styles.excerpt, dir.free, wordsType]} numberOfLines={standalone ? undefined : 4} testID="post-strip-words">
          {excerpt}
        </Text>
      ) : null}
    </PostStrip>
  );
}

/**
 * The heart that blooms on a double-tap like: it grows past its size, settles and fades in about two thirds of a
 * second. Under Reduce Motion it only fades.
 */
function Bloom({ fired, children }: { fired: number; children: React.ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const seen = useRef(fired);
  useEffect(() => {
    if (fired === seen.current) return;
    seen.current = fired;
    scale.setValue(reduce ? 1 : 0.3);
    opacity.setValue(1);
    const grow = reduce ? Animated.delay(0) : springTo(scale, 1, 'bouncy');
    Animated.sequence([grow, Animated.delay(320), timing(opacity, 0, 220)]).start();
  }, [fired, reduce, scale, opacity]);
  return (
    <View>
      {children}
      <View pointerEvents="none" style={styles.bloomLayer} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={{ opacity, transform: [{ scale }] }}>
          <Icon name="heart-fill" size={92} color={colors.like} />
        </Animated.View>
      </View>
    </View>
  );
}

/**
 * A post's loading placeholder at the post's own spacing: the head line, a title, a couple of lines and the
 * pills. An untitled written post comes first, since that is most of a wall.
 */
export function FeedCardSkeleton({ titled = true, lines = 2 }: { titled?: boolean; lines?: number }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.post, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator }]}>
      <View style={styles.head}>
        <Skeleton width={AUTHOR} height={AUTHOR} radius={radii.pill} />
        <View style={styles.byline}>
          <SkeletonText size={typography.sizes.text} width="46%" />
        </View>
      </View>
      <View style={styles.words}>
        {titled ? <SkeletonText size={TITLE_SIZE} lineHeight={TITLE_LINE} width="62%" /> : null}
        {/* One paragraph, its lines with nothing between them. */}
        <View>
          {Array.from({ length: lines }, (_, i) => (
            <SkeletonText key={i} size={typography.sizes.text} width={i === lines - 1 ? '64%' : '94%'} />
          ))}
        </View>
      </View>
      <View style={styles.actions}>
        <Skeleton width={64} height={PILL} radius={radii.pill} />
        <Skeleton width={56} height={PILL} radius={radii.pill} />
        <View style={styles.spacer} />
        <Skeleton width={PILL} height={PILL} radius={radii.pill} />
        <Skeleton width={PILL} height={PILL} radius={radii.pill} />
      </View>
    </View>
  );
}

/** As many posts as reach the foot of the screen, the way the wall lays them out. */
export function FeedSkeleton({ style }: { style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const { height } = useWindowDimensions();
  const width = usePageWidth();
  const { t } = useI18n();
  const count = Math.max(2, Math.ceil(height / 200));
  // A few lines of a post run to two on a phone and fit on one across a tablet.
  const lines = width >= WIDE ? 1 : 2;
  return (
    <View style={style} accessibilityLabel={t('common.loading')}>
      {Array.from({ length: count }, (_, i) => (
        <FeedCardSkeleton key={i} titled={i % 3 !== 0} lines={lines} />
      ))}
    </View>
  );
}

/** Past this a short paragraph fits on one line. */
const WIDE = 600;
/** A title is bold and a size up from what is under it, in the face the rest of the post is in. */
const TITLE_SIZE = typography.sizes.text;
const TITLE_LINE = 25;
/**
 * A pill's height, and the width of one without a count: drawn at 36 and reaching 48 up and down; across, the row's
 * 8 gap is shared between neighbours, so 44.
 */
const PILL = 36;
/**
 * The gap between the text or pictures and the pills: 6 under the text, inside what opens the post, and the pill
 * row's own 6, which their reach takes. Inside the text's box, the later-drawn pills would steal the bottom of
 * its presses.
 */
const ACTIONS_ABOVE = spacing.ms;
/** The author's name: one line of the small size. */
const NAME_LINE = 18;

/**
 * One control under a post: a 20 pt glyph with its count, or the glyph alone in a box as wide as it is tall. Unfilled,
 * so all six and three counts of "5.6M" fit across a 360 pt phone; on is shown by the glyph (a red heart, a green
 * repost, a yellow bookmark). A count too long for the room left shrinks rather than wrapping or pushing the row off
 * the screen. The label says what pressing does, with the whole count after it ("Like (3,400)"), never the short one.
 */
function Action({
  icon,
  label,
  count,
  counted = false,
  on = false,
  tint,
  edge,
  inkCount = false,
  burst,
  onPress,
}: {
  icon: IconName;
  label: string;
  count?: number;
  /** The label already says how many ("3,400 comments"), so the count is not said again after it. */
  counted?: boolean;
  on?: boolean;
  /** The colour while on, when it is not the ink (a red heart, a green repost, a yellow bookmark). */
  tint?: string;
  /** The on glyph's hairline, where its colour alone is faint on the page. */
  edge?: string;
  /** The count stays in the ink while the glyph is tinted: the heart says it, the number counts it. */
  inkCount?: boolean;
  /** Goes up each time the icon should pop with a burst (a like). */
  burst?: number;
  onPress: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const dir = useDirection();
  const colour = tint ?? colors.textPrimary;
  const glyph = <Icon name={icon} size={20} color={colour} edge={edge} />;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count && !counted ? `${label} (${formatNumber(count, locale)})` : label}
      style={({ pressed }) => [styles.pill, count ? styles.pillCounted : null, { flexDirection: dir.row }, pressed && styles.pressed]}
    >
      {burst !== undefined ? (
        <HeartBurst fired={burst} color={colors.like} size={20}>
          {glyph}
        </HeartBurst>
      ) : (
        glyph
      )}
      {count ? <TickCount value={count} color={inkCount ? colors.textPrimary : (tint ?? colors.textPrimary)} /> : null}
    </Pressable>
  );
}

/** The height of a pill's count line, which the old number leaves through and the new one arrives through. */
const COUNT_LINE = 20;

/**
 * A pill's count ticking: on change the old number slides out and the new one rises in (up for more, down for
 * fewer) on the native driver's standard spring. Under Reduce Motion it just changes.
 */
function TickCount({ value, color }: { value: number; color: string }): React.JSX.Element {
  const { locale } = useI18n();
  const reduce = useReducedMotion();
  const [tick, setTick] = useState<{ now: number; was: number | null; up: boolean }>({ now: value, was: null, up: true });
  const p = useRef(new Animated.Value(1)).current;
  const changed = useEffectEvent((to: number) => {
    if (to === tick.now) return;
    if (reduce) {
      setTick({ now: to, was: null, up: true });
      return;
    }
    setTick({ now: to, was: tick.now, up: to > tick.now });
    p.setValue(0);
    // The count answers a tap on a control used all day: there inside 300 ms, with no bounce.
    const run = springTo(p, 1, 'chrome');
    run.start(({ finished }) => {
      if (finished) setTick((s) => ({ ...s, was: null }));
    });
    return () => run.stop();
  });
  // Once per change of the number; the previous value is read from the tick shown until now.
  useEffect(() => changed(value), [value]);
  const sign = tick.up ? 1 : -1;
  const leaving = p.interpolate({ inputRange: [0, 1], outputRange: [0, -sign * COUNT_LINE] });
  const arriving = p.interpolate({ inputRange: [0, 1], outputRange: [sign * COUNT_LINE, 0] });
  const fadeOut = p.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  return (
    <View style={styles.tick}>
      {tick.was !== null ? (
        <AnimatedText
          style={[styles.count, styles.tickOld, { color, opacity: fadeOut, transform: [{ translateY: leaving }] }]}
          numberOfLines={1}
          maxFontSizeMultiplier={fontScaleCap.fixedBox}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {formatCompact(tick.was, locale)}
        </AnimatedText>
      ) : null}
      <AnimatedText
        style={[styles.count, { color, opacity: p, transform: [{ translateY: arriving }] }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={COUNT_FIT}
        maxFontSizeMultiplier={fontScaleCap.fixedBox}
      >
        {formatCompact(tick.now, locale)}
      </AnimatedText>
    </View>
  );
}

/**
 * How far a pill's count may shrink: only three of the longest short forms ("12,3 Tsd.") beside a gift, share and
 * save on a 360 pt phone need it.
 */
const COUNT_FIT = 0.5;

const styles = StyleSheet.create({
  // No box: a hairline across the page under each post, the same room above and below it.
  post: { paddingTop: spacing.ms, paddingBottom: spacing.ms },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, marginBottom: spacing.sm },
  /* Author, kind and time on one line where they fit; otherwise kind and time wrap under the name rather than truncating it. */
  byline: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  whoLink: { flexShrink: 1 },
  who: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  meta: { flexShrink: 1, fontSize: typography.sizes.text },
  more: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginVertical: -6, marginEnd: -spacing.sm - 2 },
  // The 12 between a post's content and its pills is split between them, so the pills reach into a gap of their own (ACTIONS_ABOVE).
  words: { paddingHorizontal: layout.gutter, gap: 6, paddingBottom: spacing.xs + 2 },
  title: { fontSize: TITLE_SIZE, lineHeight: TITLE_LINE, fontWeight: typography.weights.bold },
  excerpt: { fontSize: typography.sizes.text, lineHeight: 24 },
  written: { fontWeight: typography.weights.regular },
  pictures: { paddingHorizontal: layout.gutter, paddingBottom: spacing.xs + 2 },
  held: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  answer: { paddingHorizontal: layout.gutter, paddingBottom: spacing.xs + 2 },
  bloomLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingTop: spacing.xs + 2 },
  // The row's gap either side of it counts once, which leaves room for one more digit when the counts are long.
  spacer: { flex: 1, marginHorizontal: -spacing.sm / 2 },
  pill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minWidth: PILL, height: PILL },
  // A pill with a count gives way first when the row is short of room, never below a round pill's width.
  pillCounted: { flexShrink: 1 },
  pressed: { opacity: pressedDim },
  count: { fontSize: typography.sizes.text, lineHeight: COUNT_LINE, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  // The count's window: one line tall, so a number sliding out is gone at its edge, and as narrow as the pill allows.
  tick: { flexShrink: 1, minWidth: 0, height: COUNT_LINE, overflow: 'hidden', justifyContent: 'center' },
  tickOld: { position: 'absolute', left: 0, right: 0 },
});
