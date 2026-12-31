/**
 * A solo learning game from either side: its difficulties, what each answer pays, when a round counts as learning, and
 * the session shapes. The server makes a round (POST /games/solo/sessions) and keeps the answers; the apps get items
 * without them, each answer comes back checked with a hint or correction, and finishing pays once. Shared so the apps can
 * say what a round can pay by the server's numbers.
 */
import type { GameDialect } from './dialect.js';
import type { GameLevel } from './content.js';

/** The three difficulties and the content levels each draws on: beginner 1–2, intermediate 3, advanced 4–5. */
export const GAME_DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
export type GameDifficulty = (typeof GAME_DIFFICULTIES)[number];

export const DIFFICULTY_LEVELS: Readonly<Record<GameDifficulty, readonly GameLevel[]>> = {
  beginner: [1, 2],
  intermediate: [3],
  advanced: [4, 5],
};

/** The difficulty a content level belongs to. */
export function difficultyOfLevel(level: number): GameDifficulty {
  return level <= 2 ? 'beginner' : level === 3 ? 'intermediate' : 'advanced';
}

/** Items in one solo round. */
export const SOLO_ROUND_ITEMS = 8;

/** Tries at one item: the first, and one more after a hint. */
export const SOLO_MAX_ATTEMPTS = 2;

/** How long an unfinished round can be come back to. */
export const SOLO_SESSION_HOURS = 24;

/** An item answered right within this many days pays nothing when it comes round again. */
export const GAME_REPEAT_XP_DAYS = 14;

/** What getting an item right on the first try adds. */
export const FIRST_TRY_BONUS_XP = 1;

/** XP for one right item by its level: harder content pays more. */
export function baseAnswerXp(level: number): number {
  return level <= 2 ? 1 : level === 3 ? 2 : 3;
}

/** What one answer pays: nothing when wrong or for an item answered right within GAME_REPEAT_XP_DAYS, else the level's XP plus the first-try bonus. */
export function answerXp(level: number, outcome: { correct: boolean; firstTry: boolean; repeat: boolean }): number {
  if (!outcome.correct || outcome.repeat) return 0;
  return baseAnswerXp(level) + (outcome.firstTry ? FIRST_TRY_BONUS_XP : 0);
}

/** The most a round of these levels can pay, for "up to N XP" before it starts. */
export function roundXpCeiling(levels: readonly number[], items = SOLO_ROUND_ITEMS): number {
  const top = Math.max(1, ...levels);
  return items * (baseAnswerXp(top) + FIRST_TRY_BONUS_XP);
}

/** Items a round of `total` needs right on the first try to count as learning. */
export function roundLearningNeeds(total: number): number {
  return Math.max(1, Math.ceil(total / 2));
}

/**
 * Whether a finished round was learning (streak, daily goal, XP): at least half its items right on the first try, as
 * `countsAsLearning` has it for lessons. Second tries come after a hint that rules an option out, so counting them would let
 * random tapping pass; on first tries alone a tapped-through round pays nothing.
 */
export function roundCountsAsLearning(firstTry: number, total: number): boolean {
  return firstTry >= roundLearningNeeds(total);
}

/**
 * The order a round is played in: the easiest item opens it and the next easiest closes it, with the rest climbing in
 * between, so a round starts and ends on something the learner can do.
 */
export function easyEnds<T>(items: readonly T[], difficulty: (item: T) => number): T[] {
  const climb = items.map((item, i) => ({ item, i, at: difficulty(item) })).sort((a, b) => a.at - b.at || a.i - b.i).map((x) => x.item);
  if (climb.length < 3) return climb;
  const [first, last, ...middle] = climb;
  return [first!, ...middle, last!];
}

/**
 * The difficulty offered after a round, from those the game can be played at: one down when too little was right on the
 * first try for the round to count, one up when all of it was, and none otherwise.
 */
export function difficultyAfterRound(difficulty: GameDifficulty, offered: readonly GameDifficulty[], round: Pick<SoloResults, 'firstTry' | 'total' | 'needed'>): GameDifficulty | null {
  const at = GAME_DIFFICULTIES.indexOf(difficulty);
  const step = round.firstTry < round.needed ? -1 : round.firstTry >= round.total ? 1 : 0;
  const next = GAME_DIFFICULTIES[at + step];
  return step !== 0 && next && offered.includes(next) ? next : null;
}

/** The UTC day a moment falls in, `YYYY-MM-DD`: the day a shared round belongs to. */
export function roundDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** How a learner has done in a game at one difficulty (`game_records`). */
export interface SoloRecord {
  /** the most items right on the first try in one round, and how many that round had */
  best: number;
  of: number;
  /** rounds finished */
  rounds: number;
  /** rounds won: Detective's cases solved, elsewhere rounds with everything right on the first try */
  won: number;
}

