import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import Svg, { Polygon } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import {
  DISPLAY_PLINTH,
  bookCloth,
  displayAt,
  displayFront,
  displayPlace,
  displaySettle,
  displaySize,
  isFinished,
  ringCatches,
  storyCoverFor,
  type DisplaySize,
  type StoryListItem,
} from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { ringRoom } from '../games/ringRoom';
import { useI18n } from '../i18n/I18nContext';
import { factsGap, sideBySide } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { sectionLabel } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { DRAG_SLOP } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { usePageWidth } from '../theme/pageWidth';
import { letGo, untilCaught } from '../theme/settle';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useLargeText } from '../a11y/useFontScale';
import { useSteady } from '../theme/useSteady';
import { StoryCover } from './covers';
import { levelName } from './labels';
import { minutesLeft } from './reading';
import { storyTextProps, storyTextStyle } from './storyText';

/** The spring that settles the shelf on a book: quick, and damped so it never swings back (the website's). */
const SPRING = { stiffness: 170, damping: 26, mass: 1 } as const;
/** How far past either end the shelf gives under a finger before it holds. */
const END_GIVE = 0.3;
/** The arrows beside the button, a fingertip across. */
const ARROW = 44;
/** Books further than this from the plinth have faded out, so they are not drawn at all. */
const DRAWN = 3;

/** Whether the book at i is close enough to the plinth to be drawn. */
const near = (i: number, at: number): boolean => Math.abs(i - at) <= DRAWN;

/** The progress line under the shelf. */
const BAR_WIDTH = 56;
const BAR_HEIGHT = 4;

export interface DisplayShelfProps {
  /** The shelf's key in the library's layout (shared story-shelves.ts), or `reading` for the stories begun. */
  shelf: string;
  /** In the reader's language. */
  title: string;
  stories: readonly StoryListItem[];
  /** Opens the whole list this shelf is drawn from, when there is one. */
  seeAll?: () => void;
  onOpen: (story: StoryListItem) => void;
}

/**
 * One shelf of the library, its stories standing with their covers out, as on the website (web/src/stories/DisplayShelf)
 * from the shared art/book.ts: the first stands on a plinth in the middle and the next ones beside it, cut off by the
 * column's edges in reading order. A swipe or a flick moves the row and it settles with a book on the plinth, with a
 * light tick as each arrives; a tap on a book beside the plinth brings it there, and a tap on the one on it opens it.
 * Under the shelf, what that story is about, then how far in the reader is for a story begun or its level and length
 * otherwise (marked as finished for one read to the end), and one button that goes on with it, starts it or reads it
 * again, between the arrows.
 *
 * Every book follows one position through the shared maths, on the phone's own engine, so the row stays under the finger
 * while the app is busy. The shelf takes a sideways swipe and leaves an upright one to the page, so the page still scrolls
 * over it; it finds the book under a tap from where it landed. Only the books near the plinth are drawn, so a long row costs
 * no more than a short one. For a screen reader it is one adjustable control whose activation opens the plinth's story.
 */
