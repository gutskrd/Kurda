import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import {
  dialectDirection,
  quizOptionTexts,
  quizOptions,
  type MultiMoveAnswer,
  type MultiView,
  type QuizBoard,
  type QuizKind,
  type QuizOptionText,
  type QuizOutcome,
  type QuizQuestionView,
} from '@kurda/shared';
import type { ApiResult } from '../api/types';
import { describeError } from '../api/errors';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useFontScale, useLargeText } from '../a11y/useFontScale';
import { haptic } from '../feedback/haptics';
import { feelVerdict } from '../feedback/verdict';
import { useI18n } from '../i18n/I18nContext';
import { multiSeatName } from '../play/GameRoom';
import { useFaces } from '../play/Rivals';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { TurnBar } from '../games/GameClock';
import { GamePage } from '../games/GamePage';
import { PAPER_SOFT, PIECE, Piece, type PieceTone } from '../games/pieces';
import { ClayButton } from '../theme/glass';
import { TILE_BUTTON_HEIGHT, TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { wordsCap } from '../theme/wordWidth';
import { pressedDim } from '../theme/motion';
import { springTo } from '../theme/animate';
import { useReducedMotion } from '../a11y/useReducedMotion';

/**
 * Şeva Pirsan under way on the phone, matching web/src/quiz/Board.tsx. The host's screen is the room's: the question,
 * its clock, how many have answered and the scores. A player's phone shows the same question with four options to tap;
 * once it closes, both show the right one and the other side of all four, so a miss teaches too. The next one comes when
 * everybody has pressed Next, or the host has. Whatever the server has not revealed is not in the view at all.
 */

export type QuizView = MultiView<QuizBoard | null>;
type Move = (body: unknown) => Promise<ApiResult<MultiMoveAnswer<QuizBoard | null, QuizOutcome>>>;

/** The scores the room sees while the night runs: only the first three, so nobody is shown up. */
const SHOWN_STANDINGS = 3;

/** What each kind of question asks. */
const ASK: Record<QuizKind, 'games.quiz.pick' | 'games.quiz.pickWord' | 'games.quiz.pickOdd' | 'lore.round.ask.complete'> = {
  meaning: 'games.quiz.pick',
  word: 'games.quiz.pickWord',
  odd: 'games.quiz.pickOdd',
  proverb: 'lore.round.ask.complete',
};

/** How each seat is named: "You", a name the viewer may see, or "Player N". */
function useSeatName(view: QuizView): (seat: number) => string {
  const { t } = useI18n();
  return (seat) => {
    const p = view.players.find((x) => x.seat === seat);
    return p ? multiSeatName(p, t) : t('stories.player', { seat });
  };
}

/** The picture of whoever sits at `seat`. */
function faceAt(view: QuizView, faceOf: ReturnType<typeof useFaces>, seat: number): string | null {
  const p = view.players.find((x) => x.seat === seat);
  return p ? faceOf(p.userId, p.isMe) : null;
}

export function QuizBoardView({ view, skew, move }: { view: QuizView; skew: number; move: Move }): React.JSX.Element | null {
  const board = view.board;
  if (!board || board.phase === 'done') return null;
  return board.role === 'player' ? <PlayerView view={view} board={board} skew={skew} move={move} /> : <HostView view={view} board={board} skew={skew} move={move} />;
}

/** Says the reader is done with what is up. What went wrong needs no line: the clock brings the next question anyway. */
function useDone(board: QuizBoard, move: Move): { busy: boolean; done: () => void } {
  const [sending, setSending] = useState<string | null>(null);
  const { phase, index } = board;
  const up = `${phase}:${index}`;
  const done = (): void => {
    setSending(up);
    void move({ done: phase, index }).finally(() => setSending((s) => (s === up ? null : s)));
  };
  return { busy: sending === up, done };
}

/** What the button under an answer says: on to the next question, or to how the night went. */
function useNextLabel(board: QuizBoard): string {
  const { t } = useI18n();
  return t(board.index + 1 < board.total ? 'games.solo.next' : 'games.solo.seeResults');
}

/** The question's number and its clock, the same on every screen. */
function QuestionHead({ board, skew }: { board: QuizBoard; skew: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const open = board.phase === 'question';
  return (
    <View style={styles.head}>
      <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('games.quiz.questionOf', { n: board.index + 1, total: board.total })}</Text>
      {board.times > 1 ? <Text style={[styles.label, styles.centre, { color: colors.goldText }]}>{t('games.quiz.double')}</Text> : null}
      {/* the clock keeps its place once the question closes, so the options stay where they were tapped */}
      <View style={open ? null : styles.over} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'} aria-hidden={!open}>
        <TurnBar key={board.index} startedAt={board.opensAt} endsAt={board.endsAt} skew={skew} urgent label={(count) => t('games.party.timeLeft', { count })} />
      </View>
    </View>
  );
}

/** What is asked, and what about: a Kurdish word, a meaning, or a proverb round its missing word. An odd one out has only its options. */
function Question({ view, question, answer }: { view: QuizView; question: QuizQuestionView; answer: number | null }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const rtl = dialectDirection(view.dialect).dir === 'rtl';
  const kurdish = { style: { writingDirection: rtl ? 'rtl' : 'ltr' } as const, accessibilityLanguage: rtl ? 'ckb' : 'ku' };
  const meaning = question.meaning ? quizOptionTexts([question.meaning], locale)[0] : null;
  const missing = answer === null ? null : (question.words?.[answer] ?? null);
  return (
    <View style={styles.question}>
      <Text accessibilityRole="header" style={[styles.label, styles.centre, { color: colors.textPrimary }]}>
        {t(ASK[question.kind])}
      </Text>
      {question.kind === 'odd' ? null : (
        <Piece radius={radii.xl} lip={6} faceStyle={styles.word}>
          {question.line ? (
            <Text style={[styles.lineText, { color: PIECE.cream.ink }, kurdish.style]} accessibilityLanguage={kurdish.accessibilityLanguage}>
              {`${question.line.before} `}
              <Text style={{ color: missing ? PIECE.green.face : PAPER_SOFT }}>{missing ?? '…'}</Text>
              {question.line.after}
            </Text>
          ) : question.kind === 'word' ? (
            <Text style={[styles.wordText, dir.free, { color: PIECE.cream.ink }]}>{meaning}</Text>
          ) : (
            <Text style={[styles.wordText, { color: PIECE.cream.ink }, kurdish.style]} accessibilityLanguage={kurdish.accessibilityLanguage}>
              {question.ku}
            </Text>
          )}
        </Piece>
      )}
      {question.line && missing && meaning ? <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>{meaning}</Text> : null}
    </View>
  );
}

/** What a screen reader says of an option: both its sides where both are shown, and that it was the right one. */
function said(option: QuizOptionText, more: ReadonlyArray<string | null>): string {
  return [option.text, option.other, ...more].filter((x) => x !== null).join(', ');
}

/** The four answers with how far their words may grow, all alike, for the longest to stay whole on its tile. */
function useOptions(question: QuizQuestionView | null | undefined): { options: QuizOptionText[]; cap: number | undefined } {
  const { locale } = useI18n();
  const fontScale = useFontScale({ max: Infinity });
  const room = (usePageWidth() - layout.gutter * 2 - spacing.sm) / 2 - spacing.sm * 2;
  const options = question ? quizOptions(question, locale) : [];
  return { options, cap: wordsCap(options.flatMap((o) => [o.text, o.other ?? '']), room, fontScale) };
}

/** One of the four answers, a tile as on the game's cover: green once it is the right one, red under a wrong pick. */
function AnswerTile({ tone, option, cap, count = null }: { tone: PieceTone; option: QuizOptionText; cap: number | undefined; count?: number | null }): React.JSX.Element {
  const { digits } = useI18n();
  const dir = useDirection();
  const ink = { color: PIECE[tone].ink };
  return (
    <Piece tone={tone} radius={radii.lg} style={styles.grow} faceStyle={styles.answer}>
      <Text style={[styles.choiceText, dir.free, ink]} maxFontSizeMultiplier={cap}>
        {option.text}
      </Text>
      {option.other !== null ? (
        <Text style={[styles.body, styles.centre, dir.free, tone === 'cream' ? styles.soft : ink]} maxFontSizeMultiplier={cap}>
          {option.other}
        </Text>
      ) : null}
      {count !== null ? <Text style={[styles.tally, ink]}>{digits(String(count))}</Text> : null}
    </Piece>
  );
}

function HostView({ view, board, skew, move }: { view: QuizView; board: QuizBoard; skew: number; move: Move }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  const name = useSeatName(view);
  const faceOf = useFaces(view.players);
  const { options, cap } = useOptions(board.question);
  const revealed = board.phase === 'reveal';
  const { busy, done } = useDone(board, move);
  const next = useNextLabel(board);
  return (
    <GamePage
      foot={
        board.role !== 'host' ? null : revealed ? (
          <TileButton label={next} busy={busy} onPress={done} testID="quiz-next" />
        ) : (
          <ClayButton label={t('stories.question.revealNow')} size="large" busy={busy} onPress={done} testID="quiz-close" />
        )
      }
    >
      {/* Said with the first question alone: by the second the room is looking at it. */}
      {board.role === 'host' && board.index === 0 ? <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>{t('games.quiz.hosting')}</Text> : null}
      <QuestionHead board={board} skew={skew} />
      {board.question ? <Question view={view} question={board.question} answer={board.answer} /> : null}
      {/* The same four tiles, in the same places, as on every player's phone. */}
      <View style={[styles.choices, { flexDirection: dir.row }]}>
        {options.map((option, i) => {
          const right = revealed && board.answer === i;
          const count = revealed && board.tally ? (board.tally[i] ?? 0) : null;
          return (
            <View
              key={i}
              testID={`quiz-option-${i}`}
              accessible
              accessibilityLabel={said(option, [right ? t('games.quiz.rightAnswer') : null, count === null ? null : String(count)])}
              style={[styles.choice, revealed && !right ? styles.passed : null]}
            >
              <AnswerTile tone={right ? 'green' : 'cream'} option={option} cap={cap} count={count} />
            </View>
          );
        })}
      </View>
      {!revealed ? (
        <Text accessibilityLiveRegion="polite" style={[styles.body, styles.centre, { color: colors.textSecondary }]}>
          {t('games.quiz.answered', { count: board.answered, total: board.players })}
        </Text>
      ) : null}
      <View accessibilityLabel={t('games.quiz.scores')} style={styles.standings}>
        <Text accessibilityRole="header" style={[styles.label, dir.text, { color: colors.textPrimary }]}>
          {t('games.quiz.scores')}
        </Text>
        {board.standings.slice(0, SHOWN_STANDINGS).map((s, i) => (
          <View key={s.seat} style={[styles.standing, { flexDirection: dir.row }]}>
            <Text style={[styles.body, styles.rank, dir.text, { color: colors.textSecondary }]}>{digits(String(i + 1))}</Text>
            <Avatar name={name(s.seat)} size={FACE} photoUrl={faceAt(view, faceOf, s.seat)} />
            <Text style={[styles.body, styles.grow, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
              {name(s.seat)}
            </Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>{t('games.party.points', { count: s.score })}</Text>
          </View>
        ))}
      </View>
    </GamePage>
  );
}

function PlayerView({ view, board, skew, move }: { view: QuizView; board: QuizBoard; skew: number; move: Move }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const large = useLargeText();
  const { options, cap } = useOptions(board.question);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const mine = board.mine;
  const chosen = mine?.choice ?? null;
  const revealed = board.phase === 'reveal';
  const open = board.phase === 'question' && chosen === null;

  const answer = async (choice: number): Promise<void> => {
    setBusy(true);
    setNotice(null);
    haptic('select');
    const res = await move({ choice });
    setBusy(false);
    if (!res.ok) setNotice(describeError(res.error, t));
  };

  const wasRight = revealed && chosen !== null && chosen === board.answer;
  // A right answer is felt and heard when the question closes. A miss passes quietly: the room need not hear whose it was.
  useEffect(() => {
    if (wasRight) feelVerdict(true);
  }, [wasRight, board.index]);
  const verdict = !revealed
    ? chosen !== null
      ? t('games.quiz.sent')
      : null
    : chosen === null
      ? t('games.quiz.missed')
      : wasRight
        ? t('games.quiz.right', { count: mine?.points ?? 0 })
        : t('games.quiz.wrong');
  const me = board.standings.find((s) => s.seat === view.me?.seat);
  const { busy: leaving, done } = useDone(board, move);
  const next = useNextLabel(board);
  // In large letters the points and who has answered wait until this answer is given: the question needs their room.
  const spare = !(large && open);

  return (
    <GamePage
      foot={
        // The answers stand where the thumbs are, the same place for every question.
        <>
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.verdict, spare ? null : styles.verdictLess, { color: wasRight ? colors.success : revealed && chosen !== null ? colors.danger : verdict ? colors.textPrimary : colors.textSecondary }]}
          >
            {verdict ?? (me && spare ? t('games.party.points', { count: me.score }) : '')}
          </Text>
          <View style={[styles.choices, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t(ASK[board.question?.kind ?? 'meaning'])}>
            {options.map((option, i) => {
              const right = revealed && board.answer === i;
              const picked = chosen === i;
              // a wrong pick, once the answer is shown, reads as wrong rather than as still chosen
              const wrong = revealed && picked && !right;
              return (
                <Pressable
                  key={i}
                  onPress={() => void answer(i)}
                  disabled={!open || busy}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: picked, disabled: !open || busy }}
                  aria-checked={picked}
                  aria-disabled={!open || busy}
                  accessibilityLabel={said(option, [right ? t('games.quiz.rightAnswer') : null])}
                  testID={`quiz-choice-${i}`}
                  style={({ pressed }) => [styles.choice, pressed ? styles.pressed : !open && !right && !picked ? styles.passed : null]}
                >
                  <AnswerTile tone={right ? 'green' : wrong ? 'red' : picked ? 'night' : 'cream'} option={option} cap={cap} />
                </Pressable>
              );
            })}
          </View>
          {notice ? <Text style={[styles.body, styles.centre, { color: colors.danger }]}>{notice}</Text> : null}
          {/* One height for both, so the answers stay under the thumb that chose one. */}
          {spare ? (
            <View style={styles.after}>
              {revealed && !board.ready?.mine ? (
                <TileButton label={next} busy={leaving} onPress={done} testID="quiz-next" />
              ) : (
                <Text accessibilityLiveRegion="polite" style={[styles.body, styles.centre, { color: colors.textSecondary }]}>
                  {board.ready
                    ? t('stories.reveal.waiting', { done: board.ready.done, total: board.ready.of })
                    : t('games.quiz.answered', { count: board.answered, total: board.players })}
                </Text>
              )}
            </View>
          ) : null}
        </>
      }
    >
      <QuestionHead board={board} skew={skew} />
      <View style={styles.asked}>{board.question ? <Question view={view} question={board.question} answer={board.answer} /> : null}</View>
    </GamePage>
  );
}

