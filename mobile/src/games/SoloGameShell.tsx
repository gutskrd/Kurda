import { useCallback, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Text } from '../theme/Text';
import {
  DIFFICULTY_LEVELS,
  difficultyAfterRound,
  isDailyPlayGame,
  paysAlone,
  roundXpCeiling,
  type GameDialect,
  type GameDifficulty,
  type LearnGameId,
  type SoloItemState,
  type SoloResults,
  type SoloSessionView,
  type SoloStanding,
  type SoloVerdict,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { describeError } from '../api/errors';
import { haptic } from '../feedback/haptics';
import { feelVerdict } from '../feedback/verdict';
import { playSound } from '../feedback/sounds';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { ShareWin } from '../share/ShareWin';
import { roundShare } from '../share/winText';
import { ClayButton, ErrorRetry, Segmented } from '../theme/glass';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';
import { GameFront } from './GameFront';
import { GameGround } from './GameGround';
import { PersonalBest } from './PersonalBest';
import { SoloFrameScope, SoloProgress, marksOf, type Verdict } from './SoloPage';
import { RoundMarks } from './RoundMarks';
import { RecordFacts, StandingLines, isNewBest } from './SoloStanding';
import { RoundNote, RoundPlayed, useDailyRound } from './dailyRound';
import { playRound, stateAfter, type SoloPlay } from './soloPlay';
import { DIFFICULTY_KEY } from './partyChoices';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { useBackOnline } from '../net/backOnline';
import { EmptyNote } from '../theme/EmptyState';
import { useOfflineLine } from '../net/saysOffline';
import { useBox } from '../theme/useBox';

/**
 * What every learning game played alone has around its own board (`renderRound`): the intro, the round's progress with
 * a verdict and explanation after each answer, and results that say exactly what happened, as the website's
 * games/SoloGameShell.tsx does. The round is the server's (api/src/games/solo.ts), offered again while left open; its
 * tries are judged on this phone where the game allows it (./soloPlay).
 *
 * A game played alone earns no XP (`paysAlone`) and says so in one quiet line; a round played well still counts as a
 * day learned. Its Start uses the day's round of the game without Hevalo+ (games/dailyRound.tsx); going back to a round
 * left open uses none. The lessons' two practice exercises (`place: 'lessons'`) pay as lessons do, keep the lessons' plain
 * page, and end with another round or Done. The start says when a round is the day's shared one, whose result can be
 * shared, and how the learner stands; the results say a personal best and offer the difficulty the round asks for. A game's start and result are on the Games night scene with its emblem.
 */

export interface SoloRound<Item, H, C, B = unknown> {
  /**
   * The round's id: what a game's clips are played from (`hearItClipPath`), and what extra asks go to (Detective's
   * hints).
   */
  sessionId: string;
  /** What the whole round shares, as sent (Detective's case board); null for a game without one. */
  board: B | null;
  item: Item;
  index: number;
  /** Every item of the round, and what judging each needs where this phone does it. */
  items: readonly Item[];
  checks?: readonly unknown[];
  total: number;
  state: SoloItemState;
  result: SoloVerdict<H, C> | null;
  busy: boolean;
  submit: (answer: unknown) => Promise<void>;
  /**
   * For an item studied before it is answered (The Memory Thief): ask for what it is answered with. The changed item
   * comes back through `item`; false when the server could not be reached (the error is shown).
   */
  begin: () => Promise<boolean>;
}

interface Props<Item, H, C, B> {
  game: LearnGameId;
  dialect: GameDialect;
  title: string;
  blurb: string;
  /** What you do in it, in one line, on its first page; its steps are behind that page's question mark. */
  line?: string;
  how?: readonly string[];
  /** What the first page shows over the choices. */
  intro?: ReactNode;
  difficulties: GameDifficulty[] | null;
  /** Asks again for what can be played, given while that could not be read: no difficulty would ever come to choose. */
  unread?: () => void;
  suggested?: GameDifficulty;
  /** A round left unfinished, today's shared rounds and the learner's record; null until known. */
  standing: SoloStanding | null;
  renderRound: (round: SoloRound<Item, H, C, B>) => ReactNode;
  explain: (why: string) => string | null;
  onFinished?: (results: SoloResults) => void;
  resultsExtra?: ReactNode;
  onExit: () => void;
  /** Items in one round when it is not SOLO_ROUND_ITEMS: what "up to N XP" counts, for a round that pays. */
  roundItems?: number;
}

type Phase = 'intro' | 'round' | 'results';

/** The first item not yet done, or the item count when all are. */
export function nextOpen(states: readonly SoloItemState[]): number {
  const at = states.findIndex((s) => !s.done);
  return at < 0 ? states.length : at;
}

export function SoloGameShell<Item, H, C, B = unknown>({
  game,
  dialect,
  title,
  blurb,
  line,
  how,
  intro,
  difficulties,
  unread,
  suggested,
  standing,
  renderRound,
  explain,
  onFinished,
  resultsExtra,
  onExit,
  tone,
  roundItems,
}: Props<Item, H, C, B> & { tone: string }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  const open = standing?.id ?? null;
  // Counts in the reader's own digits (Soranî's and Arabic's), as everywhere else in the app.
  const num = (n: number): string => formatNumber(n, locale);
  // Whether a round earns XP at all: a game played alone does not, and nothing here may say it does.
  const pays = paysAlone(game);
  const [phase, setPhase] = useState<Phase>('intro');
  const daily = useDailyRound(isDailyPlayGame(game) ? game : null, { over: phase === 'results' });
  const [difficulty, setDifficulty] = useState<GameDifficulty | null>(null);
  const [session, setSession] = useState<SoloSessionView<Item, B> | null>(null);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<SoloVerdict<H, C> | null>(null);
  const [results, setResults] = useState<SoloResults | null>(null);
  const [busy, setBusy] = useState(false);
  // Start was pressed before the levels were read: the round begins as soon as they are, so an early tap counts.
  const [early, setEarly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);
  // What a lost connection said no longer holds once it is back.
  useBackOnline(() => setError(null), error !== null);
  const play = useBox<SoloPlay<Item, H, C> | null>(null);
  useEffect(() => () => play.get()?.leave(), [play]);
  useRoundUnderWay(phase === 'round');

  const offered = difficulties ?? [];
  const chosen = difficulty && offered.includes(difficulty) ? difficulty : suggested && offered.includes(suggested) ? suggested : (offered[0] ?? null);

  const fail = useCallback(
    (code: string | undefined, fallback: string) => {
      if (code === 'GAME_SESSION_EXPIRED') {
        setError(t('games.solo.expired'));
        setPhase('intro');
        setSession(null);
      } else if (code === 'NOT_ENOUGH_CONTENT') setError(t('games.solo.notEnough'));
      else setError(fallback);
    },
    [t],
  );

  const begin = async (sent: SoloSessionView<Item, B>): Promise<boolean> => {
    const { view, play: round } = await playRound<Item, H, C, SoloSessionView<Item, B>>(client, '/games/solo/sessions', sent);
    play.set(round);
    setSession(view);
    // Another round, after one resumed at a difficulty of its own, is at that difficulty too.
    setDifficulty(view.difficulty);
    setIndex(nextOpen(view.states));
    setResult(null);
    setResults(null);
    setError(null);
    setPhase('round');
    return nextOpen(view.states) < view.items.length;
  };

  const finish = async (): Promise<void> => {
    const played = play.get();
    if (!played) return;
    setBusy(true);
    setError(null);
    const res = await played.finish();
    setBusy(false);
    if (!res.ok) return fail(res.error.code, describeError(res.error, t));
    setResults(res.data);
    setPhase('results');
    if (res.data.learningCounted || isNewBest(res.data)) haptic('celebrate');
    playSound(isNewBest(res.data) ? 'reward' : 'round');
    onFinished?.(res.data);
  };

  const start = async (level: GameDifficulty | null = chosen): Promise<void> => {
    if (busy) return;
    if (!level) return setEarly(difficulties === null);
    setBusy(true);
    setError(null);
    const res = await client.post<SoloSessionView<Item, B>>('/games/solo/sessions', { game, dialect, difficulty: level, checks: true });
    if (res.ok) await begin(res.data);
    setBusy(false);
    if (!res.ok) {
      if (!daily.refused(res.error)) fail(res.error.code, describeError(res.error, t));
    }
  };

  const levelsRead = useEffectEvent(() => {
    setEarly(false);
    // A round left part-way or today's round already played has taken the button's place meanwhile.
    if (!unread && !open && !daily.spent) void start();
  });
  const known = difficulties !== null || unread !== undefined;
  useEffect(() => {
    if (early && known) levelsRead();
  }, [early, known]);

  const resume = async (): Promise<void> => {
    if (!open || busy) return;
    setBusy(true);
    const res = await client.get<SoloSessionView<Item, B> & { expired: boolean }>(`/games/solo/sessions/${open}?checks=1`);
    const more = !res.ok || res.data.expired || (await begin(res.data));
    setBusy(false);
    if (!res.ok) return fail(res.error.code, describeError(res.error, t));
    if (res.data.expired) return fail('GAME_SESSION_EXPIRED', '');
    if (!more) await finish();
  };

  const submit = useCallback(
    async (answer: unknown) => {
      const played = play.get();
      if (!session || !played || busy) return;
      setBusy(true);
      const res = await played.answer(index, answer, session.states[index]!.attempts + 1);
      setBusy(false);
      if (!res.ok) return fail(res.error.code, describeError(res.error, t));
      const r = res.data;
      setError(null);
      setResult(r);
      if (!r.shown) feelVerdict(r.correct);
      setSession((s) => (s ? { ...s, states: s.states.map((st) => (st.index === index ? stateAfter(r) : st)) } : s));
    },
    [busy, fail, index, play, session, t],
  );

  const beginItem = useCallback(async (): Promise<boolean> => {
    const played = play.get();
    if (!played) return false;
    const res = await played.begin(index);
    if (!res.ok) {
      fail(res.error.code, describeError(res.error, t));
      return false;
    }
    setSession((s) => (s ? { ...s, items: s.items.map((it, i) => (i === index ? res.data.item : it)) } : s));
    return true;
  }, [fail, index, play, t]);

  const next = (): void => {
    if (!session) return;
    const at = nextOpen(session.states);
    if (at >= session.items.length) {
      void finish();
      return;
    }
    setIndex(at);
    setResult(null);
  };

  const quiet = [styles.centred, { color: colors.textSecondary }];
  const wrong = error ? <Text style={[styles.centred, { color: colors.danger }]}>{error}</Text> : null;
  const step = results && session ? difficultyAfterRound(session.difficulty, offered, results) : null;
  const score = results ? t('games.solo.results.score', { correct: num(results.correct), total: num(results.total) }) : '';

  // None of the difficulties can be chosen: "try another one" would point to a choice that is not there.
  const none = difficulties !== null && offered.length === 0 && !daily.spent;
  const levels =
    chosen && offered.length > 1 ? (
      <Segmented<GameDifficulty>
        options={offered}
        value={chosen}
        onChange={setDifficulty}
        labelOf={(d) => t(DIFFICULTY_KEY[d])}
        groupLabel={t('games.solo.difficulty')}
      />
    ) : null;
  // A round left part-way is most likely what brought the player back, so it is the one main button.
  const goOn = open ? <TileButton label={t('games.solo.continue')} onPress={() => void resume()} busy={busy} /> : null;
  const starts =
    daily.spent || unread || none ? (
      goOn
    ) : open ? (
      <>
        {goOn}
        <ClayButton label={t('games.solo.startNew')} onPress={() => void start()} busy={busy || early} tone="neutral" size="large" />
      </>
    ) : (
      <TileButton label={t('games.solo.start')} onPress={() => void start()} busy={busy || early} />
    );
  // What stands in the way of playing, in place of the choices.
  const stopped = daily.spent ? (
    <RoundPlayed round={daily} />
  ) : unread ? (
    <ErrorRetry onRetry={unread} />
  ) : none ? (
    <EmptyNote scene="hen">{t('games.solo.noneYet')}</EmptyNote>
  ) : null;

  if (phase === 'intro') {
    return (
      <GameFront game={game} title={title} line={line ?? blurb} how={how ?? [blurb]} onBack={onExit} testID="game-front" foot={starts}>
        {stopped ?? (
          <>
            {intro}
            {levels}
            {chosen ? <StandingLines game={game} standing={standing} difficulty={chosen} /> : null}
            {chosen && pays ? <Text style={quiet}>{t('games.solo.upToXp', { xp: num(roundXpCeiling(DIFFICULTY_LEVELS[chosen], roundItems)) })}</Text> : null}
            {chosen ? <RoundNote round={daily} /> : null}
          </>
        )}
        {wrong}
      </GameFront>
    );
  }

  if (phase === 'results' && results && session) {
    return (
      <GameFront
        game={game}
        title={score}
        // Said only where it differs from the score.
        line={results.firstTry < results.correct ? t('games.solo.results.firstTry', { n: num(results.firstTry) }) : null}
        onBack={onExit}
        leading="close"
        testID="game-end"
        foot={
          <>
            {daily.spent ? null : <TileButton label={t(pays ? 'practice.exercise.again' : 'games.solo.playAgain')} onPress={() => void start()} busy={busy} disabled={!chosen} />}
            {step && !daily.spent ? (
              <ClayButton label={t('games.solo.toLevel', { level: t(DIFFICULTY_KEY[step]) })} onPress={() => void start(step)} disabled={busy} tone="neutral" size="large" />
            ) : null}
            <ClayButton label={t(pays ? 'common.done' : 'games.solo.backToGames')} onPress={onExit} tone="neutral" size="large" />
          </>
        }
      >
        <RoundMarks marks={marksOf(session.states)} />
        {isNewBest(results) ? <PersonalBest style={styles.best} /> : null}
        {daily.spent ? <RoundPlayed round={daily} small /> : null}
        <RecordFacts game={game} results={results} />
        {pays && results.learningCounted && results.xp > 0 ? <Text style={[styles.centred, styles.xp, { color: colors.goldText }]}>{t('games.solo.results.xp', { xp: num(results.xp) })}</Text> : null}
        <Text style={[styles.centred, { color: colors.textPrimary }]}>
          {results.learningCounted
            ? t('games.solo.results.streak')
            : t(pays ? 'games.solo.results.noXp' : 'games.solo.results.notCounted', { needed: num(results.needed), correct: num(results.firstTry) })}
        </Text>
        {pays && results.learningCounted && results.xp === 0 && results.items.some((i) => i.correct && i.repeat) ? <Text style={quiet}>{t('games.solo.results.repeat')}</Text> : null}
        {/* Said once, quietly, so nobody waits for XP that is not coming; with no round left today there is none to wait for. */}
        {pays || daily.spent ? null : <Text style={quiet}>{t('games.noXpAlone')}</Text>}
        {resultsExtra}
        {results.day ? <ShareWin text={roundShare(t, { title, score: digits(`${results.correct}/${results.total}`), items: results.items })} style={styles.share} /> : null}
        {wrong}
      </GameFront>
    );
  }

  if (!session) throw new Error('a round is played without its session');
  const item = session.items[Math.min(index, session.items.length - 1)]!;
  const state = session.states[Math.min(index, session.states.length - 1)]!;
  const last = session.states.every((s) => s.done || s.index === index);
  const verdict: Verdict | null = result
    ? {
        text: result.correct ? t(result.firstTry ? 'games.solo.rightFirstTry' : 'games.solo.right') : t(result.done ? 'games.solo.answerWas' : 'games.solo.notYet'),
        why: result.done && result.why ? explain(result.why) : null,
        correct: result.correct,
        done: result.done,
        shown: result.shown,
        next: t(last ? 'games.solo.seeResults' : 'games.solo.next'),
        onNext: next,
        busy,
      }
    : null;
  return (
    <GameGround game={game}>
      <ScreenHeader title={title} onBack={onExit} leading="close" backLabel={t('games.solo.exit')} />
      <SoloProgress states={session.states} here={index} tone={tone} label={t('games.solo.progress', { n: num(index + 1), total: num(session.items.length) })} />
      <SoloFrameScope value={{ index, verdict, error, submit: (answer) => void submit(answer) }}>
        {renderRound({ sessionId: session.id, board: session.board ?? null, item, index, items: session.items, checks: session.checks, total: session.items.length, state, result, busy, submit, begin: beginItem })}
      </SoloFrameScope>
    </GameGround>
  );
}

const styles = StyleSheet.create({
  best: { alignSelf: 'center' },
  share: { alignSelf: 'stretch' },
  xp: { fontWeight: typography.weights.semibold },
  centred: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center' },
});
