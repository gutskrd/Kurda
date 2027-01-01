import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { feelVerdict } from '../feedback/verdict';
import { describeError } from '../api/errors';
import { useIntents } from '../api/optimistic';
import { spacing, typography, wash } from '../theme/tokens';
import { display } from '../theme/fonts';
import { ClayButton, Segmented } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { useShake } from '../theme/animate';
import { ConfettiBurst, GlowRing, PaleDisc, useCelebration } from '../theme/CelebrationParts';
import { BURST } from '../theme/celebration';
import { useCelebrationHold } from '../badges/celebrationGate';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { GameGround } from '../games/GameGround';
import { ScreenHeader } from '../navigation/ScreenHeader';
import {
  backspace,
  buildBoard,
  DEL,
  DIALECTS,
  DIFFICULTIES,
  DIFFICULTY_KEY,
  ENTER,
  MAX_ATTEMPTS,
  typeLetter,
  type Difficulty,
  type Feedback,
  type PeyvokDialect,
} from './board';
import { shareOut } from '../share/shareOut';
import { wordGameShare } from '../share/winText';
import { WordleBoard, cellSizeFor, turnMs } from './WordleBoard';
import { WordleKeyboard } from './WordleKeyboard';
import { StuckLine, useHint } from './StuckLine';
import { WordAnswer, type WordCard } from './WordAnswer';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { leftResults, reportGameFinished } from '../feedback/gameFinished';
import { GameFront } from '../games/GameFront';
import { GamePage, PAGE_EDGES } from '../games/GamePage';
import { TileButton } from '../theme/Tile';
import { RoundNote, RoundPlayed, useDailyRound, type DailyRound } from '../games/dailyRound';
import { useCourseDialect } from '../learn/courseDialect';
import { dialectNameKey } from '../i18n/dialectName';
import { deviceStore } from '../keyboard/deviceStore';

type GameStatus = 'playing' | 'won' | 'lost';

interface GuessRow {
  letters: string[];
  feedback: Feedback[];
}

interface WordleGameView {
  id: string;
  mode: 'daily' | 'practice';
  difficulty: Difficulty;
  /** Which Kurdish the word is in; older answers leave it out and are Kurmancî. */
  dialect?: PeyvokDialect;
  status: GameStatus;
  targetLength: number;
  guesses: GuessRow[];
  /** Best status seen per letter across all guesses (upgrade-only). */
  keyboard: Record<string, Feedback>;
  remainingAttempts: number;
  target: string | null;
  /**
   * Once finished: the answer card, with its meanings in every language a word card gives and the dictionary
   * entry to save it as. Null during play.
   */
  word?: WordCard | null;
}

/** `GET /wordle/today`: the boards there are to go back to today. */
interface PeyvokToday {
  daily?: WordleGameView[];
  practice?: WordleGameView | null;
}

/** Where the last difficulty chosen is kept on this device, so the next visit opens on it. */
const DIFFICULTY_STORE = 'kurda_peyvok_difficulty_v1';

function isDifficulty(value: string | null): value is Difficulty {
  return value !== null && (DIFFICULTIES as readonly string[]).includes(value);
}

interface WordleStats {
  played: number;
  wins: number;
  losses: number;
  currentStreak: number;
  longestStreak: number;
  fastestMs: number | null;
  wordsLearned: number;
  winPercentage: number;
  averageGuesses: number;
}

/**
 * Kurdish Peyvok. Server-authoritative: the screen never holds the answer; it posts guesses and renders the
 * scored feedback. Board and keyboard derive from the returned state (pure `board.ts`), and the keyboard keeps
 * upgrade-only colour memory. A win or loss reveals the word with its meaning and Save to vocabulary
 * (WordAnswer.tsx), plus a spoiler-safe share grid built by the shared builder, as the web game shares.
 *
 * The meaning comes with the finished game from the word card for exactly this word, and saving goes by the game,
 * so the server saves that word and counts it once. Each difficulty has its own daily word, so the difficulty can
 * be changed on the result as well as at the start.
 *
 * Played alone, Peyvok earns no XP, daily or practice; the result says so in one line and shows no XP figure. A new word,
 * daily or practice, uses the day's round of the game without Hevalo+ (games/dailyRound.tsx); a board already begun or
 * finished today opens as often as it is wanted.
 */
