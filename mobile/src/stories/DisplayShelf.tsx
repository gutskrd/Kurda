import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View, useWindowDimensions, type AccessibilityActionEvent, type ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import {
  DISPLAY_PLINTH,
  bookCloth,
  displayAt,
  displayFront,
  displayPlace,
  displaySettle,
  displaySize,
  isFinished,
  storyCoverFor,
  type DisplaySize,
  type StoryListItem,
} from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { ringRoom } from '../games/ringRoom';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { sectionLabel } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { StoryCover } from './covers';
import { levelName } from './labels';
import { minutesLeft } from './reading';
import { storyTextProps, storyTextStyle } from './storyText';

/** A touch that moves less than this is a tap on a book, not a swipe. */
const TAP = 6;
/** The spring that settles the shelf on a book: quick, and damped so it never swings back (the website's). */
const SPRING = { stiffness: 170, damping: 26, mass: 1 } as const;
/** How far past either end the shelf gives under a finger before it holds. */
const END_GIVE = 0.3;
/** The shelf's curves are sampled this often, in books, out to where the furthest have faded. */
const SAMPLE_STEP = 0.05;
const SAMPLE_REACH = 3.2;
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
 * Every book follows one animated position through curves sampled from the shared maths, so a move runs on the native
 * thread. The shelf takes a sideways swipe and gives an upright one back to the page, so the page still scrolls over
 * it; it finds the book under a tap from where it landed. Only the books near the plinth are drawn, so a long row costs
 * no more than a short one. For a screen reader it is one adjustable control whose activation opens the plinth's story.
 */
