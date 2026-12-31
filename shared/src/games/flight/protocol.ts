/**
 * What Kevok's flight page and the app around it say to each other. The page (the web app's games/flight/engine) draws
 * the flight and its screens; the app is its host: it gives the page its words in the reader's language, makes and
 * grades rounds on the server, keeps what the page saves on the device, and leaves when asked. The website mounts the
 * page in itself and calls the host directly; the phone shows it in a web view and passes these messages.
 */
import type { GameDifficulty } from '../solo.js';

/**
 * Every text the page shows, by key; `FLIGHT_TEXT_SOURCES` says which catalogue key each app reads it from. `{n}`,
 * `{total}`, `{meaning}`, `{word}`, `{goal}`, `{dialect}`, `{needed}` and `{correct}` are filled in by the page.
 */
export const FLIGHT_TEXT_SOURCES = {
  title: 'games.flight.name',
  meaning: 'games.flight.meaning',
  meta: 'flight.meta',
  line: 'flight.line',
  difficulty: 'games.solo.difficulty',
  beginner: 'games.difficulty.easy',
  intermediate: 'games.difficulty.medium',
  advanced: 'games.difficulty.hard',
  start: 'flight.start',
  loading: 'common.loading',
  help: 'flight.help',
  yourBird: 'flight.yourBird',
  askMeaning: 'flight.askMeaning',
  askWord: 'flight.askWord',
  againMeaning: 'flight.againMeaning',
  againWord: 'flight.againWord',
  golden: 'flight.golden',
  itMeans: 'flight.itMeans',
  itIs: 'flight.itIs',
  inARow: 'flight.inARow',
  praise2: 'flight.praise2',
  praise3: 'flight.praise3',
  praise5: 'flight.praise5',
  praise8: 'flight.praise8',
  praise12: 'flight.praise12',
  praiseGolden: 'flight.praiseGolden',
  praiseFinish: 'flight.praiseFinish',
  perfect: 'flight.perfect',
  todayGoals: 'flight.todayGoals',
  goalMet: 'flight.goalMet',
  goalGolden: 'flight.goalGolden',
  goalLoop: 'flight.goalLoop',
  goalFive: 'flight.goalFive',
  goalFlock: 'flight.goalFlock',
  goalTidy: 'flight.goalTidy',
  goalEight: 'flight.goalEight',
  goalClean: 'flight.goalClean',
  complete: 'flight.complete',
  every: 'flight.every',
  firstTryOf: 'flight.firstTryOf',
  starsLabel: 'flight.starsLabel',
  newBest: 'flight.newBest',
  points: 'flight.points',
  bestStreak: 'flight.bestStreak',
  flock: 'flight.flock',
  practise: 'flight.practise',
  clearSky: 'flight.clearSky',
  counted: 'games.solo.results.streak',
  notCounted: 'games.solo.results.notCounted',
  again: 'flight.again',
  done: 'common.done',
  leaveRound: 'games.solo.exit',
  leaveGame: 'games.solo.backToGames',
  progress: 'games.solo.progress',
  soundOn: 'flight.soundOn',
  soundOff: 'flight.soundOff',
  skip: 'flight.skip',
  offline: 'error.offline',
  unavailable: 'games.solo.notEnough',
  notOffered: 'flight.notOffered',
  expired: 'games.solo.expired',
  played: 'games.daily.played',
  retry: 'common.retry',
} as const;
export type FlightTextKey = keyof typeof FLIGHT_TEXT_SOURCES;
export const FLIGHT_TEXT_KEYS = Object.keys(FLIGHT_TEXT_SOURCES) as FlightTextKey[];
export type FlightTexts = Record<FlightTextKey, string>;

/** What the page keeps on the device between flights: bests, today's goals met, and the sound. */
export interface FlightSaved {
  best: { streak: number; stars: number; score: number };
  /** the local day (YYYYMMDD) the goals are for, and the ones met that day */
  goals: { day: number; done: string[] };
  muted: boolean;
}

export const FLIGHT_SAVED_DEFAULT: FlightSaved = { best: { streak: 0, stars: 0, score: 0 }, goals: { day: 0, done: [] }, muted: false };