export function WordleScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();

  // The difficulty last chosen here, once read; a choice made before the read is answered wins.
  const [difficulty, setChosenDifficulty] = useState<Difficulty>('medium');
  const pickedDifficulty = useRef(false);
  useEffect(() => {
    void deviceStore.get(DIFFICULTY_STORE).then((kept) => {
      if (!pickedDifficulty.current && isDifficulty(kept)) setChosenDifficulty(kept);
    });
  }, []);
  const setDifficulty = useCallback((d: Difficulty) => {
    pickedDifficulty.current = true;
    setChosenDifficulty(d);
    void deviceStore.set(DIFFICULTY_STORE, d);
  }, []);
  // The learner's own Kurdish leads; the other is a tap away, and each has its own daily word.
  const course = useCourseDialect();
  const [chosen, setDialect] = useState<PeyvokDialect | null>(null);
  const dialect = chosen ?? (locale === 'ckb' ? 'ckb' : course);
  const [game, setGame] = useState<WordleGameView | null>(null);
  // Today's boards to go back to.
  const [today, setToday] = useState<{ daily: WordleGameView[]; practice: WordleGameView | null }>({ daily: [], practice: null });
  const [looked, setLooked] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [stats, setStats] = useState<WordleStats | null>(null);
  // Save to vocabulary on the finished game's word: on its way, and why it did not land.
  const [saveError, setSaveError] = useState<string | null>(null);
  // Only the most recently requested game may land: a slow answer for an earlier request (another difficulty's
  // daily, or a practice word) would otherwise replace the board pressed after it.
  const asked = useRef(0);
  // The guess just made on this screen found the word: the one time the result celebrates.
  const [wonNow, setWonNow] = useState(false);

  // A guess the game refuses shakes the board like every wrong answer in the app; still under Reduce Motion.
  const shake = useShake();

  const loadStats = useCallback(() => {
    void client.get<WordleStats>('/wordle/stats').then((r) => r.ok && setStats(r.data));
  }, [client]);

  useEffect(() => loadStats(), [loadStats]);

  // Opening the game reads what there is today and starts nothing: a game begins only on a press.
  useEffect(() => {
    let live = true;
    void client.get<PeyvokToday>('/wordle/today').then((res) => {
      if (!live) return;
      if (res.ok && res.data) {
        setToday({ daily: res.data.daily ?? [], practice: res.data.practice ?? null });
      }
      setLooked(true);
    });
    return () => {
      live = false;
    };
  }, [client]);

  /** Keeps a board the server sent among today's, so going back to it never asks for a new one. */
  const remember = useCallback((g: WordleGameView) => {
    setToday((d) =>
      g.mode === 'daily' ? { ...d, daily: [...d.daily.filter((x) => x.id !== g.id), g] } : { ...d, practice: g.status === 'playing' ? g : null },
    );
  }, []);

  const round = useDailyRound('peyvok', { over: game !== null && game.status !== 'playing' });
  const onThisBoard = (g: WordleGameView): boolean => g.difficulty === difficulty && (g.dialect ?? 'kmr') === dialect;
  const dailyHere = today.daily.find(onThisBoard) ?? null;
  const practiceHere = today.practice && onThisBoard(today.practice) ? today.practice : null;
  const dailyLabel = dailyHere
    ? t(dailyHere.status === 'playing' ? 'games.wordle.continueDaily' : 'games.wordle.seeDaily')
    : t('games.wordle.playDaily');
  const practiceLabel = practiceHere ? t('games.wordle.continuePractice') : t('games.wordle.playPractice');
  // Once the day's round is played only a board there already is can be opened, today's word in another variety among them.
  const elsewhere = today.daily.find((g) => !onThisBoard(g)) ?? null;
  const openElsewhere = (g: WordleGameView): void => {
    setDifficulty(g.difficulty);
    setDialect(g.dialect ?? 'kmr');
    setNote(null);
    setGame(g);
  };

  const start = async (mode: 'daily' | 'practice') => {
    const ask = ++asked.current;
    // The rating box, if it came, belonged to the board this replaces.
    leftResults();
    haptic('tap');
    setNote(null);
    setDraft([]);
    setSaveError(null);
    setWonNow(false);
    // A board there already is today opens as it was.
    const known = mode === 'daily' ? dailyHere : practiceHere;
    if (known) {
      setGame(known);
      return;
    }
    setStarting(true);
    const res = await client.post<WordleGameView>(`/wordle/${mode}`, { difficulty, dialect });
    if (ask !== asked.current) return;
    setStarting(false);
    if (res.ok) {
      setGame(res.data);
      remember(res.data);
    } else if (!round.refused(res.error)) {
      setNote(res.error.code === 'EMPTY_POOL' ? t('games.emptyPool') : describeError(res.error, t));
    }
  };

  const submit = useCallback(async () => {
    if (!game || game.status !== 'playing' || submitting) return;
    if (draft.length !== game.targetLength) {
      setNote(t('games.wordle.enterLetters', { count: game.targetLength }));
      haptic('wrong');
      shake.run();
      return;
    }
    setSubmitting(true);
    const res = await client.post<WordleGameView>(`/wordle/games/${game.id}/guesses`, { word: draft.join('') });
    setSubmitting(false);
    if (res.ok) {
      setGame(res.data);
      remember(res.data);
      setDraft([]);
      setNote(null);
      if (res.data.status !== 'playing') {
        // A found word gets its moment as it lands (ResultPanel); running out of tries is a gentle miss, and
        // guesses along the way are neither.
        if (res.data.status === 'won') setWonNow(true);
        else feelVerdict(false);
        loadStats();
        // This guess ended it; a daily reopened after it was played is not a finish.
        reportGameFinished({ moment: res.data.status === 'won' ? 'won' : 'other', missed: res.data.status === 'lost' });
      }
    } else {
      // A rejected guess consumes no attempt — keep the draft, explain inline.
      const code = res.error.code;
      setNote(
        code === 'NOT_A_WORD'
          ? t('games.wordle.notAWord')
          : code === 'WRONG_LENGTH'
            ? t('games.wordle.wrongLength')
            : describeError(res.error, t),
      );
      haptic('wrong');
      shake.run();
    }
  }, [client, game, draft, submitting, loadStats, t, remember, shake]);

  const stuck = useHint(game?.id);
  const [showing, setShowing] = useState(false);
  /** The player would rather see the word: the game is over where it stands, and nothing says they were wrong. */
  const showWord = async (): Promise<void> => {
    if (!game || showing) return;
    setShowing(true);
    const res = await client.post<WordleGameView>(`/wordle/games/${game.id}/give-up`);
    setShowing(false);
    if (!res.ok) {
      setNote(describeError(res.error, t));
      return;
    }
    setGame(res.data);
    remember(res.data);
    setDraft([]);
    setNote(null);
    loadStats();
    reportGameFinished({ moment: 'other', gaveUp: true });
  };

  const onKey = useCallback(
    (key: string) => {
      if (!game || game.status !== 'playing') return;
      if (key === ENTER) {
        void submit();
      } else if (key === DEL) {
        setDraft((d) => backspace(d));
        setNote(null);
      } else {
        setDraft((d) => typeLetter(d, key, game.targetLength));
        setNote(null);
      }
    },
    [game, submit],
  );

  /**
   * Save the finished game's word to the player's vocabulary by the game rather than the entry, so the server
   * saves exactly that word and counts it once however often it is pressed.
   */
  const saving = useIntents<string, boolean>(
    async (id) => {
      const res = await client.post<{ saved: boolean }>(`/wordle/games/${id}/save`);
      if (res.ok) {
        const mark = (g: WordleGameView): WordleGameView => (g.id === id && g.word ? { ...g, word: { ...g.word, saved: true } } : g);
        setGame((g) => (g ? mark(g) : g));
        // Today's copy of the board too, so opening it again from the start still shows the word saved.
        setToday((d) => ({ ...d, daily: d.daily.map(mark), practice: d.practice ? mark(d.practice) : null }));
      }
      return res;
    },
    // A full vocabulary (limits/limitCopy.ts) or a network failure is shown under the button, which comes back to retry.
    { failed: (error) => setSaveError(describeError(error, t)) },
  );
  const wordSaved = !!game?.word && saving.shown(game.id, game.word.saved);
  const saveWord = () => {
    const id = game?.id;
    if (!id || !game.word?.entryId || wordSaved) return;
    haptic('tap');
    setSaveError(null);
    saving.want(id, true, false);
  };

  // A line telling how it went, the grid of fruit, and the game's address with the score in it, as the web sends (share/winText.ts).
  const shareResult = () => {
    if (!game || game.status === 'playing') return;
    shareOut(wordGameShare(t, locale, game));
  };

  // ---- render ----------------------------------------------------------------

  const finished = game != null && game.status !== 'playing';
  // The invite banner would sit over the board and its keyboard while a word is being guessed.
  useRoundUnderWay(game?.status === 'playing');
  const rows = game ? buildBoard(game.guesses, game.targetLength, draft, { finished }) : [];
  // Played out, the rows nobody needed go, so the word found stands right over what is said about it.
  const board = finished ? rows.filter((row) => row.state === 'done') : rows;
  const [room, setRoom] = useState(0);
  const cellSize = game ? cellSizeFor(game.targetLength, ...(finished ? [] : [rows.length, room - PAGE_EDGES])) : 48;

  const record = stats && stats.played > 0 ? t('games.wordle.statsLine', { played: stats.played, percent: stats.winPercentage, streak: stats.currentStreak }) : null;

  if (!game) {
    const waiting = starting || !looked;
    const daily = dailyHere || !round.spent;
    const practice = practiceHere || !round.spent;
    return (
      <GameFront
        game="peyvok"
        title={t('games.wordle.name')}
        line={t('games.card.wordle')}
        how={[t('games.wordle.rules')]}
        onBack={onExit}
        testID="game-front"
        foot={
          // A game begins only here: the day's word first, a practice word under it.
          <>
            {daily ? <TileButton label={dailyLabel} onPress={() => start('daily')} busy={waiting} /> : null}
            {practice ? <ClayButton label={practiceLabel} tone="neutral" size="large" disabled={waiting} onPress={() => start('practice')} /> : null}
          </>
        }
      >
        <Segmented<PeyvokDialect>
          options={DIALECTS}
          value={dialect}
          onChange={setDialect}
          labelOf={(d) => t(dialectNameKey(d))}
          groupLabel={t('games.dialect')}
        />
        <Segmented<Difficulty> options={DIFFICULTIES} value={difficulty} onChange={setDifficulty} labelOf={(d) => t(DIFFICULTY_KEY[d])} groupLabel={t('games.difficulty')} />
        {round.spent ? (
          <RoundPlayed round={round} small>
            {elsewhere && !dailyHere ? (
              <ClayButton
                label={t(elsewhere.status === 'playing' ? 'games.wordle.continueDaily' : 'games.wordle.seeDaily')}
                tone="neutral"
                onPress={() => openElsewhere(elsewhere)}
              />
            ) : null}
          </RoundPlayed>
        ) : null}
        {note ? <Text style={[styles.note, { color: colors.danger }]}>{note}</Text> : null}
        {record ? <Text style={[styles.line, { color: colors.textSecondary }]}>{record}</Text> : null}
        <RoundNote round={round} />
      </GameFront>
    );
  }

  // On the day's own results the day's word is this board, so there is nothing to open.
  const dayHere = dailyHere ? dailyHere.id === game?.id : round.spent || !game;
  const daily = dayHere ? null : dailyLabel;
  const over = round.spent && !practiceHere;
  return (
    <GameGround game="peyvok">
      <ScreenHeader title={t('games.wordle.name')} onBack={onExit} />
      {game ? (
        <GamePage
          centred
          toEnd={finished}
          onRoom={setRoom}
          foot={
            finished ? (
              <>
                {over ? null : (
                  <>
                    {/* The next word's difficulty, as at the start: each difficulty's daily is its own word. */}
                    <Segmented<Difficulty>
                      options={DIFFICULTIES}
                      value={difficulty}
                      onChange={setDifficulty}
                      labelOf={(d) => t(DIFFICULTY_KEY[d])}
                      groupLabel={t('games.difficulty')}
                    />
                    <TileButton label={practiceLabel} onPress={() => start('practice')} />
                  </>
                )}
                <View style={[styles.pair, { flexDirection: dir.row }]}>
                  {daily ? <ClayButton label={daily} icon="star" tone="neutral" size="large" onPress={() => start('daily')} style={styles.half} /> : null}
                  {/* A word shown before any guess left nothing to share. */}
                  {game.guesses.length > 0 ? <ClayButton label={t('share.title')} icon="share" tone="neutral" size="large" onPress={shareResult} style={styles.half} /> : null}
                </View>
              </>
            ) : (
              <>
                <StuckLine note={note ?? stuck.error} hint={stuck.hint} onHint={stuck.ask} onShow={() => void showWord()} busy={stuck.busy || showing} />
                <WordleKeyboard keyboard={game.keyboard} onKey={onKey} checking={submitting || showing} dialect={game.dialect ?? 'kmr'} style={styles.keyboard} />
              </>
            )
          }
        >
          {/* A new game is a new board: only a row scored while it is on screen turns over. */}
          {board.length > 0 ? <WordleBoard key={game.id} board={board} cellSize={cellSize} shake={shake.translateX} dialect={game.dialect ?? 'kmr'} /> : null}
          {finished && note ? <Text style={[styles.note, { color: colors.danger }]}>{note}</Text> : null}
          {finished ? (
            <ResultPanel
              game={game}
              // Once the last row has turned over, so the two do not play over each other.
              celebrateAfterMs={wonNow ? turnMs(game.targetLength, reduce) : null}
              save={game.word?.entryId ? { saved: wordSaved, onSave: saveWord, error: saveError } : undefined}
              record={record}
              played={over ? round : null}
            />
          ) : null}
        </GamePage>
      ) : null}
    </GameGround>
  );
}