export function DisplayShelf({ shelf, title, stories, seeAll, onOpen }: DisplayShelfProps): React.JSX.Element | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const way = dir.rtl ? -1 : 1;
  const reduceMotion = useReducedMotion();
  const { width: windowWidth } = useWindowDimensions();
  const { column } = ringRoom(windowWidth);
  const size = displaySize(column);
  const count = stories.length;
  const [front, setFront] = useState(0);
  const at = Math.max(0, Math.min(front, count - 1));
  const current = stories[at];

  const position = useRef(new Animated.Value(at)).current;
  // Where the row stands, the book last on the plinth, and where a spring is taking it, read by the gestures between frames.
  const now = useRef(at);
  const shown = useRef(at);
  const spin = useRef<{ id: number; heading: number | null }>({ id: 0, heading: null });
  const counted = useRef(count);
  counted.current = count;

  // Every change of the position is followed here: a tick for the hand and the page told as another book reaches the plinth.
  useEffect(() => {
    const id = position.addListener(({ value }) => {
      now.current = value;
      const next = displayFront(value, counted.current);
      if (next === shown.current) return;
      shown.current = next;
      haptic('select');
      setFront(next);
    });
    return () => position.removeListener(id);
  }, [position]);

  /** Springs the row to `target`, starting at `velocity` books a second; a jump where motion is off. */
  const settle = (target: number, velocity = 0): void => {
    if (reduceMotion) {
      position.setValue(target);
      return;
    }
    const id = ++spin.current.id;
    spin.current.heading = target;
    Animated.spring(position, {
      toValue: target,
      velocity,
      ...SPRING,
      restDisplacementThreshold: 0.001,
      restSpeedThreshold: 0.001,
      useNativeDriver: true,
    }).start(() => {
      // A spring stopped by the next one reports after that one has started, so only the latest clears the heading.
      if (spin.current.id === id) spin.current.heading = null;
    });
  };
  /** Moves the row by `by` books from where it stands or is heading. */
  const turn = (by: number): void => settle(displayFront((spin.current.heading ?? Math.round(now.current)) + by, count));
  /** A tap `x` pixels across the stage: the plinth's book opens, any other comes onto the plinth. */
  const tap = (x: number): void => {
    const book = displayAt((x - column / 2) * way, shown.current, count, size);
    const story = stories[book];
    if (book === shown.current && story) onOpen(story);
    else settle(book);
  };
  // The gestures are made once for the shelf's shape and reach the latest render's moves through here.
  const moves = useRef({ settle, tap });
  moves.current = { settle, tap };

  // `swiping` says the touch has gone sideways and the row is the finger's; until then an upright move is the page's.
  const grabbed = useRef({ from: 0, caught: false, x: 0, swiping: false });
  const swipe = useMemo(
    () =>
      PanResponder.create({
        // The shelf hears every touch from its start, so a tap can find its book and a moving row can be caught.
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > TAP && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderGrant: (e) => {
          // A touch on a moving row catches it, as a scrolling list is caught, and is not also a tap on a book.
          const caught = spin.current.heading !== null;
          spin.current.heading = null;
          grabbed.current = { from: now.current, caught, x: e.nativeEvent.locationX, swiping: false };
          position.stopAnimation((value) => {
            grabbed.current.from = value;
            now.current = value;
          });
        },
        onPanResponderMove: (_, g) => {
          if (!grabbed.current.swiping) {
            if (Math.abs(g.dx) < TAP || Math.abs(g.dx) < Math.abs(g.dy)) return;
            grabbed.current.swiping = true;
          }
          if (counted.current < 2) return;
          // Drawn towards the start of the line, the books after the plinth come onto it.
          const to = grabbed.current.from - (g.dx * way) / size.pitch;
          const held = Math.max(0, Math.min(counted.current - 1, to));
          position.setValue(held + (to - held) * END_GIVE);
        },
        onPanResponderRelease: (_, g) => {
          if (!grabbed.current.swiping && Math.abs(g.dx) < TAP && Math.abs(g.dy) < TAP) {
            if (grabbed.current.caught) moves.current.settle(displaySettle(now.current, 0, counted.current));
            else moves.current.tap(grabbed.current.x);
            return;
          }
          const velocity = grabbed.current.swiping ? -(g.vx * 1000 * way) / size.pitch : 0;
          moves.current.settle(displaySettle(now.current, velocity, counted.current), velocity);
        },
        onPanResponderTerminate: () => moves.current.settle(displaySettle(now.current, 0, counted.current)),
        // An upright move belongs to the page; once the row is the finger's, it keeps it.
        onPanResponderTerminationRequest: () => !grabbed.current.swiping,
      }),
    [position, size.pitch, way],
  );

  // The shelf's curves for one book's offset from the plinth: where it stands, its size and turn, and how strongly it
  // is drawn, all mirrored for a right-to-left page.
  const curves = useMemo(() => {
    const inputRange: number[] = [];
    const steps = Math.round(SAMPLE_REACH / SAMPLE_STEP);
    for (let k = -steps; k <= steps; k++) inputRange.push(k * SAMPLE_STEP);
    const placed = inputRange.map((offset) => displayPlace(offset, size));
    return {
      inputRange,
      x: placed.map((p) => p.x * way),
      // Scaled from the foot of its middle, so every book stands on the plinth's line.
      lift: placed.map((p) => (size.height * (1 - p.scale)) / 2),
      scale: placed.map((p) => p.scale),
      turn: placed.map((p) => `${p.turn * way}deg`),
      opacity: placed.map((p) => p.opacity),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the size is made afresh each render from these two
  }, [size.pitch, size.height, way]);

  // Each book's moving parts, made once for the shelf's shape, so a render as another book reaches the plinth never
  // re-attaches a moving book.
  const parts = useMemo(
    () =>
      stories.map((_, i) => {
        const offset = Animated.add(Animated.multiply(position, -1), i);
        const curve = (outputRange: number[] | string[]) => offset.interpolate({ inputRange: curves.inputRange, outputRange, extrapolate: 'clamp' });
        return {
          opacity: curve(curves.opacity),
          transform: [
            { perspective: size.perspective },
            { translateX: curve(curves.x) },
            { translateY: curve(curves.lift) },
            { rotateY: curve(curves.turn) },
            { scale: curve(curves.scale) },
          ],
        };
      }),
    [stories, position, curves, size.perspective],
  );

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
        <Text style={[sectionLabel, styles.heading, dir.text, { color: colors.textSecondary }]} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {seeAll ? (
          <Pressable onPress={seeAll} accessibilityRole="button" reach="open" style={[styles.all, { flexDirection: dir.row }]} testID={`story-shelf-${shelf}-all`}>
            <Text style={[styles.allText, { color: colors.textSecondary }]}>{t('feed.seeAllSaved')}</Text>
            <Icon name="chevron-right" size={14} color={colors.textSecondary} style={dir.flip} />
          </Pressable>
        ) : null}
      </View>
      <View
        {...swipe.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={title}
        aria-valuetext={`${place(at)}: ${current.title}`}
        accessibilityHint={current.summary ?? undefined}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={onAction}
        testID="story-display"
        style={[styles.stage, { width: column, height: size.stage }]}
      >
        {/* The plinth and the books take no touches themselves, so a tap lands on the stage and is placed from its side. */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Plinth size={size} left={(column - size.plinth.width) / 2} face={plinth.face} side={plinth.side} />
          {stories.map((story, i) =>
            !near(i, at) ? null : (
              <ShelfBook
                key={story.id}
                story={story}
                parts={parts[i]!}
                size={size}
                left={(column - size.width - size.pages) / 2}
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

      {/* What the plinth's story is about, how far in the reader is or how long it is, and the one thing to do, between the arrows. */}
      <Text style={[styles.about, storyTextStyle(current.dialect), styles.centred, { color: colors.textSecondary, maxWidth: column }]} numberOfLines={2} {...storyTextProps(current.dialect)}>
        {current.summary ?? ''}
      </Text>
      {goesOn ? (
        <Progress story={current} />
      ) : (
        <View style={[styles.facts, { flexDirection: dir.row }]} testID="story-display-facts">
          {done ? <Icon name="check" size={15} color={colors.primary} /> : null}
          <Text style={[styles.factsText, { color: colors.textSecondary }]}>
            {done ? (
              <>
                <Text style={[styles.done, { color: colors.primary }]}>{t('stories.library.finished')}</Text>
                {' · '}
              </>
            ) : null}
            {levelName(current.level, t)} · {t('stories.minutes', { count: current.readingMinutes })}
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
          style={{ width: Math.min(240, column - 2 * (ARROW + spacing.ms)) }}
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
  const { width: windowWidth } = useWindowDimensions();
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
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const share = Math.max(0, Math.min(1, story.me?.share ?? 0));
  const percent = Math.round(share * 100);
  const words = `${t('stories.library.progress', { percent })} · ${t('stories.overview.minutesLeft', { count: minutesLeft(story.readingMinutes, share) })}`;
  return (
    <View style={[styles.progress, { flexDirection: dir.row }]} testID="story-display-progress">
      <View style={[styles.bar, { backgroundColor: colors.controlTrack }]}>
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

/** A book's moving parts, kept for as long as the shelf keeps its shape. */
interface BookParts {
  opacity: Animated.AnimatedNode;
  transform: Animated.WithAnimatedValue<ViewStyle['transform']>;
}

/**
 * One book on the shelf, its cover to the reader and seen from a little to its fore-edge's side: the back board peeks
 * past the page block, and the cover carries its painting in a window with the title printed under it in the cloth's
 * ink. The fore-edge follows the page's reading direction, as a book in that script is bound.
 */
const ShelfBook = memo(function ShelfBook({
  story,
  parts,
  size,
  left,
  mirror,
  layer,
  onPlinth,
}: {
  story: StoryListItem;
  parts: BookParts;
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
  return (
    <Animated.View
      testID={onPlinth ? 'story-display-front' : undefined}
      style={[
        styles.book,
        { left, bottom: size.plinth.front + size.plinth.top / 2, width: size.width + size.pages, height: size.height, zIndex: layer, opacity: parts.opacity, transform: parts.transform },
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
        <StoryCover slug={story.slug} cover={story.cover} radius={Math.round(radius * 0.7)} style={{ width: window, height: Math.round((window * 7) / 8) }} />
        <Text style={[styles.title, storyTextStyle(story.dialect), { color: ink, marginTop: pad * 0.8 }]} numberOfLines={2} {...storyTextProps(story.dialect)}>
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
