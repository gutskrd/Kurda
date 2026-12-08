import { useCallback, useEffect, useRef, useState } from 'react';
import { DAILY_PLAY_USED, dialectDirection, readDailyPlayDetails, type DailyPlays, type GameDialect } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import { useOptimisticSend } from '../lib/optimistic';
import type { ApiError, WordleGame } from '../lib/types';
import { Loading } from '../components/states';
import { Button, LinkButton } from '../components/Button';
import { TrophyIcon } from '../components/icons';
import { WordleBoard, WordleKeyboard, revealMs, useReveal } from '../components/WordleBoard';
import { WordAnswer, type WordMeanings } from '../components/WordAnswer';
import { useWordleKeys } from '../keyboard/wordleKeys';
import { useLocale, useT } from '../i18n/I18nProvider';
import { useGameFinished } from '../feedback/gameFinished';
import type { MessageKey } from '../i18n/en';
import { haptic } from '../lib/haptics';
import { playLessonSound } from '../lib/sounds';
import { playsMotion, prefersReducedMotion } from '../lib/motion';
import { durationInWords } from '../lib/timeWords';
import { GameHead, stageTone } from '../games/GameHead';
import { ShareWin } from '../share/ShareWin';
import { wordGameShare } from '../share/winText';
import { useCelebrationHold } from '../ranks/Celebration';
import { useQuietInvites } from '../play/quietInvites';
import { plusOfferAllowed } from '../gifts/nudges';
import { PLUS_PAGE_OPEN } from '../plus/open';
import { courseDialect } from '../stories/prefs';

type Mode = 'daily' | 'practice';
type Difficulty = 'easy' | 'medium' | 'hard';

/**
 * A game as the server sends it; once finished, `word` is the answer's card with its meanings and the dictionary entry to
 * save (null when none is spelt exactly so). Older servers send no `word`.
 */
type PeyvokGame = WordleGame & { word?: { entryId: string | null; meanings: WordMeanings; saved: boolean } | null };

const DIFFICULTY_KEY: Record<Difficulty, MessageKey> = {
  easy: 'games.difficulty.easy',
  medium: 'games.difficulty.medium',
  hard: 'games.difficulty.hard',
};

/**
 * The difficulty last played on this device, so the same question is not asked before every game. The page always
 * opens on today's word: a remembered practice would start a game nobody asked for.
 */
const CHOICE_KEY = 'hevalo_peyvok_choice';
const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

function readDifficulty(): Difficulty {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(CHOICE_KEY) ?? 'null');
    const difficulty = kept && typeof kept === 'object' ? (kept as { difficulty?: unknown }).difficulty : undefined;
    return DIFFICULTIES.includes(difficulty as Difficulty) ? (difficulty as Difficulty) : 'medium';
  } catch {
    // Nothing kept, or storage blocked: the default.
    return 'medium';
  }
}

function writeDifficulty(difficulty: Difficulty): void {
  try {
    localStorage.setItem(CHOICE_KEY, JSON.stringify({ difficulty }));
  } catch {
    // Storage blocked: the choice lasts for this visit.
  }
}

/**
 * The dialect played last on this device, else the reader's own: their course, else Soranî when the interface is, else
 * Kurmancî. Each has its own daily word, and either can be switched to.
 */
const DIALECT_KEY = 'hevalo_peyvok_dialect';
const DIALECTS: readonly GameDialect[] = ['kmr', 'ckb'];

function readDialect(locale: string): GameDialect {
  try {
    const kept = localStorage.getItem(DIALECT_KEY);
    if (kept === 'kmr' || kept === 'ckb') return kept;
  } catch {
    // Storage blocked: the reader's own variety.
  }
  const course = courseDialect();
  return course === 'sorani' ? 'ckb' : course === 'kurmanci' ? 'kmr' : locale === 'ckb' ? 'ckb' : 'kmr';
}

