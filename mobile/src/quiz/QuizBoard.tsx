import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { dialectDirection, quizOptionTexts, type MultiMoveAnswer, type MultiView, type QuizBoard, type QuizOutcome } from '@kurda/shared';
import type { ApiResult } from '../api/types';
import { describeError } from '../api/errors';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { multiSeatName } from '../play/GameRoom';
import { useDirection } from '../reports/direction';
import { PartyTimer, waitLeft } from '../party/Composer';
import { useServerNow } from '../impostor/ImpostorBoard';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { pressedDim } from '../theme/motion';
import { springTo } from '../theme/animate';
import { useReducedMotion } from '../a11y/useReducedMotion';

/**
 * Şeva Pirsan under way on the phone, matching web/src/quiz/Board.tsx. The host's screen is the room's: the question,
 * its clock, how many have answered and the scores. A player's phone shows the same question with four meanings to
 * tap; once it closes, both show the right one. Whatever the server has not revealed is not in the view at all.
 */

export type QuizView = MultiView<QuizBoard | null>;
type Move = (body: unknown) => Promise<ApiResult<MultiMoveAnswer<QuizBoard | null, QuizOutcome>>>;

/** The scores shown on the host's screen; the rest wait for the podium. */
const SHOWN_STANDINGS = 10;

/** How each seat is named: "You", a name the viewer may see, or "Player N". */
function useSeatName(view: QuizView): (seat: number) => string {
  const { t } = useI18n();
  return (seat) => {
    const p = view.players.find((x) => x.seat === seat);
    return p ? multiSeatName(p, t) : t('stories.player', { seat });
  };
}

export function QuizBoardView({ view, skew, move }: { view: QuizView; skew: number; move: Move }): React.JSX.Element | null {
  const board = view.board;
  if (!board || board.phase === 'done') return null;
  return board.role === 'player' ? <PlayerView view={view} board={board} skew={skew} move={move} /> : <HostView view={view} board={board} skew={skew} />;
}

/** The question's number and its clock, the same on every screen. */
function QuestionHead({ board, skew }: { board: QuizBoard; skew: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const now = useServerNow(skew, board.phase === 'question');
  const left = waitLeft(board.opensAt, board.endsAt, now);
  return (
    <View style={styles.head}>
      <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('games.quiz.questionOf', { n: board.index + 1, total: board.total })}</Text>
      {board.phase === 'question' ? <PartyTimer share={left.share} low={left.seconds <= 5} label={t('games.party.timeLeft', { count: left.seconds })} /> : null}
    </View>
  );
}

/** The Kurdish word asked about, in its variety's script and direction. */
function Word({ view, ku }: { view: QuizView; ku: string }): React.JSX.Element {
  const { colors } = useTheme();
  const rtl = dialectDirection(view.dialect).dir === 'rtl';
  return (
    <View style={[styles.word, { backgroundColor: colors.glassFill }]}>
      <Text style={[styles.wordText, { color: colors.textPrimary, writingDirection: rtl ? 'rtl' : 'ltr' }]} accessibilityLanguage={rtl ? 'ckb' : 'ku'}>
        {ku}
      </Text>
    </View>
  );
}

