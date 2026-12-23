/**
 * Şeva Pirsan, the quiz night: a host opens a room and presents, showing each question with its countdown and the
 * scores, while the players answer on their own phones from four options. A right answer scores more the sooner it
 * comes, and the night ends on a podium. Pure rules (multi/rules.ts); the questions are dealt on the server at the start
 * from approved Kurdish only (`quizDeck`, api/src/mp/games/quiz.ts), so nothing unreviewed reaches a room.
 *
 * Hidden: the right option until a question closes, and every other player's answer to it. A host who presents never
 * answers; one who plays along is a player like the rest, and no one presents. How many players a room seats is decided
 * on the server from the host's membership when it is opened.
 */
import { isOwnMeaning, repeatsWord } from '../../word-meaning.js';
import { meaningIn, type Meanings } from '../content.js';
import type { GameDialect } from '../dialect.js';
import { seededUnit } from '../last-letter/rules.js';
import type { ApplyResult, GameRules, Placed, RulesSeat, RulesStart } from '../multi/rules.js';
import { seededOrder } from '../multi/order.js';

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
/** How long a question is open for answers. */
export const QUIZ_QUESTION_MS = 20_000;
/** How long the right answer and the scores stay up before the next question. */
export const QUIZ_REVEAL_MS = 6_000;
/** Every question offers this many meanings, one of them right. */
export const QUIZ_OPTIONS = 4;
/** A right answer at the first moment scores the most, one at the last moment the least; a wrong one nothing. */
export const QUIZ_POINTS = { most: 1000, least: 500 } as const;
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

/** One question: a Kurdish word and four meanings, one its own. */
export interface QuizQuestion {
  ku: string;
  options: Array<Partial<Meanings>>;
  /** the right option's place, 0 to 3 */
  answer: number;
}

export interface QuizSettings {
  dialect: GameDialect;
  questions: QuizQuestionCount;
  /** dealt on the server at the start; never stored with the lobby or put in a view */
  deck?: QuizQuestion[];
}

/** A player's answer: the option they chose. */
export interface QuizMove {
  choice: number;
}

