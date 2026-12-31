/**
 * Şeva Pirsan, the quiz night: a host opens a room and presents, showing each question with its countdown and the
 * scores, while the players answer on their own phones from four options. A right answer scores a little more the sooner
 * it comes, the last question counts double, and the night ends on a podium. Pure rules (multi/rules.ts); the questions
 * are dealt on the server at the start from approved Kurdish only (`quizDeck`, deck.ts), so nothing unreviewed reaches a
 * room.
 *
 * Hidden: the right option until a question closes, the other side of every option (its meaning, or its Kurdish) until
 * then too, and every other player's answer. A host who presents never
 * answers; one who plays along is a player like the rest, and no one presents.
 *
 * Nobody waits for a clock: a question closes with its last answer or when the presenter says so, and the next one comes
 * once everybody is ready for it, or the presenter is. How many players a room seats is decided
 * on the server from the host's membership when it is opened.
 */
import type { Meanings } from '../content.js';
import type { GameDialect } from '../dialect.js';
import type { ApplyResult, GameRules, Placed, RulesSeat, RulesStart } from '../multi/rules.js';

/** Players a room seats when its host is not a Hevalo+ member. */
export const QUIZ_SEATS_FREE = 8;
/** Players a room seats when its host is a member. */
export const QUIZ_SEATS_PLUS = 50;
/** A room needs one player besides its host. */
export const QUIZ_MIN_PLAYERS = 1;
/** The questions a host may ask in one night. */
export const QUIZ_QUESTION_COUNTS = [5, 10, 15] as const;
export type QuizQuestionCount = (typeof QUIZ_QUESTION_COUNTS)[number];
export const QUIZ_DEFAULT_QUESTIONS: QuizQuestionCount = 10;
/** How long a question is open for answers: time for a slow reader, and a quick room never waits it out (`closeIfAllIn`). */
export const QUIZ_QUESTION_MS = 30_000;
/** The longest the right answer, both sides of every option and the scores stay up: time to read them, cut short by players who are ready. */
export const QUIZ_REVEAL_MS = 10_000;
/** What is left of a reveal once half of the players are ready for the next question, so one of them never holds the room. */
export const QUIZ_HURRY_MS = 3_000;
/** Every question offers this many options, one of them right. */
export const QUIZ_OPTIONS = 4;
/** A right answer at the first moment scores the most, one at the last moment the least; a wrong one nothing. Knowing counts for more than speed. */
export const QUIZ_POINTS = { most: 1000, least: 800 } as const;
/** The last question scores this many times over, so the night stays open to the end. */
export const QUIZ_LAST_TIMES = 2;
/** Words with meanings a variety needs before rooms are offered in it, so a night does not keep asking the same few. */
export const QUIZ_MIN_WORDS = 40;

/** Players a host's room seats: the most, for a member, or the free number. */
export function quizPlayerSeats(member: boolean): number {
  return member ? QUIZ_SEATS_PLUS : QUIZ_SEATS_FREE;
}

/** What a right answer scores after `elapsed` of a `window`-long question: from QUIZ_POINTS.most down to its least. */
export function quizPoints(elapsed: number, window: number = QUIZ_QUESTION_MS): number {
  if (!(window > 0)) return QUIZ_POINTS.least;
  const late = Math.min(1, Math.max(0, elapsed / window));
  return Math.round(QUIZ_POINTS.most - (QUIZ_POINTS.most - QUIZ_POINTS.least) * late);
}

/**
 * What a question asks:
 *   meaning — a Kurdish word, and four meanings to pick from
 *   word    — a meaning, and four Kurdish words
 *   odd     — four Kurdish words, one of another sort than the rest
 *   proverb — a proverb with a word missing, and four words to finish it
 */
export const QUIZ_KINDS = ['meaning', 'word', 'odd', 'proverb'] as const;
export type QuizKind = (typeof QUIZ_KINDS)[number];

/** One question with its answer, as the server keeps it. */
export interface QuizQuestion {
  /** absent reads as 'meaning' */
  kind?: QuizKind;
  /** the Kurdish asked about: the right option's word, or the whole proverb */
  ku: string;
  /** each option's Kurdish; absent where only meanings were dealt */
  words?: string[];
  /** each option's meaning; empty for a proverb, whose options are words as they stand in other proverbs */
  options: Array<Partial<Meanings>>;
  /** the right option's place, 0 to 3 */
  answer: number;
  /** a proverb's text round its missing word, and what the whole of it says */
  line?: { before: string; after: string; meaning: Partial<Meanings> };
}

