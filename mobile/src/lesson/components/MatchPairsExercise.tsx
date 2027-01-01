import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { pairKey, tapLive, type MatchPair, type PickedCard } from '@kurda/shared';
import { usePageWidth } from '../../theme/pageWidth';
import { layout, spacing, typography } from '../../theme/tokens';
import { wordsCap } from '../../theme/wordWidth';
import { display } from '../../theme/fonts';
import { isLeftMatched, isRightMatched, tapLeft, tapRight, type MatchState } from '../match';
import type { Exercise } from '../types';
import { useFontScale } from '../../a11y/useFontScale';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import { haptic } from '../../feedback/haptics';
import { playSound } from '../../feedback/sounds';
import { AnswerMotion } from '../../theme/MotionParts';
import { Tile, type TileState } from '../../theme/Tile';
import { useSteady } from '../../theme/useSteady';
import { useAudio } from '../useAudio';
import { CARD } from '../valley';
import { ExerciseHeadline } from './ExerciseHeadline';
import { TipSpot } from './TipSpot';
import { meaningText } from '../meaningText';

interface Props {
  exercise: Exercise;
  state: MatchState;
  onChange: (state: MatchState) => void;
  disabled: boolean;
  /** How the pairs were graded, once they have been: they pop, or shake once. */
  verdict?: 'right' | 'wrong' | null;
}

/** How long a just-tried pair shows its result before settling: spent when right, waiting again when wrong. */
export const PAIR_FLASH_MS = { right: 650, wrong: 550 } as const;

/** A card's hairline edge and the room beside its words, on both sides. */
const CARD_SIDES = (spacing.sm + 2) * 2;

/** How far the words on the cards may grow, all alike, for the longest to stay whole; undefined where it does at the reader's own text size. */
export function cardCap(texts: readonly string[], fontScale: number, pageWidth: number): number | undefined {
  return wordsCap(texts, (pageWidth - layout.gutter * 2 - spacing.md) / 2 - CARD_SIDES, fontScale);
}

/** A just-tried pair, still showing its result. */
interface Flash extends MatchPair {
  id: number;
  /** A correct pair, made; otherwise one tried and not made. */
  made: boolean;
}

/**
 * Match Kurdish cards with their meanings, tapping either side first. A Kurdish card with a recording plays it when
 * tapped, as on the website.
 *
 * When the server says which cards pair (`pairOf`), each pair is graded as it is made: right flashes green with a
 * spark, haptic and chime, then settles spent; wrong flashes red, shakes once and both cards wait again. Screen readers
 * hear each. The last pair submits by itself. From an older server, pairs are made freely and graded together at
 * Check, and tapping a made pair undoes it.
 */
