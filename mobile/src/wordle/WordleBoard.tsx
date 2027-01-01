import { memo, useEffect, useEffectEvent, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from '../theme/animate';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { HOLLOW, PIECE, Piece, type PieceTone } from '../games/pieces';
import { scriptRow } from '../alphabet/parts';
import type { BoardRow, Feedback } from './board';

/**
 * A scored row turns its cells in sequence, each this long after the last and taking this long, the same timing
 * as the join-code boxes (play/JoinByCode.tsx).
 */
export const TURN_STAGGER_MS = 80;
export const TURN_MS = 300;

/** How long a row of `cells` takes to turn, first to last: nothing under Reduce Motion, where the colours just appear. */
export function turnMs(cells: number, reduce: boolean): number {
  return reduce || cells <= 0 ? 0 : (cells - 1) * TURN_STAGGER_MS + TURN_MS;
}

/** How small a letter starts as it is typed into its cell, before it springs to its size. */
const TYPED_FROM = 0.86;

/**
 * How far each row has turned over since the board first drew, by its place: one value a cell, 0 before it has turned and
 * 1 after. Rows already scored then are shown as they are, which is null.
 */
function useTurns(done: number, reduce: boolean): (row: number, cells: number) => Animated.Value[] | null {
  const base = useRef(done).current;
  const turns = useRef(new Map<number, Animated.Value[]>()).current;
  const turning = useRef(new Set<number>()).current;
  useEffect(() => {
    for (const [row, values] of turns) {
      if (turning.has(row)) continue;
      turning.add(row);
      Animated.stagger(
        TURN_STAGGER_MS,
        values.map((v) => timing(v, 1, TURN_MS, { easing: Easing.inOut(Easing.quad) })),
      ).start();
    }
  }, [done, turns, turning]);
  return (row, cells) => {
    if (reduce || row < base) return null;
    let values = turns.get(row);
    if (!values) {
      values = Array.from({ length: cells }, () => new Animated.Value(0));
      turns.set(row, values);
    }
    return values;
  };
}

/** The size of each letter of the row being written: a typed one pops, once, as it lands in its cell. */
function usePops(typed: string[], reduce: boolean): readonly Animated.Value[] {
  const typedKey = typed.join('|');
  const pops = useRef<Animated.Value[]>([]).current;
  while (pops.length < typed.length) pops.push(new Animated.Value(1));
  const before = useRef<string[]>(typed);
  // Once for each change to what is typed.
  const popTyped = useEffectEvent(() => {
    const was = before.current;
    before.current = typed;
    if (reduce) return;
    typed.forEach((letter, i) => {
      if (!letter || was[i]) return;
      const v = pops[i]!;
      v.stopAnimation();
      v.setValue(TYPED_FROM);
      springTo(v, 1, 'bouncy').start();
    });
  });
  useEffect(() => popTyped(), [typedKey, reduce]);
  return pops;
}

/**
 * The grid of guessed letters, shared by the solo screen and Peyvok Battle so the colours, sizing and
 * announcements stay in one place.
 *
 * A typed letter pops into its cell, and a scored guess turns over cell by cell, each revealing its colour. Only
 * rows scored while the board is on screen turn; a reopened game's rows are static. Under Reduce Motion nothing
 * moves. A caller gives a new game a new `key`, so the board starts afresh.
 */
export function WordleBoard({
  board,
  cellSize,
  shake,
  dialect = 'kmr',
}: {
  board: BoardRow[];
  cellSize: number;
  /** A Soranî word reads right to left: its first letter is in the right-hand square. */
  dialect?: 'kmr' | 'ckb';
  /** Solo shakes the board on a rejected guess (`useShake`'s points sideways); a battle need not. */
  shake?: Animated.Value;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const turnOf = useTurns(board.reduce((n, r) => n + (r.state === 'done' ? 1 : 0), 0), reduce);
  const active = board.find((r) => r.state === 'active');
  const pops = usePops(active ? active.cells.map((c) => c.letter) : [], reduce);

  const rows = board.map((row, ri) => {
    const turn = row.state === 'done' ? turnOf(ri, row.cells.length) : null;
    return (
      <View key={ri} style={[styles.row, { flexDirection: scriptRow(dialect) }]}>
        {row.cells.map((cell, ci) => (
          <Cell
            key={ci}
            letter={cell.letter}
            feedback={cell.feedback}
            size={cellSize}
            turn={turn?.[ci] ?? null}
            pop={row.state === 'active' ? (pops[ci] ?? null) : null}
          />
        ))}
      </View>
    );
  });

  const tray = (
    <Piece radius={radii.xl} lip={6} faceStyle={styles.tray}>
      {rows}
    </Piece>
  );
  return shake ? <Animated.View style={[styles.board, { transform: [{ translateX: shake }] }]}>{tray}</Animated.View> : <View style={styles.board}>{tray}</View>;
}

/**
 * One square. When scored and turning (`turn`) it is drawn twice, as typed until edge-on and in its colour after,
 * on one native-driver value, so the colour changes exactly at side-on with no timer. A typed letter draws only its own.
 */
const Cell = memo(function Cell({
  letter,
  feedback,
  size,
  turn,
  pop,
}: {
  /** As the word is written, lower case on both apps, so i and î never turn into a capital that reads otherwise. */
  letter: string;
  feedback: Feedback | null;
  size: number;
  turn: Animated.Value | null;
  pop: Animated.Value | null;
}): React.JSX.Element {
  const { t } = useI18n();
  const box = { width: size, height: size };
  const text = { fontSize: size >= 44 ? typography.sizes.title : typography.sizes.text };
  // The square is sized in points, so its letter grows only as far as still fits it.
  const face = (tone: PieceTone) => (
    <Piece tone={tone} radius={TILE_RADIUS} style={styles.tile} faceStyle={styles.middle}>
      <Text style={[styles.cellText, text, { color: PIECE[tone].ink }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
        {letter}
      </Text>
    </Piece>
  );
  if (feedback && turn) {
    const rotateX = turn.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '90deg', '0deg'] });
    const scored = turn.interpolate({ inputRange: [0, 0.49, 0.51, 1], outputRange: [0, 0, 1, 1] });
    const typed = turn.interpolate({ inputRange: [0, 0.49, 0.51, 1], outputRange: [1, 1, 0, 0] });
    return (
      <Animated.View accessibilityLabel={cellLabel(letter, feedback, t)} style={[box, { transform: [{ perspective: 500 }, { rotateX }] }]} testID="peyvok-cell-turning">
        <Animated.View style={[styles.face, { opacity: typed }]}>{face('cream')}</Animated.View>
        <Animated.View style={[styles.face, { opacity: scored }]}>{face(FEEDBACK_PIECE[feedback])}</Animated.View>
      </Animated.View>
    );
  }
  return (
    <Animated.View
      accessible
      accessibilityLabel={cellLabel(letter, feedback, t)}
      style={[box, pop ? { transform: [{ scale: pop }] } : null]}
      testID={feedback ? `peyvok-cell-${feedback}` : undefined}
    >
      {letter ? face(feedback ? FEEDBACK_PIECE[feedback] : 'cream') : <View style={styles.hollow} />}
    </Animated.View>
  );
});

/** The piece a scored letter becomes, on the board and on the keys, as on the game's cover. */
export const FEEDBACK_PIECE: Readonly<Record<Feedback, PieceTone>> = { green: 'green', yellow: 'gold', gray: 'steel' };

/**
 * What a letter is announced as: the letter and its score ("K, correct"), since a bare letter tells someone who
 * cannot see the colour nothing.
 */
export function cellLabel(
  letter: string,
  feedback: Feedback | null,
  t: (key: 'games.wordle.emptyCell' | 'games.wordle.letterCorrect' | 'games.wordle.letterPresent' | 'games.wordle.letterAbsent') => string,
): string {
  if (!letter) return t('games.wordle.emptyCell');
  if (!feedback) return letter;
  return `${letter}, ${feedbackWord(feedback, t)}`;
}

export function feedbackWord(
  feedback: Feedback,
  t: (key: 'games.wordle.letterCorrect' | 'games.wordle.letterPresent' | 'games.wordle.letterAbsent') => string,
): string {
  if (feedback === 'green') return t('games.wordle.letterCorrect');
  if (feedback === 'yellow') return t('games.wordle.letterPresent');
  return t('games.wordle.letterAbsent');
}

const TILE_RADIUS = radii.md;

const GAP = spacing.xs + 2;
/** A board's edges: its tray's padding and lip. */
const EDGES = 2 * spacing.ms + 6;
/** The smallest square a letter still reads in; below it the page is scrolled instead. */
const LEAST = 30;

/**
 * Cells shrink to fit a longer word on its tray, and so that every row is in sight in the `room` there is over the
 * keys; they never grow past a comfortable size. No room is known before the page is laid out.
 */
export function cellSizeFor(targetLength: number, rows = 0, room = 0): number {
  const wide = Math.min(54, Math.floor(278 / Math.max(5, targetLength)));
  if (rows === 0 || room === 0) return wide;
  return Math.min(wide, Math.max(LEAST, Math.floor((room - EDGES - (rows - 1) * GAP) / rows)));
}

const styles = StyleSheet.create({
  board: { alignItems: 'center' },
  tray: { padding: spacing.ms, gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  tile: { flex: 1 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  hollow: { flex: 1, borderRadius: TILE_RADIUS, backgroundColor: HOLLOW },
  // The two faces of a square that is turning, one over the other.
  face: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  cellText: { fontWeight: typography.weights.bold },
});