/** A question as a viewer sees it; whatever would give the answer away is null until it closes. */
export interface QuizQuestionView {
  kind: QuizKind;
  /** the word whose meaning is asked for, and once closed the right word or the whole proverb */
  ku: string | null;
  /** the meaning whose word is asked for, and once closed the right word's or the proverb's */
  meaning: Partial<Meanings> | null;
  /** the proverb round its missing word */
  line: { before: string; after: string } | null;
  /** the options in Kurdish */
  words: string[] | null;
  /** the options' meanings */
  options: Array<Partial<Meanings>> | null;
}

export interface QuizSettings {
  dialect: GameDialect;
  questions: QuizQuestionCount;
  /** dealt on the server at the start; never stored with the lobby or put in a view */
  deck?: QuizQuestion[];
}

/**
 * A player's answer, the option they chose; or being done with what is up. A player is done with an answer they have read,
 * a presenter also closes a question. It names what it is done with, so one sent late never passes over the next question.
 */
export type QuizMove = { choice: number } | { done: 'question' | 'reveal'; index: number };

/** What the player is told when their answer is taken; whether it was right waits for the question to close. */
export interface QuizOutcome {
  /** null for being done */
  choice: number | null;
}

interface QuizAnswer {
  choice: number;
  /** when it came, on the server's clock */
  at: number;
}

export type QuizPhase = 'question' | 'reveal' | 'done';

export interface QuizState {
  questions: QuizQuestion[];
  /** the host's seat, who presents and never answers; null if the room was started without one */
  host: number | null;
  /** the seats that answer, in seat order */
  players: number[];
  gone: number[];
  index: number;
  phase: QuizPhase;
  /** when the present question opened */
  opensAt: number;
  /** when the present question closes, or the reveal ends */
  endsAt: number;
  /** the present question's answers, by seat */
  answers: Record<string, QuizAnswer>;
  /** seats passed over on the present question while away, so the others need not wait for them */
  passed: number[];
  /** seats ready for the next question while the answer is up; a night saved before there were any has none */
  ready?: number[];
  scores: Record<string, number>;
  /** right answers so far, by seat */
  right: Record<string, number>;
  /** what each seat scored on the question that closed last */
  gained: Record<string, number>;
  /** the night was played to its last question */
  complete: boolean;
}

/** One player's line in the standings. */
export interface QuizStanding {
  seat: number;
  score: number;
  right: number;
  /** what they scored on the question that closed last; null before any closed */
  gained: number | null;
  gone: boolean;
}

/** What one viewer sees of the night. */
export interface QuizBoard {
  /** the host presents, a player answers, anyone else only watches */
  role: 'host' | 'player' | 'watcher';
  phase: QuizPhase;
  /** the present question's number from 0, and how many there are */
  index: number;
  total: number;
  opensAt: string;
  endsAt: string;
  /** the present question; null once the night is over */
  question: QuizQuestionView | null;
  /** how many times over the present question scores */
  times: number;
  /** the right option once the question has closed */
  answer: number | null;
  /** how many chose each option, once the question has closed */
  tally: number[] | null;
  /** how many have answered the open question, of how many still answer */
  answered: number;
  players: number;
  /** while the answer is up, how many are ready for the next question, of how many, and whether the viewer is */
  ready: { done: number; of: number; mine: boolean } | null;
  /** a player's own answer to the present question, and once it closed what it scored */
  mine: { choice: number | null; points: number | null } | null;
  /** every player, best first */
  standings: QuizStanding[];
}

export type QuizRefusal = 'closed' | 'not-playing' | 'answered' | 'bad-choice';

const key = (seat: number): string => String(seat);

/** The seats the open question still waits on. */
function waiting(state: QuizState): number[] {
  if (state.phase !== 'question') return [];
  return state.players.filter((s) => !state.gone.includes(s) && !state.passed.includes(s) && state.answers[key(s)] === undefined);
}

/** The seats a reveal is up for: every player there, but not one passed over on the question. */
function readers(state: QuizState): number[] {
  return state.players.filter((s) => !state.gone.includes(s) && !state.passed.includes(s));
}

/** How many times over a question scores: the last of a night counts double. */
function timesOf(state: QuizState): number {
  return state.questions.length > 1 && state.index === state.questions.length - 1 ? QUIZ_LAST_TIMES : 1;
}

/** What a viewer sees of a question, before and after it closes. */
function questionView(q: QuizQuestion, closed: boolean): QuizQuestionView {
  const kind = q.kind ?? 'meaning';
  const inKurdish = kind !== 'meaning';
  const right = q.options[q.answer] ?? null;
  return {
    kind,
    ku: closed || kind === 'meaning' ? q.ku : null,
    meaning: kind === 'proverb' ? (closed ? (q.line?.meaning ?? null) : null) : closed || kind === 'word' ? right : null,
    line: q.line ? { before: q.line.before, after: q.line.after } : null,
    words: closed || inKurdish ? (q.words ?? null) : null,
    options: q.options.length > 0 && (closed || !inKurdish) ? q.options : null,
  };
}