export function MatchPairsExercise({ exercise, state, onChange, disabled, verdict = null }: Props) {
  const { t } = useI18n();
  const dir = useDirection();
  const say = useCardSound();
  const lefts = useMemo(() => exercise.lefts ?? [], [exercise.lefts]);
  const rights = useMemo(() => exercise.rights ?? [], [exercise.rights]);
  const cap = cardCap([...lefts, ...rights], useFontScale({ max: Infinity }), usePageWidth());
  // the meanings are in the lesson language, set its own way
  const meaning = meaningText(exercise.meaningLang);
  const key = useMemo(() => pairKey(lefts, rights, exercise.pairOf), [lefts, rights, exercise.pairOf]);
  const [picked, setPicked] = useState<PickedCard | null>(null);
  const [flashes, setFlashes] = useState<Flash[]>([]);
  const nextFlash = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const own = timers.current;
    return () => own.forEach(clearTimeout);
  }, []);

  const flash = (pair: MatchPair, made: boolean): void => {
    const id = nextFlash.current++;
    setFlashes((now) => [...now, { ...pair, id, made }]);
    const timer = setTimeout(
      () => {
        timers.current.delete(timer);
        setFlashes((now) => now.filter((f) => f.id !== id));
      },
      made ? PAIR_FLASH_MS.right : PAIR_FLASH_MS.wrong,
    );
    timers.current.add(timer);
  };

  // Steady, so that a tap draws again only the cards it changes.
  const tap = useSteady((side: Side, text: string): void => {
    // The Kurdish card plays itself, unless its pair is already made.
    if (side === 'left' && !isLeftMatched(state, text)) say(exercise.audio?.[text]);
    if (!key) {
      if (side === 'left' && !isLeftMatched(state, text)) haptic('select');
      onChange(side === 'left' ? tapLeft(state, text) : tapRight(state, text));
      return;
    }
    const tried = tapLive({ matches: state.matches, picked }, key, side, text);
    setPicked(tried.state.picked);
    if (tried.outcome === 'picked' || tried.outcome === 'unpicked') haptic('select');
    if (!tried.pair) return;
    const { left, right } = tried.pair;
    // The word just tapped is being spoken, and no chime lies over it: the buzz and the colour say the rest.
    const speaking = side === 'left' && !!exercise.audio?.[text];
    if (tried.outcome === 'matched') {
      // The last pair is the answer; its verdict is felt and heard with the lesson's own.
      if (tried.state.matches.length < lefts.length) {
        haptic('correct');
        if (!speaking) playSound('correct');
      }
      flash(tried.pair, true);
      AccessibilityInfo.announceForAccessibility(t('lesson.match.matched', { left, right }));
      onChange({ matches: tried.state.matches, selectedLeft: null });
    } else {
      haptic('wrong');
      if (!speaking) playSound('wrong');
      flash(tried.pair, false);
      AccessibilityInfo.announceForAccessibility(t('lesson.match.missed', { left, right }));
    }
  });

  // The latest try a card was in, while it still shows.
  const shown = (side: Side, text: string): Flash | undefined => {
    for (let i = flashes.length - 1; i >= 0; i--) if ((side === 'left' ? flashes[i]!.left : flashes[i]!.right) === text) return flashes[i];
    return undefined;
  };
  const stateOf = (side: Side, text: string): TileState => {
    const made = side === 'left' ? isLeftMatched(state, text) : isRightMatched(state, text);
    if (!key) return made ? 'right' : side === 'left' && state.selectedLeft === text ? 'picked' : disabled ? 'disabled' : 'idle';
    const now = shown(side, text);
    if (now) return now.made ? 'right' : 'wrong';
    if (made) return 'spent';
    if (disabled) return 'disabled';
    return picked?.side === side && picked.text === text ? 'picked' : 'idle';
  };

  const card = (side: Side, text: string): React.JSX.Element => (
    <PairCard key={text} side={side} text={text} state={stateOf(side, text)} disabled={disabled} sweep={!!key} cap={cap} ink={side === 'right' ? meaning.style : undefined} onTap={tap} />
  );

  return (
    <View style={styles.container}>
      <ExerciseHeadline>{t('lesson.match.prompt')}</ExerciseHeadline>
      <TipSpot name="answers">
        <AnswerMotion verdict={verdict} style={[styles.columns, { flexDirection: dir.row }]}>
          <View style={styles.column}>{lefts.map((left) => card('left', left))}</View>
          <View style={styles.column}>{rights.map((right) => card('right', right))}</View>
        </AnswerMotion>
      </TipSpot>
    </View>
  );
}

type Side = 'left' | 'right';

/** A card of one side, which shakes when it was tried with the wrong one. */
const PairCard = memo(function PairCard({
  side,
  text,
  state,
  disabled,
  sweep,
  cap,
  ink,
  onTap,
}: {
  side: Side;
  text: string;
  state: TileState;
  disabled: boolean;
  sweep: boolean;
  cap: number | undefined;
  /** How the reader's own language is written, on the side of the meanings. */
  ink?: StyleProp<TextStyle>;
  onTap: (side: Side, text: string) => void;
}): React.JSX.Element {
  return (
    <AnswerMotion verdict={state === 'wrong' ? 'wrong' : null}>
      <Tile
        label={text}
        state={state}
        disabled={disabled}
        sweep={sweep}
        onPress={() => onTap(side, text)}
        faceStyle={styles.card}
        labelCap={cap}
        textStyle={side === 'left' ? styles.kurdish : [styles.meaning, ink, styles.centred]}
      />
    </AnswerMotion>
  );
});

/** One player for all cards: a tap loads that card's recording and plays it once loaded; tapping again replays it. */
function useCardSound(): (url: string | undefined) => void {
  const [wanted, setWanted] = useState<{ url: string; n: number } | null>(null);
  const { source, play } = useAudio(wanted?.url);
  const played = useRef(0);
  useEffect(() => {
    if (!wanted || source !== wanted.url || played.current === wanted.n) return;
    played.current = wanted.n;
    play(1);
  }, [wanted, source, play]);
  return useCallback((url: string | undefined) => {
    if (url) setWanted((was) => ({ url, n: (was?.n ?? 0) + 1 }));
  }, []);
}

const styles = StyleSheet.create({
  container: { gap: spacing.xl },
  columns: { gap: spacing.md },
  column: { flex: 1, gap: spacing.sm + 2 },
  // The lesson's cards: 16 round, on a hairline edge.
  // Less at the sides than other tiles, for one long word on a narrow phone.
  card: { minHeight: 60, borderRadius: CARD.radius, paddingHorizontal: spacing.sm },
  // The Kurdish in the headings' display face, its meaning in the reader's own.
  kurdish: { ...display(typography.sizes.text) },
  meaning: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  centred: { textAlign: 'center' },
});