export function DisplayShelf({ shelf, title, stories, seeAll, onOpen }: DisplayShelfProps): React.JSX.Element | null {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const way = dir.rtl ? -1 : 1;
  const windowWidth = usePageWidth();
  const { column } = ringRoom(windowWidth);
  const large = useLargeText();
  const size = useMemo(() => displaySize(column), [column]);
  // The row runs on to the screen's own edges, as the games' ring does, so no book is cut off in the open page.
  const stage = Math.max(column, windowWidth);
  const count = stories.length;
  const [front, setFront] = useState(0);
  const at = Math.max(0, Math.min(front, count - 1));
  const current = stories[at];

  const position = useSharedValue(at);
  /** The book a spring is taking the row to; none while it stands or a finger has it. */
  const heading = useSharedValue<number | null>(null);
  const from = useSharedValue(at);
  const movedAt = useSharedValue(0);
  const caught = useSharedValue(false);

  // Another book on the plinth: a tick for the hand, and the page told.
  const arrive = useSteady((book: number) => {
    haptic('select');
    setFront(book);
  });
  useAnimatedReaction(
    () => displayFront(position.get(), count),
    (book, before) => {
      if (before !== null && book !== before) scheduleOnRN(arrive, book);
    },
  );
  // A list that has grown shorter leaves no row standing past its last book.
  useEffect(() => {
    if (position.get() > count - 1) position.set(Math.max(0, count - 1));
  }, [count, position]);

  /** Springs the row to `target`, starting at `velocity` books a second. */
  const go = useCallback(
    (target: number, velocity = 0): void => {
      'worklet';
      heading.set(target);
      position.set(
        withSpring(target, { ...SPRING, velocity }, (finished) => {
          'worklet';
          if (finished) heading.set(null);
        }),
      );
    },
    [heading, position],
  );
  /** Moves the row by `by` books from where it stands or is heading. */
  const turn = (by: number): void => go(displayFront((heading.get() ?? Math.round(position.get())) + by, count));

  const open = useSteady((book: number) => {
    const story = stories[book];
    if (story) onOpen(story);
  });
  const touch = useMemo(() => {
    const swipe = Gesture.Pan()
      .activeOffsetX([-DRAG_SLOP, DRAG_SLOP])
      // An upright move belongs to the page.
      .failOffsetY([-DRAG_SLOP, DRAG_SLOP])
      .onBegin(() => {
        // A touch on a row still seen moving catches it, as a scrolling list is caught, and is not also a tap on a book.
        caught.set(ringCatches(position.get(), heading.get()));
        if (caught.get()) cancelAnimation(position);
      })
      .onStart((e) => {
        cancelAnimation(position);
        heading.set(null);
        from.set(position.get() + (untilCaught(e.translationX, DRAG_SLOP) * way) / size.pitch);
      })
      .onUpdate((e) => {
        // Drawn towards the start of the line, the books after the plinth come onto it.
        const to = from.get() - (e.translationX * way) / size.pitch;
        const held = Math.max(0, Math.min(count - 1, to));
        position.set(held + (to - held) * END_GIVE);
        movedAt.set(Date.now());
      })
      .onEnd((e) => {
        const velocity = -(letGo(e.velocityX, movedAt.get()) * way) / size.pitch;
        go(displaySettle(position.get(), velocity, count), velocity);
      })
      .onFinalize((_, swiped) => {
        if (!swiped && caught.get()) go(displaySettle(position.get(), 0, count));
      });
    // The plinth's book opens; any other comes onto the plinth.
    const tap = Gesture.Tap()
      .maxDistance(DRAG_SLOP)
      .onEnd((e) => {
        if (caught.get()) return;
        const book = displayAt((e.x - stage / 2) * way, position.get(), count, size);
        if (book === displayFront(position.get(), count)) scheduleOnRN(open, book);
        else go(book);
      });
    return Gesture.Race(swipe, tap);
  }, [caught, heading, position, from, movedAt, go, open, way, size, count, stage]);

  if (!current) return null;
  const place = (i: number): string => t('games.ring.place', { n: i + 1, total: count });
  // A story begun goes on where the reader stopped; any other starts at its beginning, a finished one read again.
  const done = isFinished(current);
  const goesOn = !done && (shelf === 'reading' || isBegun(current));
  const label = t(done ? 'stories.overview.readAgain' : goesOn ? 'stories.continue' : 'stories.overview.read');
  const plinth = DISPLAY_PLINTH[colors.scheme];

  const onAction = (e: AccessibilityActionEvent): void => {
    if (e.nativeEvent.actionName === 'increment') turn(1);
    else if (e.nativeEvent.actionName === 'decrement') turn(-1);
    else if (e.nativeEvent.actionName === 'activate') onOpen(current);
  };

  return (
    <View style={styles.section} testID={`story-shelf-${shelf}`}>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Text style={[sectionLabel, styles.heading, dir.text, { color: colors.textSecondary }]} accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
        {seeAll ? (
          <Pressable onPress={seeAll} accessibilityRole="button" reach="open" style={[styles.all, { flexDirection: dir.row }]} testID={`story-shelf-${shelf}-all`}>
            <Text style={[styles.allText, { color: colors.textSecondary }]}>{t('feed.seeAllSaved')}</Text>
            <Icon name="chevron-right" size={14} color={colors.textSecondary} style={dir.flip} grows />
          </Pressable>
        ) : null}
      </View>
      <GestureDetector gesture={touch}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={title}
          aria-valuetext={`${place(at)}: ${current.title}`}
          accessibilityHint={current.summary ?? undefined}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
          onAccessibilityAction={onAction}
          testID="story-display"
          style={[styles.stage, { width: stage, height: size.stage }]}
        >
          {/* The plinth and the books take no touches themselves, so a tap lands on the stage and is placed from its side. */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Plinth size={size} left={(stage - size.plinth.width) / 2} face={plinth.face} side={plinth.side} />
            {stories.map((story, i) =>
              !near(i, at) ? null : (
                <ShelfBook
                  key={story.id}
                  story={story}
                  index={i}
                  position={position}
                  way={way}
                  size={size}
                  left={(stage - size.width - size.pages) / 2}
                  // Mirrored by hand unless the platform already mirrors the screen.
                  mirror={dir.row === 'row-reverse'}
                  // The books nearest the plinth are drawn over those further away.
                  layer={100 - Math.abs(i - at) * 4}
                  onPlinth={i === at}
                />
              ),
            )}
          </View>
        </View>
      </GestureDetector>

      {/* What the plinth's story is about, how far in the reader is or how long it is, and the one thing to do, between the arrows. */}
      <Text style={[styles.about, storyTextStyle(current.dialect), styles.centred, { color: colors.textSecondary, maxWidth: column }]} numberOfLines={2} {...storyTextProps(current.dialect)}>
        {current.summary ?? ''}
      </Text>
      {goesOn ? (
        <Progress story={current} />
      ) : (
        <View style={[styles.facts, { flexDirection: dir.row }]} testID="story-display-facts">
          {done ? <Icon name="check" size={15} color={colors.primary} grows /> : null}
          <Text style={[styles.factsText, { color: colors.textSecondary }]}>
            {done ? (
              <>
                <Text style={[styles.done, { color: colors.primary }]}>{t('stories.library.finished')}</Text>
                {factsGap(locale)}
              </>
            ) : null}
            {sideBySide([levelName(current.level, t), t('stories.minutes', { count: current.readingMinutes })], locale)}
          </Text>
        </View>
      )}
      <View style={[styles.go, { flexDirection: dir.row }]}>
        {count > 1 ? <Arrow way="back" label={t('stories.stack.previous')} disabled={at === 0} onPress={() => turn(-1)} /> : null}
        <ClayButton
          label={label}
          // Named with the story, since "Continue" or "Read" alone names none.
          accessibilityLabel={`${current.title}, ${label}`}
          tone="primary"
          size="large"
          onPress={() => onOpen(current)}
          style={{ width: large ? column - (count > 1 ? 2 * (ARROW + spacing.ms) : 0) : Math.min(240, column - 2 * (ARROW + spacing.ms)) }}
          testID="story-display-read"
        />
        {count > 1 ? <Arrow way="on" label={t('stories.stack.next')} disabled={at === count - 1} onPress={() => turn(1)} /> : null}
      </View>
    </View>
  );
}

/** The shape of a shelf while the library loads: its name, a book on its plinth, and the lines under it. */
export function DisplayShelfSkeleton({ wide }: { wide?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const windowWidth = usePageWidth();
  const { column } = ringRoom(windowWidth);
  const size = displaySize(column);
  const plinth = DISPLAY_PLINTH[colors.scheme];
  return (
    <View style={styles.section}>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <SkeletonText size={typography.sizes.text} width={wide ? 132 : 96} />
      </View>
      <View style={{ width: column, height: size.stage }}>
        <Plinth size={size} left={(column - size.plinth.width) / 2} face={plinth.face} side={plinth.side} />
        <View style={[styles.book, { left: (column - size.width) / 2, bottom: size.plinth.front + size.plinth.top / 2 }]}>
          <Skeleton width={size.width} height={size.height} radius={Math.round(size.width * 0.07)} />
        </View>
      </View>
      <SkeletonText size={typography.sizes.text} width={Math.round(column * 0.7)} />
      <Skeleton width={Math.min(240, column - 2 * (ARROW + spacing.ms))} height={ARROW} radius={radii.pill} />
    </View>
  );
}

/** Whether the reader has begun a story and not finished it, as the bookmarks' shelf may hold. */
function isBegun(story: StoryListItem): boolean {
  return (story.me?.share ?? 0) > 0 && !story.me?.finishedAt;
}

/** How far into the plinth's story the reader is, as a line that fills and in words. */
function Progress({ story }: { story: StoryListItem }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const share = Math.max(0, Math.min(1, story.me?.share ?? 0));
  const percent = Math.round(share * 100);
  const words = sideBySide([t('stories.library.progress', { percent }), t('stories.overview.minutesLeft', { count: minutesLeft(story.readingMinutes, share) })], locale);
  return (
    <View style={[styles.progress, { flexDirection: dir.row }]} testID="story-display-progress">
      <View style={[styles.bar, { backgroundColor: colors.meterTrack }]}>
        <View style={[styles.barFill, { width: BAR_WIDTH * share, backgroundColor: colors.primary }, dir.rtl ? styles.barEnd : null]} />
      </View>
      <Text style={[styles.progressText, { color: colors.textSecondary }]}>{words}</Text>
    </View>
  );
}

/** The plinth under the middle of the stage: its lit top face narrowing as it goes back, and its front a step darker. */
function Plinth({ size, left, face, side }: { size: DisplaySize; left: number; face: string; side: string }): React.JSX.Element {
  const { width, top, front } = size.plinth;
  const inset = width * 0.04;
  return (
    <View style={[styles.plinth, { left, width, height: top + front }]}>
      <Svg width={width} height={top}>
        <Polygon points={`${inset},0 ${width - inset},0 ${width},${top} 0,${top}`} fill={face} />
      </Svg>
      <View style={[styles.plinthFront, { height: front, backgroundColor: side }]} />
    </View>
  );
}

/**
 * One book on the shelf, its cover to the reader and seen from a little to its fore-edge's side: the back board peeks
 * past the page block, and the cover carries its painting in a window with the title printed under it in the cloth's
 * ink. The fore-edge follows the page's reading direction, as a book in that script is bound.
 */
const ShelfBook = memo(function ShelfBook({
  story,
  index,
  position,
  way,
  size,
  left,
  mirror,
  layer,
  onPlinth,
}: {
  story: StoryListItem;
  index: number;
  position: SharedValue<number>;
  /** 1 on a page read from the left, -1 on one read from the right. */
  way: 1 | -1;
  size: DisplaySize;
  left: number;
  mirror: boolean;
  layer: number;
  onPlinth: boolean;
}): React.JSX.Element {
  const { cloth, ink, board } = bookCloth(storyCoverFor(story).cover.hue);
  const radius = Math.round(size.width * 0.07);
  const pad = Math.round(size.width * 0.11);
  const window = size.width - 2 * pad;
  // The cover stands at the binding's side, the pages and the board at the fore-edge's.
  const start = mirror ? { right: 0 } : { left: 0 };
  const end = (by: number) => (mirror ? { left: by } : { right: by });
  // Where it stands, its size and turn, and how strongly it is drawn, by how far it is from the plinth.
  const stands = useAnimatedStyle(() => {
    const place = displayPlace(index - position.get(), size);
    return {
      opacity: place.opacity,
      transform: [
        { perspective: size.perspective },
        { translateX: place.x * way },
        // Scaled from the foot of its middle, so every book stands on the plinth's line.
        { translateY: (size.height * (1 - place.scale)) / 2 },
        { rotateY: `${place.turn * way}deg` },
        { scale: place.scale },
      ],
    };
  });
  return (
    <Animated.View
      testID={onPlinth ? 'story-display-front' : undefined}
      style={[
        styles.book,
        { left, bottom: size.plinth.front + size.plinth.top / 2, width: size.width + size.pages, height: size.height, zIndex: layer },
        stands,
      ]}
    >
      <View style={[styles.part, end(0), { width: size.width, height: size.height, borderRadius: radius, backgroundColor: board }]} />
      <View
        style={[
          styles.part,
          styles.pages,
          end(Math.round(size.pages * 0.3)),
          { top: size.height * 0.035, width: size.pages * 1.5, height: size.height * 0.93 },
          mirror ? styles.pagesStart : styles.pagesEnd,
        ]}
      />
      <View style={[styles.part, styles.cover, start, { width: size.width, height: size.height, borderRadius: radius, backgroundColor: cloth, paddingTop: pad, paddingHorizontal: pad }]}>
        {/* The hinge along the spine: one shade step, the cover's only one. */}
        <View style={[styles.hinge, mirror ? { right: size.width * 0.06 } : { left: size.width * 0.06 }]} />
        <StoryCover slug={story.slug} cover={story.cover} radius={Math.round(radius * 0.7)} style={{ width: window, height: Math.round((window * 7) / 8) }} card />
        <Text style={[styles.title, storyTextStyle(story.dialect), { color: ink, marginTop: pad * 0.8 }]} maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={2} {...storyTextProps(story.dialect)}>
          {story.title}
        </Text>
      </View>
    </Animated.View>
  );
});

/** A round button beside Continue that moves the row a book back or on, pointing the way it moves. */
function Arrow({ way, label, disabled, onPress }: { way: 'back' | 'on'; label: string; disabled: boolean; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={`story-display-${way}`}
      style={[styles.arrow, { borderColor: colors.separator, backgroundColor: colors.glassFill, opacity: disabled ? 0.4 : 1 }]}
    >
      <Icon name={way === 'on' ? 'chevron-right' : 'chevron-left'} size={20} color={colors.textSecondary} style={dir.flip} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { alignItems: 'center', gap: spacing.ms, marginBottom: spacing.lg },
  // The shelf's name at the start of the line and, when there is one, the way to the whole list at its end.
  head: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-between', gap: spacing.ms, minHeight: 44, marginBottom: -spacing.sm },
  heading: { flexShrink: 1 },
  all: { alignItems: 'center', gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.sm, marginEnd: -spacing.sm },
  allText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  stage: { overflow: 'hidden' },
  plinth: { position: 'absolute', bottom: 0 },
  plinthFront: { borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
  book: { position: 'absolute' },
  part: { position: 'absolute', top: 0 },
  pages: { backgroundColor: '#EFE8DA', borderColor: '#D9D0BF', borderWidth: 1 },
  pagesEnd: { borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  pagesStart: { borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
  cover: { overflow: 'hidden' },
  hinge: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: 'rgba(0,0,0,0.22)' },
  title: { fontSize: typography.sizes.text, lineHeight: 19, fontWeight: typography.weights.semibold },
  centred: { textAlign: 'center' },
  about: { fontSize: typography.sizes.text, lineHeight: 24, minHeight: 48 },
  facts: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, marginTop: -spacing.xs },
  factsText: { fontSize: typography.sizes.text, textAlign: 'center' },
  done: { fontWeight: typography.weights.semibold },
  progress: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: -spacing.xs },
  bar: { width: BAR_WIDTH, height: BAR_HEIGHT, borderRadius: radii.pill, overflow: 'hidden' },
  barFill: { height: BAR_HEIGHT, borderRadius: radii.pill },
  barEnd: { alignSelf: 'flex-end' },
  progressText: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  go: { alignItems: 'center', justifyContent: 'center', gap: spacing.ms },
  arrow: { width: ARROW, height: ARROW, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
