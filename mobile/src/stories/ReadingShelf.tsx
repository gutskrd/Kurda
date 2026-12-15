import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View, useWindowDimensions, type AccessibilityActionEvent, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import {
  bookCloth,
  stackAt,
  stackFront,
  stackOrder,
  stackPlace,
  stackSettle,
  stackSize,
  storyCoverFor,
  type StackSize,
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
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { StoryCover } from './covers';
import { levelName } from './labels';
import { minutesLeft } from './reading';
import { storyTextProps, storyTextStyle } from './storyText';

/** A touch that moves less than this is a tap on a book, not a drag. */
const TAP = 6;
/** The spring that settles the pile on a book: quick, and damped so it never swings back (the website's). */
const SPRING = { stiffness: 170, damping: 26, mass: 1 } as const;
/** How far past either end the pile gives under a finger before it holds. */
const END_GIVE = 0.3;
/** The pile's curves are sampled this often, in books, out to where the furthest have faded. */
const SAMPLE_STEP = 0.05;
const SAMPLE_REACH = 3.2;
/** The share of the stage at each end over which the pile fades into the page. */
const FADE_SHARE = 0.12;
/** The arrows beside the button, a fingertip across. */
const ARROW = 44;
/** Books further than this from the front have faded out, so they are not drawn at all. */
const DRAWN = 4;

/** Whether the book at i is close enough to the front one to be drawn. */
const near = (i: number, at: number): boolean => Math.abs(i - at) <= DRAWN;

/** The progress line under the pile. */
const BAR_WIDTH = 56;
const BAR_HEIGHT = 4;

/**
 * The stories the reader has begun, as a pile of hardcovers seen from their spines, as on the website
 * (web/src/stories/ReadingPile) from the shared art/book.ts: the front book lies at eye level showing only its spine and
 * title, and the books above and below it tip back towards it so a strip of each painted cover shows. The latest read
 * lies at the front. A drag or a flick moves the pile and it settles on a book, with a light tick as each reaches the
 * front; a tap on another book brings it to the front, and a tap on the front one opens it. Under the pile, what the
 * front story is about, how far into it the reader is, and one button that goes on with it, between the arrows.
 *
 * Every book follows one animated position through curves sampled from the shared maths, so a move runs on the native
 * thread. Each spine and cover carries its own perspective from the stage's middle, so the pile is seen from one point.
 * Only the books near the front are drawn, so a long pile costs no more than a short one. The stage takes every touch
 * on it, as a picker wheel does, and finds the book under a tap from where it landed; for a screen reader it is one
 * adjustable control whose activation opens the front story.
 */
export function ReadingPile({ stories, onOpen }: { stories: readonly StoryListItem[]; onOpen: (story: StoryListItem) => void }): React.JSX.Element | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const { width: windowWidth } = useWindowDimensions();
  const { column } = ringRoom(windowWidth);
  const size = stackSize(column);
  const { books, start } = useMemo(() => stackOrder(stories), [stories]);
  const count = books.length;
  const [front, setFront] = useState(start);
  const at = Math.max(0, Math.min(front, count - 1));
  const current = books[at];

  const position = useRef(new Animated.Value(at)).current;
  // Where the pile stands, the book last in front, and where a spring is taking it, read by the gestures between frames.
  const now = useRef(at);
  const shown = useRef(at);
  const spin = useRef<{ id: number; heading: number | null }>({ id: 0, heading: null });
  const counted = useRef(count);
  counted.current = count;

  // Every change of the position is followed here: a tick for the hand and the page told as another book reaches the front.
  useEffect(() => {
    const id = position.addListener(({ value }) => {
      now.current = value;
      const next = stackFront(value, counted.current);
      if (next === shown.current) return;
      shown.current = next;
      haptic('select');
      setFront(next);
    });
    return () => position.removeListener(id);
  }, [position]);

  /** Springs the pile to `target`, starting at `velocity` books a second; a jump where motion is off. */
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
  /** Moves the pile by `by` books from where it stands or is heading. */
  const turn = (by: number): void => settle(stackFront((spin.current.heading ?? Math.round(now.current)) + by, count));
  /** A tap `y` pixels down the stage: the front book opens, any other comes to the front. */
  const tap = (y: number): void => {
    const book = stackAt(y - size.height / 2, shown.current, count, size);
    const story = books[book];
    if (book === shown.current && story) onOpen(story);
    else settle(book);
  };
  // The gestures are made once for the pile's shape and reach the latest render's moves through here.
  const moves = useRef({ settle, tap });
  moves.current = { settle, tap };

  const grabbed = useRef({ from: 0, caught: false, y: 0 });
  const drag = useMemo(
    () =>
      PanResponder.create({
        // The pile takes the touch from its start, as a picker wheel does, so a drag on it never scrolls the page.
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          // A touch on a moving pile catches it, as a scrolling list is caught, and is not also a tap on a book.
          const caught = spin.current.heading !== null;
          spin.current.heading = null;
          grabbed.current = { from: now.current, caught, y: e.nativeEvent.locationY };
          position.stopAnimation((value) => {
            grabbed.current.from = value;
            now.current = value;
          });
        },
        onPanResponderMove: (_, g) => {
          if (counted.current < 2) return;
          // Drawn down, the books above come to the front.
          const to = grabbed.current.from - g.dy / size.pitch;
          const held = Math.max(0, Math.min(counted.current - 1, to));
          position.setValue(held + (to - held) * END_GIVE);
        },
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) < TAP && Math.abs(g.dy) < TAP) {
            if (grabbed.current.caught) moves.current.settle(stackSettle(now.current, 0, counted.current));
            else moves.current.tap(grabbed.current.y);
            return;
          }
          const velocity = -(g.vy * 1000) / size.pitch;
          moves.current.settle(stackSettle(now.current, velocity, counted.current), velocity);
        },
        onPanResponderTerminate: () => moves.current.settle(stackSettle(now.current, 0, counted.current)),
        onPanResponderTerminationRequest: () => false,
      }),
    [position, size.pitch],
  );

  // The pile's curves for one book's offset from the front: where its spine lies, how its cover turns, how strongly it
  // is drawn. A book changes sides at the front, so the curves step there between two samples a hair apart.
  const curves = useMemo(() => {
    const inputRange: number[] = [];
    const steps = Math.round(SAMPLE_REACH / SAMPLE_STEP);
    for (let k = -steps; k <= steps; k++) {
      if (k === 0) inputRange.push(-0.0001, 0.0001);
      else inputRange.push(k * SAMPLE_STEP);
    }
    const placed = inputRange.map((offset) => stackPlace(offset, size));
    return {
      inputRange,
      spineY: placed.map((p) => p.spineY),
      hingeY: placed.map((p) => p.hingeY),
      turn: placed.map((p) => `${p.turn}deg`),
      reach: placed.map((p) => p.reach),
      opacity: placed.map((p) => p.opacity),
      covered: placed.map((p) => (p.covered ? 1 : 0)),
      // The hinge's shadow lies along the cover's head for a book above the front, along its foot below.
      shade: placed.map((p) => (p.reach > 0 ? 1 : -1)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the size is made afresh each render from these three
  }, [size.pitch, size.spine, size.depth]);

  // Each book's moving parts, made once for the pile's shape, so a render as another book reaches the front never
  // re-attaches a moving book.
  const parts = useMemo(
    () =>
      books.map((_, i) => {
        const offset = Animated.add(Animated.multiply(position, -1), i);
        const curve = (outputRange: number[] | string[]) => offset.interpolate({ inputRange: curves.inputRange, outputRange, extrapolate: 'clamp' });
        return {
          opacity: curve(curves.opacity),
          spine: [{ perspective: size.perspective }, { translateY: curve(curves.spineY) }],
          cover: [{ perspective: size.perspective }, { translateY: curve(curves.hingeY) }, { rotateX: curve(curves.turn) }, { translateY: curve(curves.reach) }],
          covered: curve(curves.covered),
          shade: curve(curves.shade),
        };
      }),
    [books, position, curves, size.perspective],
  );

  if (!current) return null;
  const place = (i: number): string => t('games.ring.place', { n: i + 1, total: count });
  const label = t('stories.continue');
  const fade = Math.round(size.height * FADE_SHARE);

  const onAction = (e: AccessibilityActionEvent): void => {
    if (e.nativeEvent.actionName === 'increment') turn(1);
    else if (e.nativeEvent.actionName === 'decrement') turn(-1);
    else if (e.nativeEvent.actionName === 'activate') onOpen(current);
  };

  return (
    <View style={styles.section}>
      <Text style={[sectionLabel, styles.heading, { color: colors.textSecondary }]} accessibilityRole="header">
        {t('stories.library.continue')}
      </Text>
      <View
        {...drag.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={t('stories.library.continue')}
        aria-valuetext={`${place(at)}: ${current.title}`}
        accessibilityHint={current.summary ?? undefined}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate' }]}
        onAccessibilityAction={onAction}
        testID="story-stack"
        style={[styles.stage, { width: column, height: size.height }]}
      >
        {/* The books take no touches themselves, so a tap lands on the stage and is placed from its top. */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {books.map((story, i) =>
            !near(i, at) ? null : (
              <PileBook
                key={story.id}
                story={story}
                level={levelName(story.level, t)}
                parts={parts[i]!}
                size={size}
                left={(column - size.long) / 2}
                stage={size.height}
                // The books nearest the front are drawn over those further away.
                layer={100 - Math.abs(i - at) * 4}
                front={i === at}
              />
            ),
          )}
          <Fade colour={colors.background} height={fade} width={column} edge="top" />
          <Fade colour={colors.background} height={fade} width={column} edge="bottom" />
        </View>
      </View>

      {/* What the front story is about, how far in the reader is, and the one thing to do, between the arrows. */}
      <Text style={[styles.about, storyTextStyle(current.dialect), styles.centred, { color: colors.textSecondary, maxWidth: column }]} numberOfLines={2} {...storyTextProps(current.dialect)}>
        {current.summary ?? ''}
      </Text>
      <Progress story={current} />
      <View style={styles.go}>
        {count > 1 ? <Arrow way="up" label={t('stories.stack.previous')} disabled={at === 0} onPress={() => turn(-1)} /> : null}
        <ClayButton
          label={label}
          // Named with the story, since "Continue" alone names none.
          accessibilityLabel={`${current.title}, ${label}`}
          tone="primary"
          size="large"
          onPress={() => onOpen(current)}
          style={{ width: Math.min(240, column - 2 * (ARROW + spacing.ms)) }}
          testID="story-stack-read"
        />
        {count > 1 ? <Arrow way="down" label={t('stories.stack.next')} disabled={at === count - 1} onPress={() => turn(1)} /> : null}
      </View>
    </View>
  );
}

/** How far into the front story the reader is, as a line that fills and in words. */
function Progress({ story }: { story: StoryListItem }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const share = Math.max(0, Math.min(1, story.me?.share ?? 0));
  const percent = Math.round(share * 100);
  const words = `${t('stories.library.progress', { percent })} · ${t('stories.overview.minutesLeft', { count: minutesLeft(story.readingMinutes, share) })}`;
  return (
    <View style={[styles.progress, { flexDirection: dir.row }]} testID="story-stack-progress">
      <View style={[styles.bar, { backgroundColor: colors.controlTrack }]}>
        <View style={[styles.barFill, { width: BAR_WIDTH * share, backgroundColor: colors.primary }, dir.rtl ? styles.barEnd : null]} />
      </View>
      <Text style={[styles.progressText, { color: colors.textSecondary }]}>{words}</Text>
    </View>
  );
}

/** A book's moving parts, kept for as long as the pile keeps its shape. */
interface BookParts {
  opacity: Animated.AnimatedNode;
  spine: Animated.WithAnimatedValue<ViewStyle['transform']>;
  cover: Animated.WithAnimatedValue<ViewStyle['transform']>;
  covered: Animated.AnimatedNode;
  shade: Animated.AnimatedNode;
}

/**
 * One book on the pile: its cover, hinged on the spine's edge nearer the front, and its cloth spine with the title and
 * level printed on it in the cloth's ink. Both are laid out on the stage's middle, where their perspective is seen from.
 */
const PileBook = memo(function PileBook({
  story,
  level,
  parts,
  size,
  left,
  stage,
  layer,
  front,
}: {
  story: StoryListItem;
  level: string;
  parts: BookParts;
  size: StackSize;
  left: number;
  stage: number;
  layer: number;
  front: boolean;
}): React.JSX.Element {
  const { cloth, ink } = bookCloth(storyCoverFor(story).cover.hue);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: layer, opacity: parts.opacity }]} testID={front ? 'story-stack-front' : undefined}>
      <Animated.View
        style={[styles.cover, { left, top: (stage - size.depth) / 2, width: size.long, height: size.depth, opacity: parts.covered, transform: parts.cover }]}
      >
        <StoryCover slug={story.slug} cover={story.cover} radius={radii.xs} style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scaleY: parts.shade }] }]}>
          <Svg width={size.long} height={size.depth}>
            <Defs>
              <LinearGradient id="stack-hinge" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000" stopOpacity={0.3} />
                <Stop offset="0.18" stopColor="#000" stopOpacity={0.06} />
                <Stop offset="0.4" stopColor="#000" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width={size.long} height={size.depth} fill="url(#stack-hinge)" />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[styles.spine, { left, top: (stage - size.spine) / 2, width: size.long, height: size.spine, backgroundColor: cloth, transform: parts.spine }]}>
        {/* The cloth rounds over the spine: darker where it turns away at either edge, lit along its middle. */}
        <Svg width={size.long} height={size.spine} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="stack-spine" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000" stopOpacity={0.22} />
              <Stop offset="0.3" stopColor="#fff" stopOpacity={0.12} />
              <Stop offset="0.62" stopColor="#fff" stopOpacity={0.04} />
              <Stop offset="1" stopColor="#000" stopOpacity={0.26} />
            </LinearGradient>
          </Defs>
          <Rect width={size.long} height={size.spine} fill="url(#stack-spine)" />
        </Svg>
        <Text style={[styles.title, storyTextStyle(story.dialect), styles.centred, { color: ink }]} numberOfLines={1} {...storyTextProps(story.dialect)}>
          {story.title}
        </Text>
        <Text style={[styles.level, { color: ink }]} numberOfLines={1}>
          {level}
        </Text>
      </Animated.View>
    </Animated.View>
  );
});

