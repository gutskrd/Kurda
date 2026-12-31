import { memo, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Animated, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import { Text, AnimatedText } from '../theme/Text';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { useAccountGate } from '../auth/AccountGate';
import { haptic } from '../feedback/haptics';
import { heldDim } from '../theme/MotionParts';
import { wheelUp } from '../theme/Wheel';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { DayFace } from '../roj/DayFace';
import { FACE_ROW, FaceRow, useComing } from '../roj/FaceRow';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { useAgo } from '../notifications/useAgo';
import { formatCompact, sideBySide } from '../i18n/format';
import { springTo } from '../theme/animate';
import { useDirection } from '../reports/direction';
import { PostGiftsRow } from './PostGifts';
import { Bloom, type Bloomed } from './Bloom';
import { MineMark, OthersReacted } from './PostFaces';
import { usePostDeeds, type PostDeed, type PostDeeds } from './usePostDeeds';
import { usePostWheel } from './PostWheel';
import { useBroughtInSight } from './PostScroll';
import { facesOut, shutFaces, usePostEngagement, type Mine, type PostEngagementState } from './usePostEngagement';
import { VoiceOnPaper } from './VoiceOnPaper';
import { someWait, speakersOf } from './voice/speakers';
import { VoiceButton } from './voice/VoiceFace';
import { feedImages, spokenKind, voiceAlone, type FeedItem } from './types';
import { PostPictures } from '../composer/PostPictures';
import { menuPostOf, usePostMenu } from '../composer/PostExtras';
import { useHiddenByBlock } from '../social/blocks';
import { MakerFaces, madeBy, useMakers } from '../social/Makers';
import { MentionText, PaperMentions } from '../social/MentionText';
import { postPlace, useMentionsOf, usePeopleActions, withActions } from '../social/mentions';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { pressedDim } from '../theme/motion';
import { HeldNote } from '../pictures/PictureReview';
import { usePageWidth } from '../theme/pageWidth';
import { useAnimated } from '../theme/useAnimated';
import { DEFAULT_WRITING_FONT, drawnOn, mentionInk, paperOfPost, type LetterDecor } from '@kurda/shared';
import { SeveralMark } from './PostArt';
import { PostOnPaper, PostStrip, decorated, madeWhole, sheetFor, useStripType } from './PostPaper';
import { fontOf } from '../writing/faces';
import { withStickers } from '../letters/stickerKit';
import { PollBlock } from './PollBlock';
import { QuoteCard } from './QuoteCard';
import { SidesCard } from './SidesCard';
import { firstPage, openingPicture, openingPoll } from './mixed';
import { sidesOf } from './postSides';
import { SealedName } from '../social/SealedName';
import { openPerson } from '../social/openPerson';

/** The author's avatar: big enough to recognise, small enough for one line. */
const AUTHOR = 32;
/**
 * Two taps closer than this are a double tap. It is also how long a single tap waits before opening the post, so
 * it is as short as a comfortable double tap; the press shows feedback at once, so the wait is never silent.
 */
export const DOUBLE_TAP_MS = 220;

/**
 * The row of pills under a post, a few of everybody's reactions at the far end, with the post's gifts in a small row above
 * them (PostGifts). Reacting brings the faces in where the pills stand.
 */
export function PostActions({ item, engage, does }: { item: FeedItem; engage: PostEngagementState; does: PostDeeds }): React.JSX.Element {
  const dir = useDirection();
  const { colors } = useTheme();
  const width = usePageWidth();
  const { deeds, sheets, gifts, showReacted } = does;
  const { answering, mine, shown } = engage;
  const shut = answering.row === 'shut';
  const coming = useComing(!shut);
  const place = useRef<View>(null);
  const bring = useBroughtInSight();
  useEffect(() => {
    if (!shut && place.current) bring?.(place.current);
  }, [shut, bring]);
  const others = <OthersReacted reacted={shown.reacted} size={OTHERS} ink={colors.textPrimary} line={colors.background} onPress={showReacted} />;
  // On a narrow page the pills leave no room for them, and they stand over the row.
  const beside = width - 2 * layout.gutter >= deeds.length * (PILL + spacing.sm) + OTHERS_ROOM;
  return (
    <>
      <PostGiftsRow item={item} gifts={gifts.gifts} />
      {beside || shown.reacted.count === 0 ? null : <View style={[styles.others, { flexDirection: dir.row }]}>{others}</View>}
      <View ref={place} collapsable={false}>
        <Animated.View style={[styles.actions, { flexDirection: dir.row, opacity: coming.away }]} pointerEvents={shut ? 'auto' : 'none'} {...(shut ? {} : decorative())}>
          {/* The pills share the row's gap between them, and the 12 above them with what they are under. */}
          <ReachGroup gap={spacing.sm} rowGap={ACTIONS_ABOVE}>
            {deeds.map(({ key, ...deed }) => (
              <Action key={key} {...deed} testID={`post-${key}`} />
            ))}
            {beside ? <View style={styles.spacer} /> : null}
            {beside ? others : null}
          </ReachGroup>
        </Animated.View>
        <FaceRow
          mine={mine?.mark ?? null}
          mineFace={mine?.face ?? null}
          faces={answering.faces}
          row={answering.row}
          coming={coming}
          width={width}
          bottom={(PILL - FACE_ROW) / 2}
          ink={colors.textPrimary}
          onPick={(mark) => answering.pick(null, mark)}
          onRow={answering.setRow}
          onDelete={answering.forget}
        />
      </View>
      {sheets}
    </>
  );
}

/**
 * One post on the wall, written or a picture, in one shape: a header line (author, age, "⋯"), the text, the
 * pictures, and a row of pills (`PostActions`). A double tap reacts, and the reaction blooms; a single tap opens the post;
 * a finger held down opens its round menu (PostWheel.tsx).
 * `standalone` is the post on its own page. Memoised, since reacting to one post re-renders the wall.
 */
export const FeedCard = memo(function FeedCard({
  item,
  standalone = false,
  onDeleted,
  onComment,
  onWall = false,
}: {
  item: FeedItem;
  /** The post on its own page. */
  standalone?: boolean;
  /** Told when its author deletes it from its menu, so a page showing it can close. */
  onDeleted?: () => void;
  /** On the post's own page, where its comments already are: the comments pill goes to them. */
  onComment?: () => void;
  /** On the home wall, whose posts can be turned down or their author quieted (feed/quiet.ts); the wall leaves those out. */
  onWall?: boolean;
}): React.JSX.Element | null {
  const navigation = useNavigation<RootNavigation>();
  // A guest reads the wall; reacting is the account's (auth/AccountGate).
  const { require } = useAccountGate();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  // The reaction given last by a double tap or from the round menu, which blooms in the middle of the post.
  const [bloomed, setBloomed] = useState<Bloomed | null>(null);
  const bloom = useCallback((mine: Mine) => setBloomed((was) => ({ n: (was?.n ?? 0) + 1, mine })), []);
  const engage = usePostEngagement(item);
  const { love, twice, answering } = engage;

  const open = useCallback(() => {
    if (standalone) return;
    if (item.targetType === 'library') navigation.navigate('LibraryPost', { postId: item.id });
    else navigation.navigate('MemeDetail', { postId: item.id });
  }, [navigation, item.targetType, item.id, standalone]);
  // The post's sheet, behind its "⋯" (and as an action for a screen reader). Blocking the author on its own
  // page closes the page, as deleting does; on a wall the card simply leaves.
  const makers = useMakers(item);
  const speakers = speakersOf(item);
  const gone = item.author.unavailable === true && !makers;
  const menu = usePostMenu(menuPostOf(item), { onDeleted, onActivate: open, onBlocked: standalone ? onDeleted : undefined, onWall });
  const mentions = useMentionsOf(postPlace(item), item.id, item.mentions);
  const called = useMemo(() => (mentions?.length ? { mentions } : null), [mentions]);
  const does = usePostDeeds(item, engage, standalone && onComment ? onComment : open);
  const { hold, wheel } = usePostWheel({
    item,
    menu,
    engage,
    deeds: does.deeds,
    onReact: (given) => {
      bloom(given);
      answering.give(null, given.mark);
    },
  });
  const people = usePeopleActions();
  const look = { color: colors.accentText };
  const blocked = useHiddenByBlock();
  const openAuthor = (): void => (makers ? makers.open() : openPerson(navigation, item.author.id, item.author));

  /*
   * One tap opens the post; two quick taps react to it, so the first tap waits briefly for a second. A double tap on
   * a post reacted to already changes nothing. With faces out, on this post or another, a tap puts them away.
   */
  const lastTap = useRef(0);
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => (single.current ? clearTimeout(single.current) : undefined), []);
  const tap = useCallback(() => {
    if (wheelUp()) return;
    if (facesOut()) return shutFaces();
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      if (single.current) clearTimeout(single.current);
      single.current = null;
      // A guest's double tap asks for the account before anything blooms.
      if (!require('react')) return;
      haptic('tap');
      bloom(twice);
      love();
      return;
    }
    lastTap.current = now;
    single.current = setTimeout(() => {
      single.current = null;
      open();
    }, DOUBLE_TAP_MS);
  }, [bloom, twice, love, open, require]);

  const said = t(spokenKind(item));
  // Kept content of a suspended or banned account names nobody and opens nothing.
  const who = madeBy(item, t);
  // Each picture with the stickers stuck on it.
  // Of a post whose pages are of several kinds the first page alone, as on a small card (mixed.ts).
  const pictures = withStickers(feedImages(item), item.decor).slice(0, !firstPage(item) ? undefined : openingPicture(item) ? 1 : 0);
  const poll = openingPoll(item);
  const when = useAgo(item.at);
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
  if ([item.author, ...(item.makers ?? [])].some((p) => blocked.has(p.id))) return null;

  return (
    <View style={[styles.post, !standalone && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator }]}>
      {/*
        One line: author and age, with the "⋯" at the end. The picture, name and "⋯" each reach a fingertip
        up and down and split the gaps between them.
      */}
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <ReachGroup gap={spacing.sm}>
          {gone ? (
            <Avatar name="" size={AUTHOR} photoUrl={null} />
          ) : makers ? (
            // Hidden from a screen reader, which reads the names beside them.
            <Pressable onPress={openAuthor} {...decorative()} testID="post-makers" style={({ pressed }) => pressed && heldDim}>
              <MakerFaces people={makers.people} size={AUTHOR} ground={colors.background} />
            </Pressable>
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
                accessibilityRole={makers ? 'button' : 'link'}
                reachSize={{ height: NAME_LINE }}
                testID="post-author"
                style={({ pressed }) => [styles.whoLink, pressed && heldDim]}
              >
                <SealedName member={!makers && item.author.member}>
                  <Text style={[styles.who, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                    {who}
                  </Text>
                </SealedName>
              </Pressable>
            )}
            <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>
              {sideBySide([...(item.firstPost ? [t('firstPost.mark')] : []), when], locale)}
            </Text>
          </View>
          {menu.open ? <MoreButton label={t('post.menu')} onPress={menu.open} /> : null}
        </ReachGroup>
      </View>

      {/* Your own post while its pictures wait for a person: only you see it meanwhile. */}
      {item.review === 'held' ? <HeldNote body={someWait(speakers) ? 'voice.held' : undefined} style={styles.held} testID="post-held" /> : null}

      <PaperMentions.Provider value={called}>
        <GestureDetector gesture={hold} touchAction="pan-y">
          <Bloom of={bloomed}>
            {words ? (
              <Pressable
                onPress={tap}
                {...withActions(menu.a11y, people([item.title, item.excerpt].filter(Boolean).join(' '), mentions))}
                accessibilityRole={standalone ? undefined : 'button'}
                accessibilityLabel={item.title ? `${said}: ${item.title}` : `${said} — ${who}`}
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
                      <MentionText text={item.title} {...called} look={look} style={[styles.title, dir.own, { color: colors.textPrimary }]} numberOfLines={standalone ? undefined : 3} />
                    ) : null}
                    {item.excerpt ? (
                      <MentionText text={item.excerpt} {...called} look={look} style={[styles.excerpt, dir.own, { color: colors.textPrimary }]} numberOfLines={standalone ? undefined : 4} />
                    ) : null}
                  </>
                )}
              </Pressable>
            ) : null}

            {sided ? (
              <View style={styles.pictures}>
                <SidesCard {...sided} onPress={tap} />
              </View>
            ) : pictures.length > 0 ? (
              // Under the text, within the margins, each labelled by what it shows; the double tap reaches them too.
              <View style={styles.pictures}>
                <PostPictures images={pictures} onPress={tap} wall />
                {firstPage(item) ? <SeveralMark item={item} /> : null}
              </View>
            ) : null}
          </Bloom>
        </GestureDetector>
      </PaperMentions.Provider>

      {/* A voice, a poll under the words and a quoted post under everything it shows, outside the double tap, which they would swallow. */}
      {speakers.length > 0 ? (
        <View style={styles.answer}>
          {voiceAlone(item) ? (
            <VoiceOnPaper speakers={speakers} paper={paperOfPost(item)} byItself={standalone} />
          ) : (
            <VoiceButton speakers={speakers} look={{ ink: colors.textPrimary, glyph: colors.background }} byItself={standalone} />
          )}
        </View>
      ) : null}
      {poll ? (
        <View style={styles.answer}>
          <PollBlock postId={item.id} poll={poll} />
        </View>
      ) : null}
      {item.quoted ? (
        <View style={styles.answer}>
          <QuoteCard quoted={item.quoted} />
        </View>
      ) : null}

      <PostActions item={item} engage={engage} does={does} />
      {menu.sheet}
      {makers?.sheet}
      {wheel}
    </View>
  );
});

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
  const called = useContext(PaperMentions);
  return (
    <>
      {over ? (
        <MentionText
          text={over}
          {...called}
          look={{ color: colors.accentText }}
          style={[styles.title, fontOf(sheet.paper) !== DEFAULT_WRITING_FONT && styles.written, dir.own, { ...titleType, color: colors.textPrimary }]}
          numberOfLines={3}
        />
      ) : null}
      <View>
        <PostOnPaper title={over ? null : item.title} body={item.excerpt ?? ''} decor={sheet} card whole={madeWhole(item, sheet)} pictures={feedImages(item)} testID="post-paper" />
        <SeveralMark item={item} />
      </View>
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
  const called = useContext(PaperMentions);
  const look = mentionInk(decor.paper);
  return (
    <PostStrip decor={decor} testID="post-strip">
      {title ? (
        <MentionText text={title} {...called} look={look} style={[styles.title, written, dir.own, titleType]} numberOfLines={standalone ? undefined : 3} />
      ) : null}
      {excerpt ? (
        <MentionText text={excerpt} {...called} look={look} style={[styles.excerpt, dir.own, wordsType]} numberOfLines={standalone ? undefined : 4} testID="post-strip-words" />
      ) : null}
    </PostStrip>
  );
}