/** Reads what a device kept, whatever it holds: anything missing or malformed is the default. */
export function readFlightSaved(raw: unknown): FlightSaved {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (x: unknown, max: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(max, Math.floor(x))) : 0);
  const best = (v.best && typeof v.best === 'object' ? v.best : {}) as Record<string, unknown>;
  const goals = (v.goals && typeof v.goals === 'object' ? v.goals : {}) as Record<string, unknown>;
  return {
    best: { streak: num(best.streak, 999), stars: num(best.stars, 3), score: num(best.score, 999_999) },
    goals: { day: num(goals.day, 99_991_231), done: Array.isArray(goals.done) ? goals.done.filter((d): d is string => typeof d === 'string').slice(0, 8) : [] },
    muted: v.muted === true,
  };
}

/** How the page is set up when it opens. */
export interface FlightConfig {
  texts: FlightTexts;
  /** the reader's language, and its direction */
  locale: string;
  dir: 'ltr' | 'rtl';
  /** the variety's name as the reader sees it ("Kurmancî", "Soranî"), and whether its Kurdish is written right to left */
  dialectName: string;
  kurdishDir: 'ltr' | 'rtl';
  /** the difficulties with enough words; the others are shown but cannot be chosen */
  difficulties: GameDifficulty[];
  /** the learner's own pigeon, an index into LETTER_BIRDS (the one they send letters with), so a bird they bought flies here too */
  bird: number;
  saved: FlightSaved;
  reduceMotion: boolean;
  /** room to leave at the top and bottom for the phone's own bars, in CSS pixels */
  insets: { top: number; bottom: number };
}

/** One question of a round as the page draws it, already in the reader's language. */
export interface FlightQuestionShown {
  prompt: string;
  promptKurdish: boolean;
  options: string[];
  optionsKurdish: boolean;
  golden: boolean;
  ask: 'meaning' | 'word';
}

/**
 * Why a request to the server came to nothing: no connection, no words for that difficulty, a round too old to go on, or
 * the day's free round already flown. The app says the last one itself, over the flight, with when the next round comes.
 */
export type FlightTrouble = 'offline' | 'unavailable' | 'expired' | 'played';

export type FlightReply<T> = { ok: true; data: T } | { ok: false; trouble: FlightTrouble };

/** A round to fly, as the page is given it. */
export interface FlightRoundShown {
  questions: FlightQuestionShown[];
}

/** A try's outcome: right or not, whether the word has had its tries, and where the right cloud is. */
export interface FlightOutcome {
  correct: boolean;
  firstTry: boolean;
  done: boolean;
  answer: number;
}

/** A finished round as the server counted it. */
export interface FlightFinish {
  /** it counted for the streak and the daily goal */
  counted: boolean;
  streak: number | null;
  /** right on the first try, and how many it needed to count */
  firstTry: number;
  needed: number;
}

/** Haptic moments the page asks the phone for. */
export type FlightHaptic = 'tap' | 'right' | 'golden' | 'wrong' | 'goal' | 'star';

/**
 * The host as the page uses it. On the website these are plain calls; on the phone each is a message (`FlightToHost`)
 * answered by a `reply` with the same id.
 */
export interface FlightHost {
  start(difficulty: GameDifficulty): Promise<FlightReply<FlightRoundShown>>;
  answer(index: number, choice: number): Promise<FlightReply<FlightOutcome>>;
  finish(): Promise<FlightReply<FlightFinish>>;
  save(saved: FlightSaved): void;
  haptic(kind: FlightHaptic): void;
  /** This device does not draw the valley, and why; the flight goes on over a picture of it. */
  undrawn(why: string): void;
  exit(): void;
}

/** From the page to the phone. */
export type FlightToHost =
  | { type: 'ready' }
  | { type: 'start'; id: number; difficulty: GameDifficulty }
  | { type: 'answer'; id: number; index: number; choice: number }
  | { type: 'finish'; id: number }
  | { type: 'save'; saved: FlightSaved }
  | { type: 'haptic'; kind: FlightHaptic }
  | { type: 'undrawn'; why: string }
  | { type: 'exit' };

/** From the phone to the page. */
export type FlightToPage = { type: 'config'; config: FlightConfig } | { type: 'reply'; id: number; reply: FlightReply<unknown> };