/** The question closes: each answer is scored and the right one shown until `now + QUIZ_REVEAL_MS`. */
function close(state: QuizState, now: number): QuizState {
  const q = state.questions[state.index]!;
  const window = Math.max(1, state.endsAt - state.opensAt);
  const times = timesOf(state);
  const scores = { ...state.scores };
  const right = { ...state.right };
  const gained: Record<string, number> = {};
  for (const seat of state.players) {
    const a = state.answers[key(seat)];
    const points = a && a.choice === q.answer ? times * quizPoints(a.at - state.opensAt, window) : 0;
    gained[key(seat)] = points;
    scores[key(seat)] = (scores[key(seat)] ?? 0) + points;
    if (points > 0) right[key(seat)] = (right[key(seat)] ?? 0) + 1;
  }
  return { ...state, phase: 'reveal', endsAt: now + QUIZ_REVEAL_MS, ready: [], scores, right, gained };
}

/** After a reveal: the next question, or the end after the last. */
function next(state: QuizState, now: number): QuizState {
  const index = state.index + 1;
  if (index >= state.questions.length) return { ...state, phase: 'done', complete: true };
  return { ...state, index, phase: 'question', opensAt: now, endsAt: now + QUIZ_QUESTION_MS, answers: {}, passed: [] };
}

/** The next question once every reader is ready for it, and soon once half of them are. */
function nextIfReady(state: QuizState, now: number): QuizState {
  const ready = state.ready ?? [];
  const up = readers(state);
  const done = up.filter((s) => ready.includes(s)).length;
  if (done === up.length) return next(state, now);
  return done * 2 >= up.length ? { ...state, endsAt: Math.min(state.endsAt, now + QUIZ_HURRY_MS) } : state;
}

/** Closes the open question once nobody is left to answer it. */
function closeIfAllIn(state: QuizState, now: number): QuizState {
  return state.phase === 'question' && waiting(state).length === 0 ? close(state, now) : state;
}