/** How it went, under the board: the verdict, the word with its meaning and Save, and the player's record. */
function ResultPanel({
  game,
  celebrateAfterMs,
  save,
  record,
  played,
}: {
  game: WordleGameView;
  /** The word was just found: its moment plays this long after the panel appears; null for a result that is only shown. */
  celebrateAfterMs: number | null;
  /** Save to vocabulary, when the dictionary has the word to save it as. */
  save: React.ComponentProps<typeof WordAnswer>['save'];
  record: string | null;
  /** The day's round, once it is played and no word is left under way: when the next one comes stands in the next word's place. */
  played: DailyRound | null;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const won = game.status === 'won';
  // Tries left on a word not found: it was shown because the player asked for it.
  const shown = !won && game.remainingAttempts > 0;
  const quiet = [styles.line, { color: colors.textSecondary }];
  return (
    <View style={styles.result}>
      {/* A tick in the right-answer colour. */}
      {won ? (
        celebrateAfterMs !== null ? (
          <WinMoment delayMs={celebrateAfterMs} seed={game.guesses.length} />
        ) : (
          <Icon name="check" size={28} color={colors.success} style={styles.resultMark} />
        )
      ) : null}
      <Text style={[styles.resultTitle, { color: won ? colors.success : shown ? colors.textPrimary : colors.danger }]}>
        {won ? t('games.wordle.solved') : shown ? t('games.wordle.theWordWas') : t('games.wordle.outOfTries')}
      </Text>
      {won ? (
        <Text style={quiet}>{t('games.wordle.solvedIn', { count: game.guesses.length, max: MAX_ATTEMPTS })}</Text>
      ) : shown ? null : (
        // The word itself stands large in the card under this line.
        <Text style={quiet}>{t('games.wordle.theWordWas')}</Text>
      )}
      {/* Found or not, the word is the lesson: what it means, and a way to keep it. */}
      {game.target ? <WordAnswer word={game.target} meanings={game.word?.meanings} save={save} dialect={game.dialect === 'ckb' ? 'sorani' : 'kurmanci'} /> : null}
      {played ? <RoundPlayed round={played} small /> : null}
      {record ? <Text style={quiet}>{record}</Text> : null}
      {played ? null : <Text style={quiet}>{t('games.noXpAlone')}</Text>}
    </View>
  );
}

/** How big the spark's stage is: room for its ring to widen and its flecks to be thrown. */
const WIN_STAGE = 96;

/**
 * The found word's moment: the app's celebration (theme/celebration.ts), small, on the result's mark: the spark
 * springs in, a ring widens, flecks are thrown, with one haptic and sound on landing. Only for a guess made here
 * and now; a reopened solved daily shows the spark still. Under Reduce Motion the spark fades in.
 */
function WinMoment({ delayMs, seed }: { delayMs: number; seed: number }): React.JSX.Element {
  const { colors } = useTheme();
  const moment = useCelebration({ delayMs });
  useCelebrationHold(moment.playing);
  const { plan } = moment;
  const scale = plan.travel ? moment.art.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) : 1;
  const opacity = moment.art.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  return (
    <View style={styles.winStage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="peyvok-win-moment">
      <PaleDisc colour={wash(colors.success)} size={WIN_STAGE / 2} />
      {plan.travel ? <GlowRing progress={moment.ring} colour={colors.success} size={WIN_STAGE * 0.5} /> : null}
      {plan.travel ? <ConfettiBurst progress={moment.burst} count={BURST.lesson} seed={seed} colours={[colors.success, colors.gold]} reach={WIN_STAGE} /> : null}
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <Icon name="check" size={28} color={colors.success} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The keys reach a little past the page's edge line, so each is as wide as it can be.
  keyboard: { marginHorizontal: -spacing.sm, width: 'auto' },
  line: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center' },
  note: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  result: { gap: spacing.sm },
  resultMark: { alignSelf: 'center' },
  // The spark's own stage while it celebrates; the flecks may fly past its edges.
  winStage: { alignSelf: 'center', width: WIN_STAGE, height: WIN_STAGE / 2, alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  resultTitle: { ...display(typography.sizes.title), textAlign: 'center' },
  pair: { gap: spacing.sm },
  half: { flex: 1 },
});