function writeDialect(dialect: GameDialect): void {
  try {
    localStorage.setItem(DIALECT_KEY, dialect);
  } catch {
    // Storage blocked: the choice lasts for this visit.
  }
}

/** GET /wordle/today: the games that can be gone back to without a play, and the day's free plays. */
interface PeyvokToday {
  daily?: PeyvokGame[];
  practice?: PeyvokGame | null;
  plays?: DailyPlays;
}

/** Where a board is kept on this page: each difficulty has its own daily in each dialect, and practice its own word. */
function boardKey(mode: Mode, difficulty: Difficulty, dialect: GameDialect): string {
  return `${mode}:${difficulty}:${dialect}`;
}

/** A game's dialect; an older server sends none, and its games are Kurmancî. */
function dialectOf(game: PeyvokGame): GameDialect {
  return game.dialect === 'ckb' ? 'ckb' : 'kmr';
}

/** How long a found word has the page to itself after its row turns over, before a badge or the rating box may rise. */
const WIN_MOMENT_MS = 1600;

/** GET /wordle/stats: the player's games alone, daily and practice together. */
interface WordleStats {
  played: number;
  winPercentage: number;
  currentStreak: number;
  longestStreak: number;
  /** Guesses per win; 0 before the first win. */
  averageGuesses: number;
}