/** The night's end: the winner named, then its first three rising onto a podium, the first tallest in the middle. */
export function QuizPodium({ view }: { view: QuizView }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const dir = useDirection();
  const name = useSeatName(view);
  const faceOf = useFaces(view.players);
  const reduce = useReducedMotion();
  // third, second, then the first rise in turn; under Reduce Motion they simply stand
  const rise = useRef([0, 1, 2].map(() => new Animated.Value(reduce ? 1 : 0))).current;
  useEffect(() => {
    if (reduce) return;
    const run = Animated.parallel(rise.map((v, i) => springTo(v, 1, 'bouncy', (2 - i) * 220)));
    run.start();
    return () => run.stop();
  }, [reduce, rise]);
  const top = (view.results ?? []).filter((r) => r.place <= 3).slice(0, 3);
  // Nobody wins a night nobody scored in.
  if (!top.some((r) => r.score > 0)) return null;
  const firsts = top.filter((r) => r.place === 1);
  // The room's headline already tells whoever came first, so the podium says it to everyone else.
  const headline = firsts.some((r) => r.seat === view.me?.seat)
    ? null
    : firsts.length > 1
      ? t('games.draw')
      : t('games.party.winner', { name: name(firsts[0]!.seat) });
  // second, first, third across, as a podium stands
  const order = [top[1], top[0], top[2]].filter((r): r is NonNullable<typeof r> => r !== undefined);
  return (
    <View style={styles.podiumWrap}>
      {headline ? <Text style={[styles.winner, { color: colors.goldText }]}>{headline}</Text> : null}
      <View accessibilityLabel={t('games.quiz.podium')} style={[styles.podium, { flexDirection: dir.row }]}>
        {order.map((r) => {
          const tone = r.place === 1 ? 'gold' : 'cream';
          const up = rise[Math.min(r.place, 3) - 1]!;
          return (
            <Animated.View
              key={r.seat}
              testID={`quiz-step-${r.place}`}
              style={[styles.stand, { opacity: up, transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] }]}
            >
              <Avatar name={name(r.seat)} size={r.place === 1 ? 72 : 56} photoUrl={faceAt(view, faceOf, r.seat)} />
              <Text style={[styles.choiceText, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
                {name(r.seat)}
              </Text>
              <Piece tone={tone} radius={radii.lg} style={styles.stretch} faceStyle={[styles.step, { minHeight: STEP_HEIGHT[r.place] ?? STEP_HEIGHT[3] }]}>
                <Text style={[styles.stepPlace, { color: PIECE[tone].ink }]}>{digits(String(r.place))}</Text>
                <Text style={[styles.body, styles.centre, { color: tone === 'gold' ? PIECE.gold.ink : PAPER_SOFT }]}>{t('games.party.points', { count: r.score })}</Text>
              </Piece>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

/** How tall each place's step stands. */
const STEP_HEIGHT: Record<number, number> = { 1: 132, 2: 104, 3: 80 };

/** A face beside a score. */
const FACE = 40;

const styles = StyleSheet.create({
  // The question stands in the middle of the room the answers leave.
  asked: { flexGrow: 1, justifyContent: 'center' },
  head: { gap: spacing.sm },
  body: { fontSize: typography.sizes.text },
  centre: { textAlign: 'center' },
  grow: { flex: 1 },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  question: { gap: spacing.sm },
  lineText: { fontSize: typography.sizes.title, lineHeight: typography.sizes.title * 1.5, fontWeight: typography.weights.semibold, textAlign: 'center' },
  word: { minHeight: 132, paddingVertical: spacing.lg, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center' },
  wordText: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  tally: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  standings: { gap: spacing.xs },
  standing: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  rank: { width: 28 },
  over: { opacity: 0 },
  verdict: { minHeight: typography.sizes.text * 1.4, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  verdictLess: { minHeight: 0, height: 0 },
  choices: { flexWrap: 'wrap', gap: spacing.sm },
  choice: { flexBasis: '47%', flexGrow: 1, minHeight: 92 },
  answer: { alignItems: 'center', justifyContent: 'center', padding: spacing.sm },
  soft: { color: PAPER_SOFT },
  after: { minHeight: TILE_BUTTON_HEIGHT, justifyContent: 'center' },
  pressed: { opacity: pressedDim },
  passed: { opacity: 0.55 },
  choiceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  podiumWrap: { gap: spacing.md },
  winner: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  podium: { alignItems: 'flex-end', gap: spacing.sm },
  stand: { flex: 1, alignItems: 'center', gap: spacing.xs },
  stretch: { alignSelf: 'stretch' },
  step: { alignItems: 'center', gap: spacing.xs, padding: spacing.sm },
  stepPlace: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
});