/** Where a learner stands in a game before starting (GET /games/solo/open). */
export interface SoloStanding {
  /** the round left unfinished, to come back to */
  id: string | null;
  /** the difficulties whose shared round of the day is still to play; none for a game without one */
  today?: GameDifficulty[];
  records?: Partial<Record<GameDifficulty, SoloRecord>>;
}

/** Where one item of a session stands. */
export interface SoloItemState {
  index: number;
  /** tries made, 0 to SOLO_MAX_ATTEMPTS */
  attempts: number;
  correct: boolean;
  firstTry: boolean;
  /** no more tries: right, every try spent, or the answer asked for */
  done: boolean;
}

/** What is sent as an answer by a player who would rather be shown it: the item is over then, and not right. */
export const SHOW_ANSWER = null;

/** Whether an item takes no more tries after its `nth`, which was `answer`. */
export const itemOver = (correct: boolean, nth: number, answer: unknown): boolean => correct || answer === SHOW_ANSWER || nth >= SOLO_MAX_ATTEMPTS;

/** A session as the apps are sent it: its items without their answers, and how far it has got. */
export interface SoloSessionView<Item, Board = unknown> {
  id: string;
  game: string;
  dialect: GameDialect;
  difficulty: GameDifficulty;
  items: Item[];
  states: SoloItemState[];
  maxAttempts: number;
  finished: boolean;
  expiresAt: string;
  /** what the whole round shares beside its items, for a game that has it (Detective's case board) */
  board?: Board;
  /** the day whose shared round this is, the same for everyone who plays it; absent for a round of the learner's own */
  day?: string;
  /** what judging each item needs (`soloJudge`), sent to an app that asked to judge the round itself */
  checks?: unknown[];
}

/** One try as an app that judged it sends it, with the finish or before it when the round is left. */
export interface SoloTry {
  index: number;
  /** which try at its item it was, so one sent twice is taken once; without it, tries count as they come */
  attempt?: number;
  answer?: unknown;
}

/** How a try was judged, by the server or by the app itself. */
export interface SoloVerdict<Hint, Correction> {
  index: number;
  attempt: number;
  correct: boolean;
  firstTry: boolean;
  /** no more tries at this item */
  done: boolean;
  /** the player asked to be shown the answer */
  shown?: boolean;
  /** after a wrong try with one left: a nudge, never the answer */
  hint: Hint | null;
  /** once the item is done: the right answer, explained */
  correction: Correction | null;
  /** the explanation's key, which the apps word in the reader's language */
  why: string | null;
}

/** What an answer comes back with. */
export interface SoloAnswerResult<Hint, Correction> extends SoloVerdict<Hint, Correction> {
  /** what this item will pay at the finish; 0 when wrong or a repeat */
  xp: number;
  /** answered right within GAME_REPEAT_XP_DAYS, so it pays nothing now */
  repeat: boolean;
}

/** A finished round, as honest as it was. */
export interface SoloResults {
  correct: number;
  total: number;
  firstTry: number;
  xp: number;
  /** it was learning: the streak and the daily goal moved */
  learningCounted: boolean;
  /** first-try right answers it needed to count */
  needed: number;
  items: Array<{ index: number; correct: boolean; firstTry: boolean; xp: number; repeat: boolean }>;
  /** the streak after the round, when it counted */
  streak: number | null;
  /** the day whose shared round this was; absent for a round of the learner's own */
  day?: string;
  /** how this learner does at this difficulty, this round included, and the best before it; absent from an older server */
  record?: SoloRecord & { before: number | null };
}

/** Whether a game can be played now, per variety and content level (GET /games/availability). */
export interface GameAvailability {
  id: string;
  /** approved items per level, 1 to 5 (content without levels: the whole count at every level) */
  levels: Record<GameLevel, number>;
  /** whether the content is filed by level; a game without levels plays at any difficulty or none */
  levelled: boolean;
  minimum: number;
  /** the difficulties with enough approved content */
  difficulties: GameDifficulty[];
  available: boolean;
}

export interface GamesAvailability {
  dialect: GameDialect;
  games: GameAvailability[];
}

/** The difficulties whose levels together hold at least `minimum` items; content without levels is one pool, so all or none. */
export function availableDifficulties(levels: Readonly<Record<number, number>>, minimum: number, levelled = true): GameDifficulty[] {
  if (!levelled) return (levels[1] ?? 0) >= minimum ? [...GAME_DIFFICULTIES] : [];
  return GAME_DIFFICULTIES.filter((d) => DIFFICULTY_LEVELS[d].reduce((sum, l) => sum + (levels[l] ?? 0), 0) >= minimum);
}