function standings(state: QuizState): QuizStanding[] {
  const anyClosed = state.phase !== 'question' || state.index > 0;
  return state.players
    .map((seat) => ({
      seat,
      score: state.scores[key(seat)] ?? 0,
      right: state.right[key(seat)] ?? 0,
      gained: anyClosed ? (state.gained[key(seat)] ?? 0) : null,
      gone: state.gone.includes(seat),
    }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat);
}

export const quizRules: GameRules<QuizState, QuizMove, QuizSettings, QuizBoard, QuizOutcome> = {
  init(settings: QuizSettings, seats: readonly RulesSeat[], start: RulesStart): QuizState {
    const questions = settings.deck ?? [];
    const host = seats.find((s) => s.host)?.seat ?? null;
    const players = seats.filter((s) => s.bot === null && s.seat !== host).map((s) => s.seat);
    const zero = Object.fromEntries(players.map((s) => [key(s), 0]));
    const state: QuizState = {
      questions,
      host,
      players,
      gone: [],
      index: 0,
      phase: 'question',
      opensAt: start.now,
      endsAt: start.now + QUIZ_QUESTION_MS,
      answers: {},
      passed: [],
      scores: { ...zero },
      right: { ...zero },
      gained: {},
      complete: false,
    };
    // A night with nothing to ask or nobody to answer is over before it starts, and counts for nothing.
    return questions.length === 0 || players.length === 0 ? { ...state, phase: 'done' } : state;
  },

  apply(state, seat, move, now): ApplyResult<QuizState, QuizOutcome> {
    const refuse = (reason: QuizRefusal) => ({ ok: false as const, reason });
    if ('done' in move) {
      const on = (to: QuizState): ApplyResult<QuizState, QuizOutcome> => ({ ok: true, state: to, outcome: { choice: null } });
      // Somebody else brought the next thing up first: there is nothing left to do.
      if (state.phase !== move.done || state.index !== move.index) return on(state);
      if (seat === state.host) return on(state.phase === 'question' ? close(state, now) : next(state, now));
      if (!state.players.includes(seat) || state.gone.includes(seat)) return refuse('not-playing');
      const ready = state.ready ?? [];
      if (state.phase !== 'reveal' || ready.includes(seat)) return on(state);
      return on(nextIfReady({ ...state, passed: state.passed.filter((s) => s !== seat), ready: [...ready, seat] }, now));
    }
    if (state.phase !== 'question' || now < state.opensAt || now >= state.endsAt) return refuse('closed');
    if (!state.players.includes(seat) || state.gone.includes(seat)) return refuse('not-playing');
    // One passed over while away may still answer if they come back before the question closes.
    if (state.answers[key(seat)] !== undefined) return refuse('answered');
    if (!Number.isInteger(move.choice) || move.choice < 0 || move.choice >= QUIZ_OPTIONS) return refuse('bad-choice');
    const answered = { ...state, answers: { ...state.answers, [key(seat)]: { choice: move.choice, at: now } } };
    return { ok: true, state: closeIfAllIn(answered, now), outcome: { choice: move.choice } };
  },

  waitingFor: waiting,

  // Every player may send an answer at any time, so one passed over while away is still heard and a late one is told the
  // question has closed; the presenter brings the next question. `apply` decides.
  mayMove(state, seat) {
    if (seat === state.host) return true;
    return state.players.includes(seat) && !state.gone.includes(seat);
  },

  dueAt(state) {
    return state.phase === 'done' ? null : state.endsAt;
  },

  timeout(state, seats, now) {
    if (state.phase === 'reveal') return now >= state.endsAt ? next(state, now) : state;
    if (state.phase !== 'question') return state;
    if (now >= state.endsAt) return close(state, now);
    // Away players are passed over on this question, so the rest need not wait out its clock for them.
    const passed = [...state.passed, ...seats.filter((s) => state.players.includes(s) && !state.passed.includes(s) && state.answers[key(s)] === undefined)];
    return closeIfAllIn({ ...state, passed }, now);
  },

  drop(state, seat, now) {
    // The host leaving does not stop a night: the questions run on their own clock.
    if (!state.players.includes(seat) || state.gone.includes(seat)) return state;
    const dropped = { ...state, gone: [...state.gone, seat] };
    if (dropped.players.every((s) => dropped.gone.includes(s))) return { ...dropped, phase: 'done' };
    return dropped.phase === 'reveal' ? nextIfReady(dropped, now) : closeIfAllIn(dropped, now);
  },

  end(state) {
    return state.phase === 'done' ? state : { ...state, phase: 'done' };
  },

  finished(state) {
    return state.phase === 'done';
  },

  counted(state) {
    return state.complete;
  },

  viewFor(state, seat): QuizBoard {
    const role = seat !== null && seat === state.host ? 'host' : seat !== null && state.players.includes(seat) ? 'player' : 'watcher';
    const q = state.phase === 'done' ? null : state.questions[state.index];
    const closed = state.phase === 'reveal';
    const tally = closed ? Array.from({ length: QUIZ_OPTIONS }, (_, i) => Object.values(state.answers).filter((a) => a.choice === i).length) : null;
    const own = role === 'player' && seat !== null ? state.answers[key(seat)] : undefined;
    const still = state.players.filter((s) => !state.gone.includes(s));
    const ready = state.ready ?? [];
    return {
      role,
      phase: state.phase,
      index: state.index,
      total: state.questions.length,
      opensAt: new Date(state.opensAt).toISOString(),
      endsAt: new Date(state.endsAt).toISOString(),
      question: q ? questionView(q, closed) : null,
      times: timesOf(state),
      answer: closed && q ? q.answer : null,
      tally,
      answered: still.filter((s) => state.answers[key(s)] !== undefined).length,
      players: still.length,
      ready: closed ? { done: readers(state).filter((s) => ready.includes(s)).length, of: readers(state).length, mine: seat !== null && ready.includes(seat) } : null,
      mine:
        role === 'player' && seat !== null
          ? { choice: own?.choice ?? null, points: closed || state.phase === 'done' ? (state.gained[key(seat)] ?? 0) : null }
          : null,
      standings: standings(state),
    };
  },

  places(state): readonly Placed[] {
    const sorted = standings(state);
    return sorted.map((s) => ({ seat: s.seat, score: s.score, place: 1 + sorted.filter((o) => o.score > s.score).length }));
  },
};

/**
 * Meanings as one reader sees them side by side: all in the reader's language where every one has it, else all in
 * English, so one in another language never stands out as the answer or as plainly wrong.
 */
export function quizOptionTexts(options: ReadonlyArray<Partial<Meanings>>, locale: string): string[] {
  const own = options.map((o) => (o as Record<string, string | undefined>)[locale]?.trim() ?? '');
  if (own.every((text) => text !== '')) return own;
  return options.map((o) => o.en?.trim() ?? '');
}

/** One option as it is drawn: the side a player picks by, and once the question closes its other side. */
export interface QuizOptionText {
  text: string;
  /** the text is Kurdish of the room's variety, rather than the reader's language */
  kurdish: boolean;
  other: string | null;
}

/** A question's options for one reader. */
export function quizOptions(q: QuizQuestionView, locale: string): QuizOptionText[] {
  const meanings = q.options ? quizOptionTexts(q.options, locale) : null;
  if (q.kind === 'meaning') return (meanings ?? []).map((text, i) => ({ text, kurdish: false, other: q.words?.[i] ?? null }));
  return (q.words ?? []).map((text, i) => ({ text, kurdish: true, other: meanings?.[i] || null }));
}