/** The page's colour over one end of the stage, fading to nothing, so the pile goes on out of sight. */
function Fade({ colour, height, width, edge }: { colour: string; height: number; width: number; edge: 'top' | 'bottom' }): React.JSX.Element {
  const id = `stack-fade-${edge}`;
  return (
    <Svg width={width} height={height} style={[styles.fade, edge === 'top' ? { top: 0 } : { bottom: 0 }]}>
      <Defs>
        <LinearGradient id={id} x1="0" y1={edge === 'top' ? '0' : '1'} x2="0" y2={edge === 'top' ? '1' : '0'}>
          <Stop offset="0" stopColor={colour} stopOpacity={1} />
          <Stop offset="1" stopColor={colour} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

/** A round button beside Read that moves the pile a book up or down. */
function Arrow({ way, label, disabled, onPress }: { way: 'up' | 'down'; label: string; disabled: boolean; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      testID={`story-stack-${way}`}
      style={[styles.arrow, { borderColor: colors.separator, backgroundColor: colors.glassFill, opacity: disabled ? 0.4 : 1 }]}
    >
      <Icon name="chevron-down" size={20} color={colors.textSecondary} style={way === 'up' ? styles.upward : undefined} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { alignItems: 'center', gap: spacing.ms, marginBottom: spacing.lg },
  heading: { textAlign: 'center' },
  stage: { overflow: 'hidden' },
  cover: { position: 'absolute', borderRadius: radii.xs, overflow: 'hidden', backfaceVisibility: 'hidden' },
  spine: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: spacing.md,
    borderRadius: radii.xs,
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
    // A soft shadow under the spine on iOS; Android draws none rather than lift the book out of its place in the pile.
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  title: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  centred: { textAlign: 'center' },
  level: { flexShrink: 0, fontSize: typography.sizes.text, opacity: 0.74 },
  fade: { position: 'absolute', left: 0, zIndex: 200 },
  about: { fontSize: typography.sizes.text, lineHeight: 24, minHeight: 48 },
  progress: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, marginTop: -spacing.xs },
  bar: { width: BAR_WIDTH, height: BAR_HEIGHT, borderRadius: radii.pill, overflow: 'hidden' },
  barFill: { height: BAR_HEIGHT, borderRadius: radii.pill },
  barEnd: { alignSelf: 'flex-end' },
  progressText: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  go: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.ms },
  arrow: { width: ARROW, height: ARROW, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  upward: { transform: [{ rotate: '180deg' }] },
});
