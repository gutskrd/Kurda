import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { STORY_LEVELS, bookCloth, shelfSize, storyCoverFor, type ShelfSize, type StoryListItem } from '@kurda/shared';
import { reachRoom } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { ringRoom } from '../games/ringRoom';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { FadeEdges } from '../theme/FadeEdges';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { DarkScheme, useTheme } from '../theme/ThemeProvider';
import { fitted, radii, spacing, typography } from '../theme/tokens';
import { StoryCover } from './covers';
import { levelName } from './labels';
import { storyTextProps, storyTextStyle } from './storyText';

/** The row's inset at either end, which its fade covers. */
const ROW_PAD = 20;
/** Air over the books, and under them the shelf's lip and the dark beneath it. */
const ROW_ABOVE = spacing.sm;
const ROW_BELOW = 26;
/** The case is darker than the dark page and the same in the light one, as on the website (`.story-bookcase`). */
const CASE_NIGHT = '#0b1013';
const CASE_DAY = '#10181c';
/** A book turns out over this long, easing in and out, as on the website. */
const TURN_MS = 800;
const TURN_EASE = Easing.bezier(0.65, 0, 0.35, 1);
/** The turn's curves are sampled this often, from closed (0) to open (1). */
const TURN_STEPS = 20;
/** The spine keeps its title clear of the bands at its head and of the level dots at its foot. */
const SPINE_HEAD = 22;
const SPINE_FOOT = 58;
/** A cover takes a page title at this width and shrinks it in step on a narrower one. */
const TITLE_COVER = 240;
/** The light lost by a face turned away: a cover dims as it goes round, a spine as it turns aside. */
const TURNED_DIM = 0.55;

export interface BookcaseShelf {
  key: string;
  /** In the reader's language. */
  title: string;
  stories: StoryListItem[];
  /** Opens the whole list this shelf is drawn from, when there is one. */
  seeAll?: () => void;
}

/**
 * The stories not read yet, on shelves as on the website (web/src/stories/Bookcase): spines out, with one book on each
 * shelf turned to show its cover. A tap on a spine turns that book out and the open one back in, with a light tick;
 * a tap on the cover, or Read under the shelf, opens the story. A shelf longer than the screen scrolls sideways and
 * brings the open book into view. The shelves stand in one dark case in both themes.
 *
 * A turn is each face swinging on the edge it shares with the other, in perspective, while the book's place on the shelf
 * widens from a spine to a cover; only the two books turning move. Under Reduce Motion a turn is a jump.
 */
export function Bookcase({ shelves, onOpen }: { shelves: BookcaseShelf[]; onOpen: (story: StoryListItem) => void }): React.JSX.Element | null {
  const { scheme } = useTheme();
  const { width } = useWindowDimensions();
  const size = shelfSize(ringRoom(width).column);
  if (shelves.length === 0) return null;
  const ground = scheme === 'dark' ? CASE_NIGHT : CASE_DAY;
  return (
    <DarkScheme>
      <View style={[styles.case, { backgroundColor: ground }]} testID="story-bookcase">
        {shelves.map((shelf) => (
          <Shelf key={`${shelf.key}:${shelf.stories.map((s) => s.id).join()}`} shelf={shelf} size={size} ground={ground} onOpen={onOpen} />
        ))}
      </View>
    </DarkScheme>
  );
}

/** The case while the library loads: two shelves of spines, so the page keeps its shape when the books arrive. */
export function BookcaseSkeleton(): React.JSX.Element {
  const { scheme } = useTheme();
  const { width } = useWindowDimensions();
  const size = shelfSize(ringRoom(width).column);
  const dir = useDirection();
  return (
    <DarkScheme>
      <View style={[styles.case, { backgroundColor: scheme === 'dark' ? CASE_NIGHT : CASE_DAY }]}>
        {[0, 1].map((shelf) => (
          <View key={shelf} style={styles.shelf}>
            <View style={[styles.head, { flexDirection: dir.row }]}>
              <SkeletonText size={typography.sizes.text} width={shelf === 0 ? 96 : 132} />
            </View>
            <View style={[styles.books, styles.still, { flexDirection: dir.row, gap: size.gap, paddingTop: ROW_ABOVE, paddingBottom: ROW_BELOW }]}>
              {Array.from({ length: 9 }, (_, i) => (
                <Skeleton key={i} width={size.spine} height={size.height} radius={radii.xs} />
              ))}
            </View>
          </View>
        ))}
      </View>
    </DarkScheme>
  );
}