/** What the player is told when their answer is taken; whether it was right waits for the question to close. */
export interface QuizOutcome {
  choice: number;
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
  question: { ku: string; options: Array<Partial<Meanings>> } | null;
  /** the right option once the question has closed */
  answer: number | null;
  /** how many chose each option, once the question has closed */
  tally: number[] | null;
  /** how many have answered the open question, of how many still answer */
  answered: number;
  players: number;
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

/** The question closes: each answer is scored and the right one shown until `now + QUIZ_REVEAL_MS`. */
function close(state: QuizState, now: number): QuizState {
  const q = state.questions[state.index]!;
  const window = Math.max(1, state.endsAt - state.opensAt);
  const scores = { ...state.scores };
  const right = { ...state.right };
  const gained: Record<string, number> = {};
  for (const seat of state.players) {
    const a = state.answers[key(seat)];
    const points = a && a.choice === q.answer ? quizPoints(a.at - state.opensAt, window) : 0;
    gained[key(seat)] = points;
    scores[key(seat)] = (scores[key(seat)] ?? 0) + points;
    if (points > 0) right[key(seat)] = (right[key(seat)] ?? 0) + 1;
  }
  return { ...state, phase: 'reveal', endsAt: now + QUIZ_REVEAL_MS, scores, right, gained };
}

/** After a reveal: the next question, or the end after the last. */
function next(state: QuizState, now: number): QuizState {
  const index = state.index + 1;
  if (index >= state.questions.length) return { ...state, phase: 'done', complete: true };
  return { ...state, index, phase: 'question', opensAt: now, endsAt: now + QUIZ_QUESTION_MS, answers: {}, passed: [] };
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
  // question has closed; `apply` decides.
  mayMove(state, seat) {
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
    return closeIfAllIn(dropped, now);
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
    return {
      role,
      phase: state.phase,
      index: state.index,
      total: state.questions.length,
      opensAt: new Date(state.opensAt).toISOString(),
      endsAt: new Date(state.endsAt).toISOString(),
      question: q ? { ku: q.ku, options: q.options } : null,
      answer: closed && q ? q.answer : null,
      tally,
      answered: still.filter((s) => state.answers[key(s)] !== undefined).length,
      players: still.length,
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

// ---------------------------------------------------------------------------
// the deck

/** An approved word with its meanings, as the server reads published lessons, story glossaries and word cards. */
export interface QuizWord {
  key: string;
  ku: string;
  meanings: Partial<Meanings>;
  /** what sort of thing it names where a source says (a word card's category), so its wrong options can be the same sort */
  kind?: string | null;
}

/** A word's sort for drawing its wrong options: its source's category, else whether its meaning is a verb's. */
function sortOf(w: QuizWord): { kind: string | null; verb: boolean } {
  return { kind: w.kind ?? null, verb: /^to\s/iu.test((w.meanings.en ?? '').trim()) };
}

/** Every language a meaning is given in. */
function localesOf(m: Partial<Meanings>): string[] {
  return Object.entries(m)
    .filter(([, text]) => typeof text === 'string' && text.trim() !== '')
    .map(([locale]) => locale);
}

/**
 * The four options of a question as one reader sees them: all in the reader's language where every option has it, else
 * all in English, so one option in another language never stands out as the answer or as plainly wrong.
 */
export function quizOptionTexts(options: ReadonlyArray<Partial<Meanings>>, locale: string): string[] {
  const own = options.map((o) => (o as Record<string, string | undefined>)[locale]?.trim() ?? '');
  if (own.every((text) => text !== '')) return own;
  return options.map((o) => o.en?.trim() ?? '');
}

/** A meaning as two are told apart: its English, without case or closing punctuation. */
function meaningKey(m: Partial<Meanings>): string {
  return (m.en ?? '').trim().toLowerCase().replace(/[\s.!?…]+$/u, '');
}

/** Whether a word can be asked or offered: it has Kurdish and an English meaning to tell it apart by. */
export function quizWordUsable(w: QuizWord): boolean {
  return w.ku.trim() !== '' && meaningKey(w.meanings) !== '';
}

/** Whether a word asks something of every reader: its meaning is not the word itself in any of their languages. */
function asksSomething(w: QuizWord, locales: readonly string[]): boolean {
  return !isOwnMeaning(w.ku, w.meanings) && locales.every((l) => !repeatsWord(w.ku, meaningIn(w.meanings, l) ?? ''));
}

/** Two meanings a reader could not tell apart in some language both give. */
function clash(a: Partial<Meanings>, b: Partial<Meanings>): boolean {
  for (const [locale, text] of Object.entries(a)) {
    const other = (b as Record<string, string | undefined>)[locale];
    if (typeof text === 'string' && typeof other === 'string' && text.trim() !== '' && text.trim().toLowerCase() === other.trim().toLowerCase()) return true;
  }
  return false;
}

/**
 * How well a word stands as a wrong option for a target, best first: the same category, then the same part of speech
 * (verb or not), then anything; within each, one given in every language the target is, so the four options can be
 * read in one language.
 */
function decoyRank(target: QuizWord, pick: QuizWord, targetLocales: readonly string[]): number {
  const a = sortOf(target);
  const b = sortOf(pick);
  const sort = a.kind !== null && a.kind === b.kind ? 0 : a.verb === b.verb ? 1 : 2;
  const pickLocales = new Set(localesOf(pick.meanings));
  return sort * 2 + (targetLocales.every((l) => pickLocales.has(l)) ? 0 : 1);
}

/**
 * `count` questions drawn with the seed from approved words (pure, for tests): each a different word, with three
 * meanings of other words that read differently from its own in every language they share, of the same sort as the
 * word where there are enough (`decoyRank`), the right one at a drawn place. `seenAt` says when the room last met a
 * word (by key, in ms): words nobody met come first, then those met longest ago. `locales` are the languages the room
 * reads in, so no question gives its answer away in any of them. Null when the words cannot make that many.
 */
export function quizDeck(
  words: readonly QuizWord[],
  count: number,
  seed: string,
  seenAt: ReadonlyMap<string, number> = new Map(),
  locales: readonly string[] = ['en'],
): QuizQuestion[] | null {
  const usable = words.filter((w) => quizWordUsable(w) && asksSomething(w, locales));
  if (usable.length < QUIZ_OPTIONS) return null;
  const deck: QuizQuestion[] = [];
  const asked = new Set<string>();
  // a stable sort keeps the seed's order among the words nobody met, and among words met at the same moment
  const order = seededOrder(seed, 'quiz-words', usable).sort((a, b) => (seenAt.get(a.key) ?? -Infinity) - (seenAt.get(b.key) ?? -Infinity));
  for (const target of order) {
    if (deck.length >= count) break;
    const own = meaningKey(target.meanings);
    if (asked.has(own)) continue;
    const targetLocales = localesOf(target.meanings);
    const ranked = seededOrder(seed, `decoys:${deck.length}`, usable)
      .map((pick) => ({ pick, rank: decoyRank(target, pick, targetLocales) }))
      .sort((x, y) => x.rank - y.rank)
      .map((r) => r.pick);
    const decoys: Array<Partial<Meanings>> = [];
    for (const pick of ranked) {
      if (decoys.length >= QUIZ_OPTIONS - 1) break;
      const m = pick.meanings;
      if (pick.ku === target.ku || meaningKey(m) === own || clash(m, target.meanings)) continue;
      if (decoys.some((d) => meaningKey(d) === meaningKey(m) || clash(d, m))) continue;
      decoys.push(m);
    }
    if (decoys.length < QUIZ_OPTIONS - 1) continue;
    const answer = Math.min(QUIZ_OPTIONS - 1, Math.floor(seededUnit(seed, `answer:${deck.length}`) * QUIZ_OPTIONS));
    const options = [...decoys];
    options.splice(answer, 0, target.meanings);
    asked.add(own);
    deck.push({ ku: target.ku, options, answer });
  }
  return deck.length >= count ? deck : null;
}
