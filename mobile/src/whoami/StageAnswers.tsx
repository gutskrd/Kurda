/** Who Am I?'s answers: stamped on a question, as the keys a friend answers with, and the keys a room judges a guess by. */
import { useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { GameDialect, WhoAmIAnswer, WhoAmIAnswerCount, WhoAmISays } from '@kurda/shared';
import { useFontScale, useLargeText } from '../a11y/useFontScale';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { AnimatedText, Text } from '../theme/Text';
import { usePageWidth } from '../theme/pageWidth';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { wordsCap } from '../theme/wordWidth';
import { useAnimated } from '../theme/useAnimated';
import { answerWord, dialectRow, gloss, kurdish } from './answerWords';
import { FILL, WORD_ON_PAGE } from './paper';

/**
 * An answer as a stamp in the dialect's words: the card's yes, could be or no in its colour, or a friend's not sure in
 * the page's quiet ink.
 */
export function Stamp({ dialect, answer, large = false }: { dialect: GameDialect; answer: WhoAmISays; large?: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const { colors, scheme } = useTheme();
  const reduce = useReducedMotion();
  const land = useAnimated(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) return;
    const anim = Animated.spring(land, { toValue: 1, useNativeDriver: true, friction: 6 });
    anim.start();
    return () => anim.stop();
  }, [land, reduce]);
  const scale = land.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] });
  const colour = answer === 'unsure' ? colors.textSecondary : WORD_ON_PAGE[scheme][answer];
  return (
    <AnimatedText
      style={[
        large ? styles.stampLarge : styles.stamp,
        kurdish(dialect),
        { color: colour, borderColor: colour, opacity: land, transform: [{ rotate: '-8deg' }, { scale }] },
      ]}
    >
      {answerWord(dialect, answer, t)}
    </AnimatedText>
  );
}

/**
 * "Could be" as a wave beside its word, in the weight of the keys' check and cross. The icon set has none, so it is
 * drawn here on the icons' 256-unit grid, as the website draws it.
 */
function MaybeMark({ size, color }: { size: number; color: string }): React.JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256">
      <Path d="M40 148c24-40 56-56 88-20s64 20 88-20" fill="none" stroke={color} strokeWidth={24} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The mark each answer wears beside its word and its colour: a check, a wave, a cross, a question mark. */
export function AnswerMark({ answer, size, color }: { answer: WhoAmISays; size: number; color: string }): React.JSX.Element {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants">
      {answer === 'sometimes' ? (
        <MaybeMark size={size} color={color} />
      ) : (
        <Icon name={answer === 'yes' ? 'check' : answer === 'no' ? 'close' : 'question'} size={size} color={color} />
      )}
    </View>
  );
}

/**
 * One answer as a large key on its own edge: its mark, the dialect's word and, for the in-between answers, the reader's
 * word under it. Yes, could be and no are filled in their colours; not sure is a quiet neutral line across the row.
 */