function Shelf({ shelf, size, ground, onOpen }: { shelf: BookcaseShelf; size: ShelfSize; ground: string; onOpen: (story: StoryListItem) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduceMotion = useReducedMotion();
  const mirrored = dir.row === 'row-reverse';
  const { stories } = shelf;
  const [open, setOpen] = useState(0);
  const at = Math.min(open, stories.length - 1);
  const story = stories[at]!;
  const row = useRef<ScrollView>(null);
  const seen = useRef(0);
  const view = useRef(0);
  const content = useRef(0);
  // Set once the row has been scrolled by hand or a book chosen; from then on it stays where the reader put it.
  const moved = useRef(false);
  const room = reachRoom(ROW_ABOVE, ROW_BELOW);
  const step = size.spine + size.gap;
  // The row's length at rest: every book a spine but the open one.
  const length = ROW_PAD * 2 + (stories.length - 1) * step + size.cover;

  /** Scrolls the row so book `i`, once turned out, stands whole inside it. */
  const reveal = (i: number): void => {
    const shown = view.current;
    if (shown <= 0 || length <= shown) return;
    const start = ROW_PAD + i * step;
    const end = start + size.cover;
    // Counted from the row's start, which is its right end when the row is mirrored.
    const from = mirrored ? length - shown - seen.current : seen.current;
    let to = from;
    if (end + ROW_PAD > to + shown) to = end + ROW_PAD - shown;
    if (start - ROW_PAD < to) to = start - ROW_PAD;
    to = Math.max(0, Math.min(length - shown, to));
    if (Math.abs(to - from) < 1) return;
    const x = mirrored ? length - shown - to : to;
    // Not every platform reports a scroll it was told to make, so the row remembers where it sent itself.
    seen.current = x;
    row.current?.scrollTo({ x, animated: !reduceMotion });
  };

  // Right to left, the first book is on the right, so the row starts there until it has been scrolled by hand.
  const pinStart = (): void => {
    if (!mirrored || moved.current || view.current <= 0 || content.current <= 0) return;
    seen.current = Math.max(0, content.current - view.current);
    row.current?.scrollToEnd({ animated: false });
  };

  const choose = (i: number): void => {
    if (i === at) return;
    moved.current = true;
    haptic('select');
    setOpen(i);
    reveal(i);
  };

  const readLabel = t('stories.overview.read');
  return (
    <View style={styles.shelf} testID={`story-shelf-${shelf.key}`}>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} accessibilityRole="header" numberOfLines={1}>
          {shelf.title}
        </Text>
        {shelf.seeAll ? (
          <Pressable onPress={shelf.seeAll} accessibilityRole="button" reach="open" style={[styles.all, { flexDirection: dir.row }]} testID={`story-shelf-${shelf.key}-all`}>
            <Text style={[styles.allText, { color: colors.textSecondary }]}>{t('feed.seeAllSaved')}</Text>
            <Icon name="chevron-right" size={14} color={colors.textSecondary} style={dir.flip} />
          </Pressable>
        ) : null}
      </View>
      <View>
        {/* The shelf's edge catching the light under the books, and the dark under its lip. */}
        <View style={[styles.edge, { bottom: ROW_BELOW - 1 }]} />
        <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={[styles.under, { bottom: ROW_BELOW - 17 }]} pointerEvents="none" />
        <FadeEdges ground={ground} width={ROW_PAD}>
          <ScrollView
            ref={row}
            horizontal
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onLayout={(e) => {
              view.current = e.nativeEvent.layout.width;
              pinStart();
            }}
            onScroll={(e) => {
              seen.current = e.nativeEvent.contentOffset.x;
            }}
            onContentSizeChange={(width) => {
              content.current = width;
              pinStart();
            }}
            onScrollBeginDrag={() => {
              moved.current = true;
            }}
            contentContainerStyle={[styles.books, room.content, { flexDirection: dir.row, gap: size.gap }, mirrored ? styles.mirrored : null]}
            accessibilityLabel={shelf.title}
          >
            <ReachGroup gap={size.gap}>
              {stories.map((s, i) => (
                <Book
                  key={s.id}
                  story={s}
                  open={i === at}
                  size={size}
                  mirrored={mirrored}
                  label={i === at ? `${s.title}, ${readLabel}` : `${s.title}, ${levelName(s.level, t)}`}
                  onPress={() => (i === at ? onOpen(s) : choose(i))}
                />
              ))}
            </ReachGroup>
          </ScrollView>
        </FadeEdges>
      </View>
      {/* The open book's name, level and length, and the way into it. */}
      <View style={[styles.caption, { flexDirection: dir.row }]}>
        <View style={styles.captionText}>
          <Text style={[styles.captionTitle, storyTextStyle(story.dialect), { color: colors.textPrimary }]} numberOfLines={1} {...storyTextProps(story.dialect)}>
            {story.title}
          </Text>
          <Text style={[styles.captionMeta, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
            {levelName(story.level, t)} · {t('stories.minutes', { count: story.readingMinutes })}
          </Text>
        </View>
        <ClayButton
          label={readLabel}
          accessibilityLabel={`${story.title}, ${readLabel}`}
          size="compact"
          onPress={() => onOpen(story)}
          testID={`story-shelf-${shelf.key}-read`}
        />
      </View>
    </View>
  );
}

/**
 * One book: its spine and its cover, each swinging in perspective on the edge they share. Closed, the spine faces out
 * and the cover lies edge-on behind it; open, the cover faces out and the spine lies edge-on beside it. The spine is on
 * the left, as a left-to-right book is bound, and on the right in a mirrored row.
 */
function Book({
  story,
  open,
  size,
  mirrored,
  label,
  onPress,
}: {
  story: StoryListItem;
  open: boolean;
  size: ShelfSize;
  mirrored: boolean;
  label: string;
  onPress: () => void;
}): React.JSX.Element {
  const reduceMotion = useReducedMotion();
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) {
      turn.setValue(open ? 1 : 0);
      return;
    }
    // Widths are laid out, so the turn runs on the JavaScript thread; only the two books turning move.
    const run = Animated.timing(turn, { toValue: open ? 1 : 0, duration: TURN_MS, easing: TURN_EASE, useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [open, reduceMotion, turn]);

  const parts = useMemo(() => {
    const inputRange = Array.from({ length: TURN_STEPS + 1 }, (_, k) => k / TURN_STEPS);
    const angle = inputRange.map((v) => (v * Math.PI) / 2);
    const curve = (outputRange: number[] | string[]) => turn.interpolate({ inputRange, outputRange });
    const side = mirrored ? 1 : -1;
    return {
      spineWide: curve(angle.map((a) => size.spine * Math.cos(a))),
      coverWide: curve(angle.map((a) => size.cover * Math.sin(a))),
      spineTurn: curve(angle.map((a) => `${(side * a * 180) / Math.PI}deg`)),
      coverTurn: curve(angle.map((a) => `${(-side * (Math.PI / 2 - a) * 180) / Math.PI}deg`)),
      // The book's place on the shelf grows evenly from a spine to a cover, so the two books turning always take the
      // same room together and the row never changes length; mid-turn the faces stand out past it on both sides.
      overhang: curve(
        inputRange.map((v, k) => (size.spine + (size.cover - size.spine) * v - size.spine * Math.cos(angle[k]!) - size.cover * Math.sin(angle[k]!)) / 2),
      ),
      spineDim: curve(inputRange.map((v) => v * TURNED_DIM)),
      coverDim: curve(inputRange.map((v) => (1 - v) * TURNED_DIM)),
    };
  }, [turn, size.spine, size.cover, mirrored]);

  const { cloth, ink } = bookCloth(storyCoverFor(story).cover.hue);
  const perspective = size.cover * 4.5;
  const hinge = mirrored ? 'right' : 'left';
  const fore = mirrored ? 'left' : 'right';
  // The cover title scales with the cover, from the title size on a cover of TITLE_COVER.
  const titleFit = size.cover / TITLE_COVER;
  const titleLength = size.height - SPINE_HEAD - SPINE_FOOT;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: open }}
      reachSize={{ width: size.spine, height: size.height }}
      style={[styles.book, { height: size.height, zIndex: open ? 2 : 1 }]}
      testID={open ? 'story-book-open' : 'story-book'}
    >
      <Animated.View style={{ flexDirection: mirrored ? 'row-reverse' : 'row', marginHorizontal: parts.overhang }}>
        <Animated.View style={{ width: parts.spineWide, height: size.height }}>
          <Animated.View
            style={[
              styles.face,
              {
                [fore]: 0,
                width: size.spine,
                height: size.height,
                backgroundColor: cloth,
                transformOrigin: `${fore} center`,
                transform: [{ perspective }, { rotateY: parts.spineTurn }],
              },
            ]}
          >
            {/* The cloth rounds over the spine: dark where it turns away at either edge, lit a third of the way across. */}
            <LinearGradient
              colors={['rgba(0,0,0,0.24)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.22)']}
              locations={[0, 0.3, 0.56, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.band, { top: 7, borderColor: ink }]} />
            <View style={[styles.band, { bottom: 40, borderColor: ink }]} />
            {/* The title read down the spine, turned a quarter round from a line as long as the spine allows. */}
            <View style={[styles.spineTitleBox, { width: titleLength, height: size.spine, left: (size.spine - titleLength) / 2, top: SPINE_HEAD + (titleLength - size.spine) / 2 }]}>
              <Text style={[styles.spineTitle, storyTextStyle(story.dialect), styles.fromTop, { color: ink }]} numberOfLines={1} {...storyTextProps(story.dialect)}>
                {story.title}
              </Text>
            </View>
            {/* Its level as five dots, filled to it: readers are never shown the CEFR letters. */}
            <View style={styles.dots}>
              {STORY_LEVELS.map((n) => (
                <View key={n} style={[styles.dot, { backgroundColor: ink, opacity: n <= story.level ? 0.9 : 0.28 }]} />
              ))}
            </View>
            <Animated.View style={[StyleSheet.absoluteFill, styles.dark, { opacity: parts.spineDim }]} />
          </Animated.View>
        </Animated.View>
        <Animated.View style={{ width: parts.coverWide, height: size.height }}>
          <Animated.View
            style={[
              styles.face,
              styles.cover,
              {
                [hinge]: 0,
                width: size.cover,
                height: size.height,
                backgroundColor: cloth,
                transformOrigin: `${hinge} center`,
                transform: [{ perspective }, { rotateY: parts.coverTurn }],
              },
            ]}
          >
            <StoryCover slug={story.slug} cover={story.cover} radius={radii.none} style={StyleSheet.absoluteFill} />
            {/* The hinge beside the spine, and the dark at the cover's foot that its title stands on. */}
            <LinearGradient
              colors={['rgba(0,0,0,0.42)', 'rgba(0,0,0,0)', 'rgba(255,255,255,0.2)', 'rgba(255,255,255,0)']}
              locations={[0, 0.04, 0.05, 0.085]}
              start={{ x: mirrored ? 1 : 0, y: 0 }}
              end={{ x: mirrored ? 0 : 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']} locations={[0.48, 1]} style={StyleSheet.absoluteFill} />
            <Text
              style={[
                styles.coverTitle,
                storyTextStyle(story.dialect),
                { fontSize: fitted(typography.sizes.title, titleFit), lineHeight: Math.round(fitted(typography.sizes.title, titleFit) * 1.1) },
              ]}
              numberOfLines={3}
              {...storyTextProps(story.dialect)}
            >
              {story.title}
            </Text>
            <Animated.View style={[StyleSheet.absoluteFill, styles.dark, { opacity: parts.coverDim }]} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  case: { borderRadius: radii.lg, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.lg, overflow: 'hidden', marginBottom: spacing.lg },
  shelf: { gap: spacing.xs },
  head: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.ms, minHeight: 44, paddingStart: ROW_PAD, paddingEnd: spacing.ms },
  name: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  all: { alignItems: 'center', gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.sm },
  allText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  edge: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(243,241,236,0.22)' },
  under: { position: 'absolute', left: 0, right: 0, height: 16 },
  books: { alignItems: 'flex-end', paddingHorizontal: ROW_PAD },
  mirrored: { flexGrow: 1 },
  still: { overflow: 'hidden' },
  book: { flexShrink: 0 },
  face: { position: 'absolute', top: 0, overflow: 'hidden', borderRadius: radii.xs, backfaceVisibility: 'hidden' },
  cover: { justifyContent: 'flex-end' },
  band: { position: 'absolute', left: 0, right: 0, height: 5, borderTopWidth: 1, borderBottomWidth: 1, opacity: 0.4 },
  spineTitleBox: { position: 'absolute', justifyContent: 'center', transform: [{ rotate: '90deg' }] },
  spineTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.3 },
  // Down the spine from its head, whichever way the title's own script runs.
  fromTop: { textAlign: 'left' },
  dots: { position: 'absolute', left: 0, right: 0, bottom: 12, alignItems: 'center', flexDirection: 'column-reverse', gap: 3 },
  dot: { width: 4, height: 4, borderRadius: radii.pill },
  dark: { backgroundColor: '#000' },
  coverTitle: { marginStart: '10%', marginEnd: '8%', marginBottom: '7%', color: '#ffffff', fontWeight: typography.weights.bold, letterSpacing: -0.2 },
  caption: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.ms, paddingHorizontal: ROW_PAD },
  captionText: { flexShrink: 1, gap: 2 },
  captionTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  captionMeta: { fontSize: typography.sizes.text },
});
