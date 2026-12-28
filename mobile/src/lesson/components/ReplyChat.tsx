import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { decorative } from '../../a11y/a11y';
import { useAuth } from '../../auth/AuthContext';
import { useI18n } from '../../i18n/I18nContext';
import { Avatar, ownAvatarUrl } from '../../profile/Avatar';
import { useDirection } from '../../reports/direction';
import { AnswerMotion } from '../../theme/MotionParts';
import { Text } from '../../theme/Text';
import { Tile, type TileState } from '../../theme/Tile';
import { display } from '../../theme/fonts';
import { glide, letGo, settle } from '../../theme/settle';
import { fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { useSteady } from '../../theme/useSteady';
import { useShortPhone } from '../shortPhone';
import { useValley } from '../ValleyScope';
import { CARD } from '../valley';
import { OptionChip } from './OptionChip';

/** The learner's picture beside their bubble. */
const FACE = 44;

/** The one tight corner, at the foot on the learner's side, as on the speaker's bubble. */
const TIGHT = 6;

/** The room between the learner's bubble and the answers, and between those; less on a short phone, to keep them all in view. */
const APART = { bubble: spacing.lg, answers: spacing.sm + 2 };
const CLOSER = { bubble: spacing.ms, answers: spacing.xs + 2 };

/** How far a finger goes before it carries a bubble, and how far it must have gone not to have been a tap. */
const SLOP = 6;
const A_TAP = 12;

/** A thrown bubble goes on to where it would have been this much later, in seconds. */
const THROW = 0.12;

interface Props {
  options: string[];
  choice: number | null;
  /** An answer said, or null for one taken back. */
  onSelect: (index: number | null) => void;
  disabled: boolean;
  isRight: (index: number) => boolean;
  graded: boolean;
}

/**
 * "What do you answer?" as the chat it is: across from the speaker's bubble the learner's own waits beside their picture,
 * empty, and the answers lie under it. A tap sends one up into it, or a finger carries it there; another tap, or carrying
 * it out again, takes it back. Its place below stays marked, so the others never move. An empty bubble to fill says what
 * to do without reading, and keeps the answers from being taken for what the line means.
 *
 * Every answer stays one of a set of options to a screen reader, chosen by a double tap.
 */
export function ReplyChat({ options, choice, onSelect, disabled, isRight, graded }: Props): React.JSX.Element {
  const { user } = useAuth();
  const { t } = useI18n();
  const valley = useValley();
  const dir = useDirection();
  const short = useShortPhone();
  const apart = short ? CLOSER : APART;
  const [sizes, setSizes] = useState<Record<number, { width: number; height: number }>>({});
  const measure = useCallback((i: number, e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSizes((was) => ({ ...was, [i]: { width, height } }));
  }, []);
  const known = Object.values(sizes);
  const room = { minWidth: Math.max(0, ...known.map((s) => s.width)), minHeight: Math.max(0, ...known.map((s) => s.height)) };
  // From the foot of an answer's own place up to the foot of the learner's bubble.
  const riseOf = (i: number): number => -options.slice(0, i + 1).reduce((sum, _, j) => sum + (sizes[j]?.height ?? 0), apart.bubble + i * apart.answers);
  // A bubble carried over the empty one, which then shows it will take it.
  const near = useSharedValue(0);
  const said = choice !== null;
  const empty = useAnimatedStyle(() => ({ opacity: glide(said ? 0 : 1) }));
  const ready = useAnimatedStyle(() => ({ opacity: near.get() }));
  const corner = dir.rtl ? styles.tightLeft : styles.tightRight;
  const end = dir.rtl ? styles.left : styles.right;

  return (
    <View style={{ gap: apart.bubble }}>
      <View style={[styles.yours, { flexDirection: dir.row }]} {...decorative()}>
        <Animated.View style={[styles.empty, corner, room, { borderColor: valley.muted }, empty]} testID="reply-empty">
          <Animated.View style={[StyleSheet.absoluteFill, styles.ready, corner, { backgroundColor: valley.track }, ready]} />
          <Text style={[styles.emptyText, { color: valley.muted }]} maxFontSizeMultiplier={fontScaleCap.page}>
            {t('stories.reveal.yourAnswer')}
          </Text>
        </Animated.View>
        <Avatar name="" size={FACE} photoUrl={ownAvatarUrl(user)} />
      </View>
      <View style={[styles.answers, { flexDirection: dir.row }]} accessibilityRole="radiogroup">
        <View style={[styles.column, end, { gap: apart.answers }]}>
          {options.map((option, i) => {
            const right = isRight(i);
            const chosen = choice === i;
            const state: TileState = right ? 'right' : graded && chosen ? 'wrong' : graded ? 'disabled' : chosen ? 'picked' : 'idle';
            return (
              <View key={i} style={styles.place} onLayout={(e) => measure(i, e)} testID={`reply-place-${i}`}>
                {graded && !chosen ? null : <View style={[StyleSheet.absoluteFill, styles.ghost, corner, { backgroundColor: valley.track }]} />}
                <Bubble
                  words={option}
                  label={right ? `${option}, ${t('lesson.correct')}` : option}
                  state={state}
                  chosen={chosen}
                  graded={graded}
                  rise={sizes[i] ? riseOf(i) : 0}
                  near={near}
                  disabled={disabled}
                  onSay={() => onSelect(i)}
                  onTakeBack={() => onSelect(null)}
                />
              </View>
            );
          })}
        </View>
        <View style={styles.under} />
      </View>
    </View>
  );
}

/** One answer, which stands in its place or, once said, `rise` points above it in the learner's bubble, and follows a finger between the two. */
function Bubble({
  words,
  label,
  state,
  chosen,
  graded,
  rise,
  near,
  disabled,
  onSay,
  onTakeBack,
}: {
  words: string;
  label: string;
  state: TileState;
  chosen: boolean;
  graded: boolean;
  /** How far the learner's bubble is from its own place: less than nothing, being above it. */
  rise: number;
  near: SharedValue<number>;
  disabled: boolean;
  onSay: () => void;
  onTakeBack: () => void;
}): React.JSX.Element {
  const dir = useDirection();
  const rest = chosen ? rise : 0;
  const x = useSharedValue(0);
  const y = useSharedValue(rest);
  const held = useSharedValue(0);
  const from = useSharedValue(0);
  const movedAt = useSharedValue(0);
  useEffect(() => {
    x.set(settle(0));
    y.set(settle(rest));
  }, [rest, x, y]);

  // A drag that ends on the bubble is not also a tap on it.
  const carried = useRef(false);
  const touched = useSteady(() => {
    carried.current = false;
  });
  const took = useSteady(() => {
    carried.current = true;
  });
  const turn = useSteady(() => (chosen ? onTakeBack() : onSay()));
  const press = (): void => {
    if (!carried.current) turn();
    carried.current = false;
  };
  const carry = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!disabled)
        .minDistance(SLOP)
        .onBegin(() => scheduleOnRN(touched))
        .onStart(() => {
          from.set(y.get());
          held.set(glide(1));
          scheduleOnRN(took);
        })
        .onUpdate((e) => {
          x.set(e.translationX);
          y.set(from.get() + e.translationY);
          movedAt.set(Date.now());
          const over = y.get() < rise / 2 ? 1 : 0;
          if (near.get() !== over) near.set(over);
        })
        .onEnd((e) => {
          const speed = letGo(e.velocityY, movedAt.get());
          const up = y.get() + speed * THROW < rise / 2;
          const tapped = Math.abs(e.translationX) < A_TAP && Math.abs(e.translationY) < A_TAP;
          const turns = tapped || up !== chosen;
          if (turns) scheduleOnRN(turn);
          x.set(settle(0, letGo(e.velocityX, movedAt.get())));
          y.set(settle(turns ? (chosen ? 0 : rise) : rest, speed));
        })
        .onFinalize((_, finished) => {
          near.set(0);
          held.set(glide(0));
          if (finished) return;
          x.set(settle(0));
          y.set(settle(rest));
        }),
    [disabled, rise, rest, chosen, x, y, held, from, movedAt, near, touched, took, turn],
  );
  const moving = useAnimatedStyle(() => ({
    zIndex: held.get() > 0 ? 1 : 0,
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: 1 + 0.04 * held.get() }],
  }));
  const right = state === 'right';
  return (
    <GestureDetector gesture={carry}>
      <Animated.View style={moving} testID={chosen ? 'reply-said' : undefined}>
        <AnswerMotion verdict={!graded || !chosen ? null : right ? 'right' : 'wrong'}>
          <Tile
            state={state}
            disabled={disabled}
            onPress={press}
            accessibilityRole="radio"
            accessibilityLabel={label}
            selected={chosen}
            faceStyle={[styles.bubble, dir.rtl ? styles.tightLeft : styles.tightRight]}
          >
            {(ink) => <Text style={[styles.words, dir.free, { color: ink }]}>{words}</Text>}
          </Tile>
          {right || state === 'wrong' ? (
            <View style={[styles.mark, dir.rtl ? styles.markRight : styles.markLeft]} pointerEvents="none">
              <OptionChip state={state} selected={chosen} n="" />
            </View>
          ) : null}
        </AnswerMotion>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  yours: { alignItems: 'flex-end', justifyContent: 'flex-end', gap: spacing.sm },
  empty: {
    borderWidth: CARD.edge,
    borderStyle: 'dashed',
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ready: { borderRadius: radii.lg },
  emptyText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  answers: { gap: spacing.sm },
  column: { flex: 1 },
  left: { alignItems: 'flex-start' },
  right: { alignItems: 'flex-end' },
  under: { width: FACE },
  place: { maxWidth: '100%' },
  // Hidden whole by the answer lying on it.
  ghost: { margin: 1, borderRadius: radii.lg },
  bubble: { borderRadius: radii.lg },
  tightLeft: { borderBottomLeftRadius: TIGHT },
  tightRight: { borderBottomRightRadius: TIGHT },
  words: { ...display(typography.sizes.text) },
  // Half over the bubble's corner, so a verdict changes nothing's size.
  mark: { position: 'absolute', top: -spacing.sm },
  markLeft: { left: -spacing.sm },
  markRight: { right: -spacing.sm },
});