function HostView({ view, board, skew }: { view: QuizView; board: QuizBoard; skew: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const name = useSeatName(view);
  const revealed = board.phase === 'reveal';
  return (
    <View style={styles.board}>
      {board.role === 'host' ? <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>{t('games.quiz.hosting')}</Text> : null}
      <QuestionHead board={board} skew={skew} />
      {board.question ? <Word view={view} ku={board.question.ku} /> : null}
      <View style={styles.options}>
        {quizOptionTexts(board.question?.options ?? [], locale).map((text, i) => {
          const right = revealed && board.answer === i;
          const said = [text, right ? t('games.quiz.rightAnswer') : null, revealed && board.tally ? String(board.tally[i] ?? 0) : null];
          return (
            <View
              key={i}
              testID={`quiz-option-${i}`}
              accessible
              accessibilityLabel={said.filter((x) => x !== null).join(', ')}
              style={[
                styles.option,
                { flexDirection: dir.row, borderColor: right ? colors.success : colors.glassBorder, backgroundColor: right ? colors.successFill : colors.glassFill },
              ]}
            >
              <Text style={[styles.optionText, dir.text, { color: colors.textPrimary }]}>{text}</Text>
              {revealed && board.tally ? <Text style={[styles.tally, { color: colors.textPrimary }]}>{board.tally[i] ?? 0}</Text> : null}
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
            <Text style={[styles.body, styles.rank, dir.text, { color: colors.textSecondary }]}>{i + 1}</Text>
            <Text style={[styles.body, styles.grow, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
              {name(s.seat)}
            </Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>{t('games.party.points', { count: s.score })}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function PlayerView({ view, board, skew, move }: { view: QuizView; board: QuizBoard; skew: number; move: Move }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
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
  const verdict = !revealed
    ? chosen !== null
      ? t('games.quiz.sent')
      : t('games.quiz.pick')
    : chosen === null
      ? t('games.quiz.missed')
      : wasRight
        ? t('games.quiz.right', { count: mine?.points ?? 0 })
        : t('games.quiz.wrong');
  const me = board.standings.find((s) => s.seat === view.me?.seat);

  return (
    <View style={styles.board}>
      <QuestionHead board={board} skew={skew} />
      {board.question ? <Word view={view} ku={board.question.ku} /> : null}
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.verdict, { color: wasRight ? colors.success : revealed && chosen !== null ? colors.danger : colors.textPrimary }]}
      >
        {verdict}
      </Text>
      <View style={[styles.choices, { flexDirection: dir.row }]} accessibilityRole="radiogroup" accessibilityLabel={t('games.quiz.pick')}>
        {quizOptionTexts(board.question?.options ?? [], locale).map((meaning, i) => {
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
              accessibilityLabel={right ? `${meaning}, ${t('games.quiz.rightAnswer')}` : meaning}
              testID={`quiz-choice-${i}`}
              style={({ pressed }) => [
                styles.choice,
                {
                  borderColor: right ? colors.success : wrong ? colors.danger : picked ? colors.primary : colors.glassBorder,
                  backgroundColor: right ? colors.successFill : wrong ? colors.dangerFill : picked ? colors.pickedFill : colors.glassFill,
                  opacity: pressed ? pressedDim : !open && !picked && !right ? 0.6 : 1,
                },
              ]}
            >
              <Text style={[styles.choiceText, { color: wrong ? colors.danger : picked && !right ? colors.pickedInk : colors.textPrimary }]}>{meaning}</Text>
            </Pressable>
          );
        })}
      </View>
      {notice ? <Text style={[styles.body, styles.centre, { color: colors.danger }]}>{notice}</Text> : null}
      {me ? <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>{t('games.party.points', { count: me.score })}</Text> : null}
    </View>
  );
}

/** The night's end: the winner named, then its first three rising onto a podium, the first tallest in the middle. */
export function QuizPodium({ view }: { view: QuizView }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const name = useSeatName(view);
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
  if (top.length === 0) return null;
  const firsts = top.filter((r) => r.place === 1);
  // The room's headline already says "You won!" to the winner, so the podium names the winner to everyone else.
  const headline =
    firsts.length !== 1 ? t('games.party.sharedWin') : firsts[0]!.seat === view.me?.seat ? null : t('games.party.winner', { name: name(firsts[0]!.seat) });
  // second, first, third across, as a podium stands
  const order = [top[1], top[0], top[2]].filter((r): r is NonNullable<typeof r> => r !== undefined);
  return (
    <View style={styles.podiumWrap}>
      {headline ? <Text style={[styles.winner, { color: colors.goldText }]}>{headline}</Text> : null}
      <View accessibilityLabel={t('games.quiz.podium')} style={[styles.podium, { flexDirection: dir.row }]}>
        {order.map((r) => (
          <Animated.View
            key={r.seat}
            testID={`quiz-step-${r.place}`}
            style={[
              styles.step,
              { minHeight: STEP_HEIGHT[r.place] ?? STEP_HEIGHT[3], backgroundColor: r.place === 1 ? colors.gold : colors.glassFill },
              { opacity: rise[Math.min(r.place, 3) - 1], transform: [{ translateY: rise[Math.min(r.place, 3) - 1]!.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }] },
            ]}
          >
            <Text style={[styles.stepPlace, { color: r.place === 1 ? colors.textOnGold : colors.textPrimary }]}>{r.place}</Text>
            <Text style={[styles.body, styles.centre, { color: r.place === 1 ? colors.textOnGold : colors.textPrimary }]} numberOfLines={2}>
              {name(r.seat)}
            </Text>
            <Text style={[styles.body, styles.centre, { color: r.place === 1 ? colors.textOnGold : colors.textSecondary }]}>
              {t('games.party.points', { count: r.score })}
            </Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

/** How tall each place's step stands. */
const STEP_HEIGHT: Record<number, number> = { 1: 150, 2: 120, 3: 96 };

const styles = StyleSheet.create({
  board: { gap: spacing.md },
  head: { gap: spacing.sm },
  body: { fontSize: typography.sizes.text },
  centre: { textAlign: 'center' },
  grow: { flex: 1 },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  word: { paddingVertical: spacing.lg, paddingHorizontal: spacing.md, borderRadius: radii.xl, alignItems: 'center' },
  wordText: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  options: { gap: spacing.sm },
  option: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.lg,
  },
  optionText: { flex: 1, fontSize: typography.sizes.text },
  tally: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  standings: { gap: spacing.xs },
  standing: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  rank: { width: 28 },
  verdict: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  choices: { flexWrap: 'wrap', gap: spacing.sm },
  choice: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.lg,
  },
  choiceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  podiumWrap: { gap: spacing.md },
  winner: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  podium: { alignItems: 'flex-end', gap: spacing.sm },
  step: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', gap: spacing.xs, padding: spacing.sm, borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  stepPlace: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
});