/** The figures under a result, side by side as a profile's are: each label first in the markup, its figure first on screen. */
function WordleStatsRow({ stats }: { stats: WordleStats }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const whole = new Intl.NumberFormat(locale);
  const average = stats.averageGuesses > 0 ? new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(stats.averageGuesses) : '—';
  const figures: Array<{ key: string; label: React.ReactNode; value: string }> = [
    { key: 'played', label: t('games.wordle.stat.played'), value: whole.format(stats.played) },
    { key: 'win', label: t('games.wordle.stat.winPct'), value: whole.format(stats.winPercentage) },
    { key: 'streak', label: t('games.wordle.stat.streak'), value: whole.format(stats.currentStreak) },
    { key: 'best', label: t('games.wordle.stat.best'), value: whole.format(stats.longestStreak) },
    {
      key: 'average',
      // The short label is for the eye; a screen reader hears it in full.
      label: (
        <>
          <span aria-hidden="true">{t('games.wordle.stat.average')}</span>
          <span className="sr-only">{t('games.wordle.stat.averageLabel')}</span>
        </>
      ),
      value: average,
    },
  ];
  return (
    <section className="wordle-stats" aria-labelledby="wordle-stats-title">
      <h2 className="wordle-stats-title" id="wordle-stats-title">
        {t('games.wordle.statistics')}
      </h2>
      <dl className="wordle-stats-row">
        {figures.map((f) => (
          <div key={f.key} className="wordle-stat">
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** A server refusal in the reader's language. */
function guessError(err: ApiError, t: (key: MessageKey) => string): string {
  switch (err.code) {
    case 'WRONG_LENGTH':
      return t('games.wordle.wrongLength');
    case 'NOT_A_WORD':
      return t('games.wordle.notAWord');
    case 'GAME_OVER':
      return t('games.wordle.alreadyFinished');
    default:
      return describeError(err, t);
  }
}

/** How Peyvok is played, as the phone's start says it, under three tiles in the colours a judged letter takes. */
function PeyvokRules({ id, dialect }: { id?: string; dialect: GameDialect }): React.JSX.Element {
  const t = useT();
  const script = dialectDirection(dialect);
  const tiles = dialect === 'ckb' ? ['ک', 'و', 'ر'] : ['k', 'u', 'r'];
  return (
    <section className="peyvok-rules" id={id} aria-label={t('games.couch.rules')}>
      <div className="peyvok-rules-tiles" aria-hidden="true" lang={script.lang} dir={script.dir}>
        <span className="wordle-cell wordle-green">{tiles[0]}</span>
        <span className="wordle-cell wordle-yellow">{tiles[1]}</span>
        <span className="wordle-cell wordle-gray">{tiles[2]}</span>
      </div>
      <p className="peyvok-rules-text">{t('games.wordle.rules')}</p>
    </section>
  );
}

/**
 * Solo Peyvok, scored by the server with the answer withheld until the end. Opening the page, and pressing its chips,
 * never starts a game: a game the player already began today comes back as it was, and a new one starts only from its
 * Play button, which says when it uses the day's free game. Once that is used, a calm card says when the next comes.
 *
 * Played alone it earns no XP, said once. The result names the word, found or not, with its meaning from the word's own
 * card and Save to vocabulary (components/WordAnswer.tsx). A quiet Share sends a line telling how it went, the grid of
 * fruit and the game's address (share/winText.ts), which give nothing of the word away.
 */
export function Wordle(): React.JSX.Element {
  const { client, user } = useAuth();
  const t = useT();
  const locale = useLocale();
  const [mode, setMode] = useState<Mode>('daily');
  const [difficulty, setDifficulty] = useState<Difficulty>(readDifficulty);
  useEffect(() => writeDifficulty(difficulty), [difficulty]);
  const [dialect, setDialect] = useState<GameDialect>(() => readDialect(locale));
  useEffect(() => writeDialect(dialect), [dialect]);
  // Every board this visit knows, by mode and difficulty: today's from the server, then those started here.
  const [boards, setBoards] = useState<Record<string, PeyvokGame>>({});
  // The day's free plays; null until the server says, or when it cannot.
  const [plays, setPlays] = useState<DailyPlays | null>(null);
  const [looked, setLooked] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  // The difficulties with no word to play, as the server said when asked.
  const [empty, setEmpty] = useState<ReadonlySet<string>>(() => new Set());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Refused guesses, counted: each shakes the row it was typed in.
  const [refusals, setRefusals] = useState(0);
  // The last guess's row is still turning over; the result waits for the tiles.
  const { revealing, hold } = useReveal();
  // A word just found has its moment before anything else may rise over it.
  const [moment, setMoment] = useState(false);
  const momentTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (momentTimer.current !== null) window.clearTimeout(momentTimer.current);
    },
    [],
  );
  // Save to vocabulary on the finished word: why it failed.
  const [saveError, setSaveError] = useState<string | null>(null);
  const sendShown = useOptimisticSend();
  // The result of a game finished on this page comes into view once; one reopened finished is left where it is.
  const finishedHere = useRef<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const key = boardKey(mode, difficulty, dialect);
  const game = boards[key] ?? null;
  const keep = useCallback((g: PeyvokGame) => setBoards((b) => ({ ...b, [boardKey(g.mode, g.difficulty, dialectOf(g))]: g })), []);

  // What can be gone back to today, and the day's plays: read once, and nothing is started by reading it.
  useEffect(() => {
    let live = true;
    void client.get<PeyvokToday>('/wordle/today').then((res) => {
      if (!live) return;
      if (res.ok && res.data) {
        const known: Record<string, PeyvokGame> = {};
        for (const g of [...(res.data.daily ?? []), ...(res.data.practice ? [res.data.practice] : [])]) known[boardKey(g.mode, g.difficulty, dialectOf(g))] = g;
        setBoards((b) => ({ ...known, ...b }));
        if (res.data.plays && typeof res.data.plays.unlimited === 'boolean') setPlays(res.data.plays);
      }
      setLooked(true);
    });
    return () => {
      live = false;
    };
  }, [client]);

  // Another board on screen: what was being typed, said or saved belonged to the last one.
  useEffect(() => {
    setCurrent('');
    setNotice(null);
    setRefusals(0);
    setSaveError(null);
    setStartError(null);
  }, [key]);

  const freeUsed = plays !== null && !plays.unlimited && plays.used.includes('peyvok');
  // Another game can be started today: always with Hevalo+, else while the day's free game is unplayed.
  const canStart = plays !== null && (plays.unlimited || !freeUsed);
  const offerPlus = PLUS_PAGE_OPEN && plusOfferAllowed(user);

  const refuse = useCallback((why: string) => {
    setNotice(why);
    setRefusals((n) => n + 1);
    haptic('wrong');
  }, []);

  const start = useCallback(
    async (asked: Mode) => {
      if (starting) return;
      setMode(asked);
      setStarting(true);
      setStartError(null);
      const res = await client.post<PeyvokGame>(`/wordle/${asked}`, { difficulty, dialect });
      setStarting(false);
      if (res.ok) {
        keep(res.data);
        // A game started here used the day's free play, if it is counted.
        setPlays((p) => (p && !p.unlimited && !p.used.includes('peyvok') ? { ...p, used: [...p.used, 'peyvok'] } : p));
      } else if (res.error.code === 'EMPTY_POOL') {
        setEmpty((e) => new Set(e).add(boardKey(asked, difficulty, dialect)));
      } else if (res.error.code === DAILY_PLAY_USED) {
        // Played on another device meanwhile: the calm card, with when the next comes.
        const next = readDailyPlayDetails(res.error.details)?.retryAfterSec;
        setPlays((p) => ({ unlimited: false, used: [...new Set([...(p?.used ?? []), 'peyvok' as const])], resetsInSec: next ?? p?.resetsInSec ?? 0 }));
      } else {
        setStartError(describeError(res.error, t));
      }
    },
    [client, difficulty, dialect, starting, keep, t],
  );

  const playing = game?.status === 'playing';
  const finished = game !== null && !playing;
  const resultShown = finished && !revealing;
  // While a word is guessed, turned over and found, a badge waits and an invite stays a chip.
  useCelebrationHold(playing || revealing || moment);
  useQuietInvites(playing);
  // The rating box hears of a game played to its end here, once its moment has passed; never of a daily reopened.
  useGameFinished('wordle', game?.id ?? null, finished && !revealing && !moment);

  useEffect(() => {
    if (!resultShown || !game || finishedHere.current !== game.id) return;
    finishedHere.current = null;
    resultRef.current?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [resultShown, game]);

  // The figures are read whenever a result shows, so they count the game just finished; those read for an earlier game
  // are not shown under this one.
  const [stats, setStats] = useState<{ gameId: string; figures: WordleStats } | null>(null);
  const finishedId = finished ? game.id : null;
  useEffect(() => {
    if (!finishedId) return;
    let live = true;
    void client.get<WordleStats>('/wordle/stats').then((res) => {
      if (live && res.ok) setStats({ gameId: finishedId, figures: res.data });
    });
    return () => {
      live = false;
    };
  }, [client, finishedId]);
  const shownStats = stats && stats.gameId === finishedId && stats.figures.played > 0 ? stats.figures : null;

  const submit = useCallback(async () => {
    if (!game || !playing || submitting) return;
    const letters = Array.from(current);
    if (letters.length === 0) return;
    if (letters.length !== game.targetLength) {
      refuse(t('games.wordle.enterLetters', { count: game.targetLength }));
      return;
    }
    setSubmitting(true);
    setNotice(null);
    const res = await client.post<PeyvokGame>(`/wordle/games/${game.id}/guesses`, { word: current });
    setSubmitting(false);
    if (res.ok) {
      keep(res.data);
      setCurrent('');
      // Finding the word is a win, celebrated as one; running out a gentle miss; guesses along the way are neither.
      if (res.data.status !== 'playing') {
        const won = res.data.status === 'won';
        finishedHere.current = res.data.id;
        haptic(won ? 'celebrate' : 'wrong');
        playLessonSound(won ? 'reward' : 'wrong');
        hold(res.data.targetLength, won);
        if (won && playsMotion()) {
          setMoment(true);
          if (momentTimer.current !== null) window.clearTimeout(momentTimer.current);
          momentTimer.current = window.setTimeout(() => setMoment(false), revealMs(res.data.targetLength, true) + WIN_MOMENT_MS);
        }
      }
    } else {
      refuse(guessError(res.error, t));
    }
  }, [client, game, playing, submitting, current, t, refuse, hold, keep]);

  /**
   * Saves the finished game's word by game, so the server saves exactly that word and counts it once however often
   * pressed. Saved at once; a refusal (a full vocabulary, the network) unsaves it and says why under the button.
   */
  const saveWord = useCallback(async () => {
    if (!game?.word?.entryId || game.word.saved) return;
    const { id } = game;
    const marked = (saved: boolean): void =>
      setBoards((b) => {
        const at = boardKey(game.mode, game.difficulty, dialectOf(game));
        const g = b[at];
        return g && g.id === id && g.word ? { ...b, [at]: { ...g, word: { ...g.word, saved } } } : b;
      });
    setSaveError(null);
    marked(true);
    await sendShown(() => client.post<{ saved: boolean }>(`/wordle/games/${id}/save`), { undo: () => marked(false) }, { onFailed: (e) => setSaveError(describeError(e, t)) });
  }, [client, game, sendShown, t]);

  const press = useCallback(
    (key: string) => {
      // While a guess is judged the keys are ignored, not dimmed: the board is about to answer.
      if (!game || !playing || submitting) return;
      setNotice(null);
      if (key === 'Enter') return void submit();
      if (key === 'Backspace') return setCurrent((c) => Array.from(c).slice(0, -1).join(''));
      setCurrent((c) => (Array.from(c).length >= game.targetLength ? c : c + key));
    },
    [game, playing, submitting, submit],
  );

  // The physical keyboard: any key typing an alphabet letter (AltGr, Option and dead keys included), Backspace and Enter.
  useWordleKeys(playing, press, game ? dialectOf(game) : dialect);

  // Today's word as played, to go back to from the card that says the free game is used.
  const playedDaily =
    [dialect, ...DIALECTS.filter((d) => d !== dialect)].flatMap((l) => DIFFICULTIES.map((d) => boards[boardKey('daily', d, l)])).find((g) => g !== undefined) ??
    null;

  return (
    <div className="container game-page gs" style={stageTone('peyvok')}>
      <GameHead game="peyvok" title={t('games.wordle.name')}>
        {game && (
          <button
            type="button"
            className="gs-help"
            aria-label={t('games.couch.rules')}
            aria-expanded={rulesOpen}
            aria-controls="peyvok-rules"
            onClick={() => setRulesOpen((o) => !o)}
          >
            ?
          </button>
        )}
      </GameHead>

      <div className="toolbar wordle-toolbar" role="group" aria-label={t('games.options')}>
        <div className="chat-tabs" role="tablist" aria-label={t('games.wordle.mode')}>
          {(['daily', 'practice'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} className={`chip${mode === m ? ' active' : ''}`} onClick={() => setMode(m)}>
              {m === 'daily' ? t('games.wordle.daily') : t('games.wordle.practice')}
            </button>
          ))}
        </div>
        <div className="chat-tabs" role="tablist" aria-label={t('games.dialect')}>
          {/* Each variety in its own spelling, the same in every interface language. */}
          {DIALECTS.map((d) => (
            <button key={d} role="tab" aria-selected={dialect === d} className={`chip${dialect === d ? ' active' : ''}`} onClick={() => setDialect(d)}>
              {d === 'ckb' ? 'Soranî' : 'Kurmancî'}
            </button>
          ))}
        </div>
        <div className="chat-tabs" role="tablist" aria-label={t('games.difficulty')}>
          {DIFFICULTIES.map((d) => (
            <button key={d} role="tab" aria-selected={difficulty === d} className={`chip${difficulty === d ? ' active' : ''}`} onClick={() => setDifficulty(d)}>
              {t(DIFFICULTY_KEY[d])}
            </button>
          ))}
        </div>
      </div>

      {!looked ? (
        <Loading />
      ) : game === null ? (
        <div className="peyvok-start">
          <PeyvokRules dialect={dialect} />
          {empty.has(key) ? (
            <div className="wordle-msg">{t('games.wordle.emptyDifficulty')}</div>
          ) : freeUsed && plays ? (
            // The day's free game is played: when the next comes, the way back to it, and Hevalo+ only to an adult who could join.
            <div className="peyvok-used" role="status">
              <p className="peyvok-used-title">{t('games.wordle.playedToday')}</p>
              <p className="peyvok-used-line">{t('games.daily.note', { duration: durationInWords(plays.resetsInSec, t, locale) })}</p>
              <div className="peyvok-used-actions">
                {playedDaily && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setMode('daily');
                      setDifficulty(playedDaily.difficulty);
                      setDialect(dialectOf(playedDaily));
                    }}
                  >
                    {t('games.wordle.seeDaily')}
                  </Button>
                )}
                {offerPlus && <LinkButton to="/app/plus">{t('games.daily.plus')}</LinkButton>}
              </div>
            </div>
          ) : (
            <>
              <Button size="lg" className="gs-go" disabled={starting} aria-busy={starting || undefined} onClick={() => void start(mode)}>
                {mode === 'daily' ? t('games.wordle.playDaily') : t('games.wordle.playPractice')}
              </Button>
              {plays && !plays.unlimited && <p className="peyvok-uses-play">{t('games.wordle.usesPlay')}</p>}
              {startError && (
                <div className="wordle-notice" role="alert">
                  {startError}
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <>
          {rulesOpen && <PeyvokRules id="peyvok-rules" dialect={dialectOf(game)} />}
          <WordleBoard
            dialect={dialectOf(game)}
            targetLength={game.targetLength}
            guesses={game.guesses}
            current={current}
            totalRows={game.guesses.length + game.remainingAttempts}
            showCurrent={playing}
            refusals={refusals}
          />
          {notice && <div className="wordle-notice" role="status">{notice}</div>}
          {resultShown && (
            <div ref={resultRef} className={`wordle-result is-${game.status}`}>
              <p className="wordle-result-title">
                {game.status === 'won' && <TrophyIcon size={22} className="verdict-icon" />}
                {game.status === 'won' ? t('games.wordle.solved') : t('games.wordle.outOfTries')}
                {game.target && game.status === 'lost' && <> {t('games.wordle.theWordWas', { word: game.target })}</>}
              </p>
              {/* Found or not, the word is the lesson: its meaning, and a way to keep it. */}
              {game.target && (
                <WordAnswer
                  word={game.target}
                  dialect={dialectOf(game)}
                  meanings={game.word?.meanings}
                  save={
                    game.word?.entryId
                      ? { saved: game.word.saved, onSave: () => void saveWord(), error: saveError }
                      : undefined
                  }
                />
              )}
              <p className="gs-alone">{t('games.noXpAlone')}</p>
              {/* Another word only where one can be had: with Hevalo+, or while the day's free game is unplayed. */}
              {mode === 'daily' && <p className="muted">{t('games.wordle.comeBackTomorrow')}</p>}
              {canStart ? (
                <Button disabled={starting} onClick={() => void start('practice')}>
                  {mode === 'practice' ? t('games.playAgain') : t('games.wordle.playPractice')}
                </Button>
              ) : (
                mode === 'practice' && <p className="muted">{t('games.wordle.comeBackTomorrow')}</p>
              )}
              {startError && (
                <div className="wordle-notice" role="alert">
                  {startError}
                </div>
              )}
              <ShareWin text={wordGameShare(t, locale, game)} />
              {shownStats && <WordleStatsRow stats={shownStats} />}
            </div>
          )}
          {/* The keys are for guessing: once the game is over they go, and the result takes their place. */}
          {playing && <WordleKeyboard keyboard={game.keyboard} onPress={press} disabled={false} dialect={dialectOf(game)} />}
        </>
      )}
    </div>
  );
}