/**
 * A post's loading placeholder at the post's own spacing: the head line, a title, a couple of lines and the
 * pills. An untitled written post comes first, since that is most of a wall.
 */
export function FeedCardSkeleton({ titled = true, lines = 2 }: { titled?: boolean; lines?: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.post, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.separator }]}>
      <View style={[styles.head, { flexDirection: dir.row }]}>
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
      <View style={[styles.actions, { flexDirection: dir.row }]}>
        {['react', 'comment', 'repost', 'save', 'share', 'gift'].map((deed) => (
          <Skeleton key={deed} width={PILL} height={PILL} radius={radii.pill} />
        ))}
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
/** The faces in the row: the reader's own, and everybody else's at the far end. */
const OTHERS = 30;
/** The room three of them take. */
const OTHERS_ROOM = 82;
/**
 * The gap between the text or pictures and the pills: 6 under the text, inside what opens the post, and the pill
 * row's own 6, which their reach takes. Inside the text's box, the later-drawn pills would steal the bottom of
 * its presses.
 */
const ACTIONS_ABOVE = spacing.ms;
/** The author's name: one line of the small size. */
const NAME_LINE = 18;

/**
 * One control under a post: a 20 pt glyph with its count, the glyph alone in a box as wide as it is tall, or the reader's
 * own reaction in the glyph's place. A count too long for the room left shrinks rather than wrapping or pushing the row off
 * the screen; the label says it whole.
 */
function Action({ icon, label, count, mine, onPress, testID }: Omit<PostDeed, 'key'> & { testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!mine }}
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.pill, count ? styles.pillCounted : null, { flexDirection: dir.row }, pressed && styles.pressed]}
    >
      {mine ? <MineMark mine={mine} size={OTHERS} ink={colors.textPrimary} /> : <Icon name={icon} size={20} color={colors.textPrimary} />}
      {count ? <TickCount value={count} color={colors.textPrimary} /> : null}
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
  const p = useAnimated(1);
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

/** How far a pill's count may shrink: only the longest short forms ("12,3 Tsd.") on a narrow phone need it. */
const COUNT_FIT = 0.5;

const styles = StyleSheet.create({
  // No box: a hairline across the page under each post, the same room above and below it.
  post: { paddingTop: spacing.ms, paddingBottom: spacing.ms },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, marginBottom: spacing.sm },
  /* Author and time on one line where they fit; otherwise the time wraps under the name rather than truncating it. */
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
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingTop: spacing.xs + 2 },
  others: { paddingHorizontal: layout.gutter, paddingTop: spacing.xs + 2 },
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