function AnswerKey({
  dialect,
  answer,
  cap,
  disabled,
  onAnswer,
}: {
  dialect: GameDialect;
  answer: WhoAmISays;
  /** How far the reader's word under it may grow. */
  cap?: number;
  disabled: boolean;
  onAnswer: (says: WhoAmISays) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const word = answerWord(dialect, answer, t);
  const own = gloss(dialect, answer, t);
  const quiet = answer === 'unsure';
  const paint = quiet
    ? { face: colors.bubbleTheirs, edge: colors.switchOff, ink: colors.bubbleTheirsInk, soft: colors.textSecondary }
    : FILL[answer];
  const face = quiet ? [styles.unsureFace, { flexDirection: dialectRow(dialect) }] : styles.answerFace;
  return (
    <Pressable
      onPress={() => onAnswer(answer)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={own ? `${word}, ${own}` : word}
      accessibilityState={{ disabled }}
      aria-disabled={disabled}
      style={[quiet ? styles.unsureEdge : styles.answerEdge, { backgroundColor: paint.edge, opacity: disabled ? 0.5 : 1 }]}
    >
      {({ pressed }) => (
        <View style={[face, { backgroundColor: paint.face }, pressed ? styles.down : null]}>
          <AnswerMark answer={answer} size={quiet ? 18 : 22} color={paint.ink} />
          <Text style={[quiet ? styles.unsureText : styles.answerText, kurdish(dialect), { color: paint.ink }]}>{word}</Text>
          {own ? (
            <Text style={[styles.answerGloss, { color: paint.soft }]} maxFontSizeMultiplier={cap}>
              {own}
            </Text>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/**
 * A friend's answer to a question about somebody else's card: yes, could be and no in a row in the dialect's reading
 * order (in Soranî yes is on the right), and not sure as a quieter key under them. A two-answer table (`answers` 2)
 * offers only yes and no. The caller buzzes for the answer, by what it means there.
 */
export function AnswerButtons({
  dialect,
  answers,
  disabled = false,
  onAnswer,
}: {
  dialect: GameDialect;
  answers: WhoAmIAnswerCount;
  disabled?: boolean;
  onAnswer: (says: WhoAmISays) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const big = useLargeText();
  const fontScale = useFontScale({ max: Infinity });
  // The keys' order, as the rules list them (WHO_AM_I_SAYS); not sure is its own key below the row.
  const row: readonly WhoAmISays[] = answers === 4 ? ['yes', 'sometimes', 'no'] : ['yes', 'no'];
  const face = (usePageWidth() - layout.gutter * 2 - spacing.sm * (row.length - 1)) / row.length - spacing.xs * 2;
  // The word in the game's language leads on a key; the reader's own stays low, so the question above keeps its room.
  const whole = wordsCap(row.map((answer) => gloss(dialect, answer, t) ?? ''), face, fontScale);
  const cap = big ? Math.min(fontScaleCap.heading, whole ?? Infinity) : whole;
  return (
    <View style={styles.answers}>
      <View style={[styles.answerRow, { flexDirection: dialectRow(dialect) }]}>
        {row.map((answer) => (
          <AnswerKey key={answer} dialect={dialect} answer={answer} cap={cap} disabled={disabled} onAnswer={onAnswer} />
        ))}
      </View>
      {answers === 4 ? <AnswerKey dialect={dialect} answer="unsure" disabled={disabled} onAnswer={onAnswer} /> : null}
    </View>
  );
}

/** What a room says to a guess said aloud: that is it, close (another word for the same thing), or not yet. */
export type Judged = 'right' | 'close' | 'wrong';

/** Each judgement in the colours and mark of its nearest answer, so the two sets of keys read alike. */
const JUDGED_AS: Record<Judged, WhoAmIAnswer> = { right: 'yes', close: 'sometimes', wrong: 'no' };

/**
 * The room's three keys for a guess said aloud, in the reader's words since a guess is not a game question. In the
 * colours, marks and order of yes, could be and no, stacked so each phrase fits a phone. The caller buzzes for the judgement.
 */
export function JudgeButtons({ labels, onJudge }: { labels: Readonly<Record<Judged, string>>; onJudge: (judged: Judged) => void }): React.JSX.Element {
  const dir = useDirection();
  const order: readonly Judged[] = ['right', 'close', 'wrong'];
  return (
    <View style={styles.judges}>
      {order.map((judged) => {
        const paint = FILL[JUDGED_AS[judged]];
        return (
          <Pressable
            key={judged}
            onPress={() => onJudge(judged)}
            accessibilityRole="button"
            accessibilityLabel={labels[judged]}
            style={[styles.judgeEdge, { backgroundColor: paint.edge }]}
          >
            {({ pressed }) => (
              <View style={[styles.judgeFace, { flexDirection: dir.row, backgroundColor: paint.face }, pressed ? styles.down : null]}>
                <AnswerMark answer={JUDGED_AS[judged]} size={22} color={paint.ink} />
                <Text style={[styles.answerPhrase, { color: paint.ink }]}>{labels[judged]}</Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  stamp: {
    minWidth: 64,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 3,
    borderRadius: radii.sm,
    fontWeight: typography.weights.bold,
    fontSize: typography.sizes.text,
    textAlign: 'center',
  },
  stampLarge: {
    minWidth: 96,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderWidth: 4,
    borderRadius: radii.sm,
    fontWeight: typography.weights.bold,
    fontSize: typography.sizes.title,
    textAlign: 'center',
  },
  down: { transform: [{ translateY: 3 }] },
  answers: { alignSelf: 'stretch', gap: spacing.sm },
  answerRow: { alignSelf: 'stretch', gap: spacing.sm },
  // In a row the keys share its width and stand as tall as the tallest.
  answerEdge: { flex: 1, minWidth: 0, borderRadius: radii.lg, paddingBottom: 5 },
  answerFace: {
    flexGrow: 1,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radii.lg,
  },
  answerText: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  answerGloss: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  // Not sure: one line across the row, mark, word and gloss side by side, lower than the keys above.
  unsureEdge: { alignSelf: 'stretch', borderRadius: radii.lg, paddingBottom: 4 },
  unsureFace: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    alignContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.lg,
  },
  unsureText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  judges: { alignSelf: 'stretch', gap: spacing.sm },
  // Stacked, each is as tall as its own face; sharing out a height that is not there would fold them flat.
  judgeEdge: { borderRadius: radii.lg, paddingBottom: 5 },
  judgeFace: { minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.lg },
  answerPhrase: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
});
