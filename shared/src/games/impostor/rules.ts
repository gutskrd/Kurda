/**
 * Impostor: everyone is dealt the same Kurdish word except one secret impostor, whose card shows only its category. Over
 * two rounds each player gives one short Kurdish clue that must not say the word, then everyone votes for the impostor. A
 * caught impostor gets one guess at the word from four options. The reveal shows the word, its meaning and every clue.
 * Pure rules (multi/rules.ts); the card and the decoys are dealt on the server from approved word cards of the lobby's
 * variety and difficulty (api/src/mp/games/impostor.ts), and the free-text gate decides whether a clue may be shown.
 *
 * Hidden: the word, its meaning and the options from the impostor until caught (the options then, the word at the
 * reveal); who the impostor is from everyone but them until caught or revealed; how anyone voted until the reveal. A clue
 * saying the word is refused for everyone but the impostor, since a refusal would tell them the word; their clue shows as
 * written and gives them away. The impostor never speaks first, having nothing to build on. A voter may say they cannot
 * tell (`IMPOSTOR_UNSURE_VOTE`): it counts for nobody but still counts as voted. The reveal says why an impostor escaped
 * (`impostorEscape`).
 */
import { sameClue, saysBanned, textSlip, type TextLimits, type TextSlip } from '../clues.js';
import type { Meanings } from '../content.js';
import { foldForDialect, type GameDialect } from '../dialect.js';
import type { GameDifficulty } from '../solo.js';
import { seededUnit } from '../last-letter/rules.js';
import type { ApplyResult, GameRules, Placed, RulesSeat, RulesStart } from '../multi/rules.js';
import { seededOrder } from '../multi/order.js';

export const IMPOSTOR_MIN_PLAYERS = 3;
export const IMPOSTOR_MAX_PLAYERS = 8;
/** Each player gives this many clues: one a round. */
export const IMPOSTOR_CLUE_ROUNDS = 2;
/** The time a host may give for a clue, from quick to unhurried. */
export const IMPOSTOR_CLUE_SECONDS = [20, 30, 45, 60] as const;
export type ImpostorClueSeconds = (typeof IMPOSTOR_CLUE_SECONDS)[number];
export const IMPOSTOR_DEFAULT_CLUE_SECONDS: ImpostorClueSeconds = 30;
/** The first speaker reads their card first, so their turn is this much longer. */
export const IMPOSTOR_FIRST_TURN_EXTRA_MS = 8_000;
export const IMPOSTOR_VOTE_MS = 45_000;
export const IMPOSTOR_GUESS_MS = 25_000;
/** The caught impostor's choice: the word among this many options. */
export const IMPOSTOR_GUESS_OPTIONS = 4;
/** One clue: a word or a few, never an explaining sentence. */
export const IMPOSTOR_CLUE_LIMITS: TextLimits = { maxChars: 40, maxWords: 4 };
/**
 * The fewest cards a category needs at a difficulty before its words are dealt. The caught impostor picks the word among
 * others of its category, so a small one nearly gives it away; with eight, three others can always be found that are not
 * the word give or take an ending or a synonym.
 */
export const IMPOSTOR_CATEGORY_MIN = 8;
/** The vote of someone who cannot tell, counting for nobody; seats start at 1, so 0 is never a player. */
export const IMPOSTOR_UNSURE_VOTE = 0;

/**
 * Points: a vote for the impostor; the impostor not caught; caught but naming the word; the table catching them. A
 * caught impostor who names the word keeps a consolation, and the table that caught them is still paid for it, so a
 * caught impostor never places above the players who found them.
 */
export const IMPOSTOR_POINTS = { rightVote: 1, escaped: 3, guessedWord: 2, caught: 2 } as const;

/**
 * Where a vote whose top is shared lands: on the impostor when exactly one impostor is among the seats sharing it, since
 * the table did find them, and on nobody otherwise. A tie among innocent players still lets the impostor slip away.
 */
export function impostorTieLands(tied: readonly number[], impostors: readonly number[]): number | null {
  const found = tied.filter((seat) => impostors.includes(seat));
  return found.length === 1 ? found[0]! : null;
}

/** The card everyone but the impostor is dealt, from an approved word card. */
export interface ImpostorCard {
  word: string;
  meanings: Meanings;
  /** other forms of the word a clue may not say either */
  forms: string[];
  /** what the impostor is told instead: the category in Kurdish with its meaning */
  hint: { ku: string; meanings: Meanings };
}

/** What the server deals before the start: the card, and the other words the guess is chosen from. */
export interface ImpostorDeal {
  card: ImpostorCard;
  /** IMPOSTOR_GUESS_OPTIONS − 1 other approved words, of the same category where it has enough */
  decoys: string[];
}

export interface ImpostorSettings {
  dialect: GameDialect;
  difficulty: GameDifficulty;
  clueSeconds: ImpostorClueSeconds;
  /** the category slug the word is drawn from; null or absent for any */
  category?: string | null;
  /** dealt on the server at the start; never stored with the lobby or put in a view */
  deal?: ImpostorDeal;
}

/** `skip` gives the turn on without a clue. */
export type ImpostorMove = { kind: 'clue'; text: string } | { kind: 'skip' } | { kind: 'vote'; seat: number } | { kind: 'guess'; option: number };

/** Why a move was refused: a clue's slip, or a vote or guess that is not open. */
export type ImpostorRefusal = TextSlip | 'says-word' | 'repeat' | 'not-your-turn' | 'not-now' | 'bad-vote' | 'bad-option' | 'finished';

/** What the mover is told. */
export type ImpostorOutcome = { kind: 'clue' } | { kind: 'skip' } | { kind: 'vote'; seat: number } | { kind: 'guess'; right: boolean };

export type ImpostorPhase = 'clues' | 'vote' | 'guess' | 'reveal';

export type ImpostorEnd = 'escaped' | 'caught' | 'guessed' | 'impostor-left' | 'too-few' | 'abandoned';

/** Why an impostor got away: a shared top of the vote, the vote landing on someone else, or nobody named. */
export type ImpostorEscape = 'tie' | 'wrong-out' | 'no-votes';

interface SeatState {
  seat: number;
  left: boolean;
}

interface Clue {
  round: number;
  seat: number;
  /** null when the turn passed without one (skipped, time ran out, or the player was away or left) */
  text: string | null;
}

export interface ImpostorState {
  dialect: GameDialect;
  clueMs: number;
  card: ImpostorCard;
  /** the guess's options, shuffled, the word among them */
  options: string[];
  impostor: number;
  seats: SeatState[];
  /** who speaks when, the same in both rounds */
  order: number[];
  phase: ImpostorPhase;
  turn: { seat: number; round: number; n: number; startedAt: number; endsAt: number } | null;
  clues: Clue[];
  /** each vote: a seat, IMPOSTOR_UNSURE_VOTE for "not sure", or null when a seat's time ran out */
  votes: Array<{ seat: number; for: number | null }>;
  voting: { startedAt: number; endsAt: number } | null;
  /** the seat the table voted out (most votes, alone at the top), once counted */
  accused: { seat: number; votes: number; tied?: true } | null;
  guessing: { startedAt: number; endsAt: number } | null;
  /** the option the impostor chose, or null for none */
  guessed: number | null;
  finishedAt: number | null;
  endedBy: ImpostorEnd | null;
}

/** The card as the viewer holds it: the word, or that they are the impostor. */
export type ImpostorHand = { role: 'player'; word: string; meanings: Meanings } | { role: 'impostor' };

export interface ImpostorBoard {
  dialect: GameDialect;
  phase: ImpostorPhase;
  rounds: number;
  /** the category, which everyone is shown */
  hint: { ku: string; meanings: Meanings };
  /** the viewer's own card; null for someone not playing */
  hand: ImpostorHand | null;
  order: number[];
  turn: { seat: number; round: number; n: number; startedAt: string; endsAt: string } | null;
  clues: Clue[];
  /** while voting: who has voted (never for whom) and the viewer's own vote (IMPOSTOR_UNSURE_VOTE for "not sure") */
  vote: { startedAt: string; endsAt: string; voted: number[]; mine: number | null } | null;
  /** the seat the vote landed on, once counted; if it was the impostor, they are caught */
  accused: { seat: number; votes: number; tied?: true } | null;
  /** the caught impostor's guess options, which the whole table watches */
  guess: { seat: number; startedAt: string; endsAt: string; options: string[] } | null;
  /** everything, once the game is over */
  reveal: {
    impostor: number;
    word: string;
    meanings: Meanings;
    caught: boolean;
    guessed: string | null;
    guessedRight: boolean;
    /** each seat's vote: a seat, IMPOSTOR_UNSURE_VOTE for "not sure", or null when its time ran out */
    votes: Array<{ seat: number; for: number | null }>;
    /** why the impostor got away; null when they did not */
    escape: ImpostorEscape | null;
  } | null;
  seats: Array<{ seat: number; left: boolean; score: number | null }>;
  /** the viewer's clue is awaited now */
  yourTurn: boolean;
  /** the viewer has a vote to cast now */
  yourVote: boolean;
  /** the viewer is the caught impostor and may guess now */
  yourGuess: boolean;
  endedBy: ImpostorEnd | null;
}

function clone(s: ImpostorState): ImpostorState {
  return {
    ...s,
    seats: s.seats.map((x) => ({ ...x })),
    order: [...s.order],
    turn: s.turn ? { ...s.turn } : null,
    clues: s.clues.map((c) => ({ ...c })),
    votes: s.votes.map((v) => ({ ...v })),
    voting: s.voting ? { ...s.voting } : null,
    accused: s.accused ? { ...s.accused } : null,
    guessing: s.guessing ? { ...s.guessing } : null,
  };
}

const present = (s: ImpostorState): SeatState[] => s.seats.filter((x) => !x.left);
const isIn = (s: ImpostorState, seat: number): boolean => s.seats.some((x) => x.seat === seat && !x.left);

function finish(s: ImpostorState, now: number, why: ImpostorEnd): void {
  s.phase = 'reveal';
  s.turn = null;
  s.voting = null;
  s.guessing = null;
  s.finishedAt = now;
  s.endedBy = why;
}

/** The clue turn after `n` (0 before the first), or the vote once every clue is in. */
function nextTurn(s: ImpostorState, now: number, after: number): void {
  const total = s.order.length * IMPOSTOR_CLUE_ROUNDS;
  for (let n = after + 1; n <= total; n++) {
    const seat = s.order[(n - 1) % s.order.length]!;
    const round = Math.floor((n - 1) / s.order.length) + 1;
    if (!isIn(s, seat)) {
      s.clues.push({ round, seat, text: null });
      continue;
    }
    const length = s.clueMs + (n === 1 ? IMPOSTOR_FIRST_TURN_EXTRA_MS : 0);
    s.turn = { seat, round, n, startedAt: now, endsAt: now + length };
    return;
  }
  s.turn = null;
  s.phase = 'vote';
  s.voting = { startedAt: now, endsAt: now + IMPOSTOR_VOTE_MS };
}

/** Seats with a vote still to cast. */
function toVote(s: ImpostorState): number[] {
  return present(s)
    .map((x) => x.seat)
    .filter((seat) => !s.votes.some((v) => v.seat === seat));
}

/** A vote naming a seat: neither one whose time ran out nor "not sure". */
const named = (v: { for: number | null }): v is { for: number } => v.for !== null && v.for !== IMPOSTOR_UNSURE_VOTE;

/** Every vote is in: who the table chose, and what follows. */
function count(s: ImpostorState, now: number): void {
  const tally = new Map<number, number>();
  for (const v of s.votes) if (named(v)) tally.set(v.for, (tally.get(v.for) ?? 0) + 1);
  const ranked = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  const top = ranked[0];
  // Nobody voted: the table could not agree and the impostor slips away.
  if (!top) {
    s.accused = null;
    return finish(s, now, 'escaped');
  }
  // A shared top catches the impostor only when they are among it (`impostorTieLands`).
  if (ranked[1] && ranked[1][1] === top[1]) {
    const lands = impostorTieLands(
      ranked.filter((r) => r[1] === top[1]).map((r) => r[0]),
      [s.impostor],
    );
    if (lands === null) {
      s.accused = null;
      return finish(s, now, 'escaped');
    }
    s.accused = { seat: lands, votes: top[1], tied: true };
  } else s.accused = { seat: top[0], votes: top[1] };
  if (!caught(s)) return finish(s, now, 'escaped');
  if (!isIn(s, s.impostor)) return finish(s, now, 'impostor-left');
  s.voting = null;
  s.phase = 'guess';
  s.guessing = { startedAt: now, endsAt: now + IMPOSTOR_GUESS_MS };
}

/** Whether the impostor was caught: the vote landed on them. */
function caught(s: ImpostorState): boolean {
  return s.accused?.seat === s.impostor;
}

function guessedRight(s: ImpostorState): boolean {
  return s.guessed !== null && s.options[s.guessed] === s.card.word;
}

/** Why the impostor got away, for the reveal; null for any other end. */
export function impostorEscape(s: Pick<ImpostorState, 'endedBy' | 'accused' | 'votes' | 'impostor'>): ImpostorEscape | null {
  if (s.endedBy !== 'escaped') return null;
  if (s.accused && s.accused.seat !== s.impostor) return 'wrong-out';
  return s.votes.some(named) ? 'tie' : 'no-votes';
}

/** How the end reads for one player: as the table, the impostor caught or gone; as the impostor, away or caught. */
export type ImpostorVerdict = 'caught' | 'escaped' | 'fooled' | 'caught-you';
/** Whether each verdict is the player's win. */
export const IMPOSTOR_VERDICT_WON: Record<ImpostorVerdict, boolean> = { caught: true, escaped: false, fooled: true, 'caught-you': false };

/** The viewer's own verdict; null for someone not at the table or a game that ended for another reason. */
export function impostorVerdict(board: { endedBy: ImpostorEnd | null; reveal: { impostor: number } | null }, seat: number | null): ImpostorVerdict | null {
  if (seat === null || !board.reveal) return null;
  const mine = board.reveal.impostor === seat;
  if (board.endedBy === 'escaped') return mine ? 'fooled' : 'escaped';
  if (board.endedBy === 'caught' || board.endedBy === 'guessed') return mine ? 'caught-you' : 'caught';
  return null;
}

/** The speaking order with a word holder first: the drawn order rotated, so who follows whom stays as drawn. */
export function impostorFirstSpeaker(order: readonly number[], impostors: readonly number[]): number[] {
  const at = order.findIndex((seat) => !impostors.includes(seat));
  return at <= 0 ? [...order] : [...order.slice(at), ...order.slice(0, at)];
}

/** A word's English meanings one by one: lower case, without an article or "to", any bracketed qualifier kept apart ("uncle (father’s brother)"). */
function meaningParts(en: string | undefined): Array<{ key: string; qualifier: string }> {
  const brackets: string[] = [];
  const plain = (en ?? '').toLowerCase().replace(/\([^)]*\)/g, (b) => `\u0000${brackets.push(b.slice(1, -1).trim()) - 1}\u0000`);
  return plain
    .split(/[/,;]| or /)
    .map((part) => {
      const qualifier = [...part.matchAll(/\u0000(\d+)\u0000/g)].map((m) => brackets[Number(m[1])]).join(' ');
      const key = part
        .replace(/\u0000\d+\u0000/g, ' ')
        .replace(/[.!?"“”‘’']/g, ' ')
        .trim()
        .replace(/^(a|an|the|to)\s+/, '')
        .replace(/\s+/g, ' ')
        .trim();
      return { key, qualifier };
    })
    .filter((part) => part.key !== '');
}

/** Whether two meanings share one: the same word, unless both bracket different senses of it. */
function sameMeaning(a: string | undefined, b: string | undefined): boolean {
  const theirs = meaningParts(b);
  return meaningParts(a).some((x) => theirs.some((y) => x.key === y.key && (x.qualifier === '' || y.qualifier === '' || x.qualifier === y.qualifier)));
}

/**
 * Whether two cards are too close for one round: the same word give or take an ending of up to three letters (bizin and
 * bizinek, مێشک and مێشکی), or the same thing under another name (jîr and zîrek both mean "clever"). Such a pair would hand
 * the caught impostor the word among the options, or give the odd one out no different word. Two senses of one English
 * word told apart in brackets (the paternal and maternal uncle) are different things.
 */
export function impostorTooClose(
  a: { word: string; meanings?: { en?: string } },
  b: { word: string; meanings?: { en?: string } },
  dialect: GameDialect,
): boolean {
  const ka = foldForDialect(a.word, dialect, true);
  const kb = foldForDialect(b.word, dialect, true);
  if (ka === kb) return true;
  const [short, long] = ka.length <= kb.length ? [ka, kb] : [kb, ka];
  // A two-letter word begins too many others (ba, the wind; bahoz, the storm) to be read as their stem.
  if (short.length >= 3 && long.startsWith(short) && long.length - short.length <= 3) return true;
  return sameMeaning(a.meanings?.en, b.meanings?.en);
}

/** Each seat's points once the game is over (see IMPOSTOR_POINTS). */
export function impostorScores(s: ImpostorState): Map<number, number> {
  const scores = new Map(s.seats.map((x) => [x.seat, 0]));
  const add = (seat: number, n: number): void => {
    scores.set(seat, (scores.get(seat) ?? 0) + n);
  };
  if (s.endedBy === 'abandoned' || s.endedBy === 'too-few') return scores;
  for (const v of s.votes) if (named(v) && v.for === s.impostor && v.seat !== s.impostor) add(v.seat, IMPOSTOR_POINTS.rightVote);
  if (s.endedBy === 'impostor-left') return scores;
  if (!caught(s)) add(s.impostor, IMPOSTOR_POINTS.escaped);
  else {
    if (guessedRight(s)) add(s.impostor, IMPOSTOR_POINTS.guessedWord);
    for (const x of s.seats) if (x.seat !== s.impostor && !x.left) add(x.seat, IMPOSTOR_POINTS.caught);
  }
  return scores;
}

/**
 * Whether a finished game counted: played out to a vote, an escape or a guess. Called off with everyone gone, too few
 * left to hide among, or the impostor gone, nobody wins, so it pays no placement and is not rated.
 */
export function impostorCounted(s: Pick<ImpostorState, 'finishedAt' | 'endedBy'>): boolean {
  return s.finishedAt !== null && s.endedBy !== 'abandoned' && s.endedBy !== 'too-few' && s.endedBy !== 'impostor-left';
}

/** What a clue would be refused for, judged as the rules judge it (and the server again, always). */
export function impostorClueRefusal(
  s: Pick<ImpostorState, 'dialect' | 'card' | 'impostor' | 'clues'>,
  seat: number,
  text: string,
): ImpostorRefusal | null {
  const slip = textSlip(text, s.dialect, IMPOSTOR_CLUE_LIMITS);
  if (slip) return slip;
  if (seat !== s.impostor && saysBanned(text, s.dialect, [s.card.word, ...s.card.forms])) return 'says-word';
  if (s.clues.some((c) => c.text !== null && sameClue(c.text, text, s.dialect))) return 'repeat';
  return null;
}

/** A clue box's own check for a word holder; the impostor's box checks only the slips. */
export function impostorClueSlip(
  board: Pick<ImpostorBoard, 'dialect' | 'hand' | 'clues'>,
  text: string,
): ImpostorRefusal | null {
  if (!text.trim()) return null;
  const slip = textSlip(text, board.dialect, IMPOSTOR_CLUE_LIMITS);
  if (slip) return slip;
  if (board.hand?.role === 'player' && saysBanned(text, board.dialect, [board.hand.word])) return 'says-word';
  if (board.clues.some((c) => c.text !== null && sameClue(c.text, text, board.dialect))) return 'repeat';
  return null;
}

export const impostorRules: GameRules<ImpostorState, ImpostorMove, ImpostorSettings, ImpostorBoard, ImpostorOutcome> = {
  // the table catches the impostor together
  sidesWin: true,

  init(settings: ImpostorSettings, seats: readonly RulesSeat[], start: RulesStart): ImpostorState {
    const deal = settings.deal;
    const people = seats.filter((x) => x.bot === null);
    const card: ImpostorCard = deal?.card ?? { word: '', meanings: { en: '' }, forms: [], hint: { ku: '', meanings: { en: '' } } };
    const impostor = people[Math.floor(seededUnit(start.seed, 'impostor') * people.length)]?.seat ?? seats[0]?.seat ?? 0;
    const state: ImpostorState = {
      dialect: settings.dialect,
      clueMs: settings.clueSeconds * 1000,
      card,
      options: seededOrder(start.seed, 'options', [card.word, ...(deal?.decoys ?? [])].slice(0, IMPOSTOR_GUESS_OPTIONS)),
      impostor,
      seats: people.map((x) => ({ seat: x.seat, left: false })),
      order: impostorFirstSpeaker(
        seededOrder(
          start.seed,
          'order',
          people.map((x) => x.seat),
        ),
        [impostor],
      ),
      phase: 'clues',
      turn: null,
      clues: [],
      votes: [],
      voting: null,
      accused: null,
      guessing: null,
      guessed: null,
      finishedAt: null,
      endedBy: null,
    };
    // A deal that never came, or too few people: nothing to play.
    if (!deal || people.length < IMPOSTOR_MIN_PLAYERS) {
      finish(state, start.now, 'too-few');
      return state;
    }
    nextTurn(state, start.now, 0);
    return state;
  },

  apply(state: ImpostorState, seat: number, move: ImpostorMove, now: number): ApplyResult<ImpostorState, ImpostorOutcome> {
    if (state.finishedAt !== null) return { ok: false, reason: 'finished' };
    if (!isIn(state, seat)) return { ok: false, reason: 'not-now' };
    if (move.kind === 'clue' || move.kind === 'skip') {
      if (state.phase !== 'clues' || !state.turn) return { ok: false, reason: 'not-now' };
      if (state.turn.seat !== seat) return { ok: false, reason: 'not-your-turn' };
      const text = move.kind === 'clue' ? move.text : null;
      const refusal = text === null ? null : impostorClueRefusal(state, seat, text);
      if (refusal) return { ok: false, reason: refusal };
      const next = clone(state);
      next.clues.push({ round: next.turn!.round, seat, text: text?.normalize('NFC').trim().replace(/\s+/g, ' ') ?? null });
      nextTurn(next, now, next.turn!.n);
      return { ok: true, state: next, outcome: { kind: move.kind } };
    }
    if (move.kind === 'vote') {
      if (state.phase !== 'vote') return { ok: false, reason: 'not-now' };
      if (!toVote(state).includes(seat)) return { ok: false, reason: 'not-now' };
      if (move.seat !== IMPOSTOR_UNSURE_VOTE && (move.seat === seat || !isIn(state, move.seat))) return { ok: false, reason: 'bad-vote' };
      const next = clone(state);
      next.votes.push({ seat, for: move.seat });
      if (toVote(next).length === 0) count(next, now);
      return { ok: true, state: next, outcome: { kind: 'vote', seat: move.seat } };
    }
    if (state.phase !== 'guess' || seat !== state.impostor) return { ok: false, reason: 'not-now' };
    if (!Number.isInteger(move.option) || move.option < 0 || move.option >= state.options.length) return { ok: false, reason: 'bad-option' };
    const next = clone(state);
    next.guessed = move.option;
    finish(next, now, guessedRight(next) ? 'guessed' : 'caught');
    return { ok: true, state: next, outcome: { kind: 'guess', right: guessedRight(next) } };
  },

  waitingFor(state: ImpostorState): number[] {
    if (state.finishedAt !== null) return [];
    if (state.phase === 'clues') return state.turn ? [state.turn.seat] : [];
    if (state.phase === 'vote') return toVote(state);
    if (state.phase === 'guess') return [state.impostor];
    return [];
  },

  dueAt(state: ImpostorState): number | null {
    if (state.finishedAt !== null) return null;
    if (state.phase === 'clues') return state.turn?.endsAt ?? null;
    if (state.phase === 'vote') return state.voting?.endsAt ?? null;
    if (state.phase === 'guess') return state.guessing?.endsAt ?? null;
    return null;
  },

  timeout(state: ImpostorState, seats: readonly number[], now: number): ImpostorState {
    if (state.finishedAt !== null) return state;
    const next = clone(state);
    if (next.phase === 'clues' && next.turn && seats.includes(next.turn.seat)) {
      next.clues.push({ round: next.turn.round, seat: next.turn.seat, text: null });
      nextTurn(next, now, next.turn.n);
      return next;
    }
    if (next.phase === 'vote') {
      const waiting = toVote(next).filter((seat) => seats.includes(seat));
      if (waiting.length === 0) return state;
      for (const seat of waiting) next.votes.push({ seat, for: null });
      if (toVote(next).length === 0) count(next, now);
      return next;
    }
    if (next.phase === 'guess' && seats.includes(next.impostor)) {
      finish(next, now, 'caught');
      return next;
    }
    return state;
  },

  drop(state: ImpostorState, seat: number, now: number): ImpostorState {
    if (state.finishedAt !== null) return state;
    const next = clone(state);
    const s = next.seats.find((x) => x.seat === seat);
    if (!s || s.left) return state;
    s.left = true;
    if (seat === next.impostor) {
      finish(next, now, 'impostor-left');
      return next;
    }
    // Too few left to hide among; once the impostor is caught, the guess still stands.
    if (next.phase !== 'guess' && present(next).length < IMPOSTOR_MIN_PLAYERS) {
      finish(next, now, 'too-few');
      return next;
    }
    if (next.phase === 'clues' && next.turn?.seat === seat) {
      next.clues.push({ round: next.turn.round, seat, text: null });
      nextTurn(next, now, next.turn.n);
    } else if (next.phase === 'vote' && toVote(next).length === 0) {
      count(next, now);
    }
    return next;
  },

  end(state: ImpostorState, now: number): ImpostorState {
    if (state.finishedAt !== null) return state;
    const next = clone(state);
    finish(next, now, 'abandoned');
    return next;
  },

  finished(state: ImpostorState): boolean {
    return state.finishedAt !== null;
  },

  counted(state: ImpostorState): boolean {
    return impostorCounted(state);
  },

  viewFor(state: ImpostorState, seat: number | null, hidden: readonly number[] = []): ImpostorBoard {
    const over = state.finishedAt !== null;
    const playing = seat !== null && state.seats.some((x) => x.seat === seat);
    const scores = over ? impostorScores(state) : null;
    const hand: ImpostorHand | null = !playing
      ? null
      : seat === state.impostor
        ? { role: 'impostor' }
        : { role: 'player', word: state.card.word, meanings: state.card.meanings };
    const iso = (ms: number): string => new Date(ms).toISOString();
    return {
      dialect: state.dialect,
      phase: state.phase,
      rounds: IMPOSTOR_CLUE_ROUNDS,
      hint: { ku: state.card.hint.ku, meanings: state.card.hint.meanings },
      hand,
      order: [...state.order],
      turn: state.turn ? { seat: state.turn.seat, round: state.turn.round, n: state.turn.n, startedAt: iso(state.turn.startedAt), endsAt: iso(state.turn.endsAt) } : null,
      // A clue the viewer may not be shown reads as a turn that passed without one.
      clues: state.clues.map((c) => ({ ...c, text: hidden.includes(c.seat) ? null : c.text })),
      vote:
        state.phase === 'vote' && state.voting
          ? {
              startedAt: iso(state.voting.startedAt),
              endsAt: iso(state.voting.endsAt),
              voted: state.votes.map((v) => v.seat),
              mine: state.votes.find((v) => v.seat === seat)?.for ?? null,
            }
          : null,
      accused: state.accused && (state.phase === 'guess' || over) ? { ...state.accused } : null,
      guess:
        state.phase === 'guess' && state.guessing
          ? { seat: state.impostor, startedAt: iso(state.guessing.startedAt), endsAt: iso(state.guessing.endsAt), options: [...state.options] }
          : null,
      reveal: over
        ? {
            impostor: state.impostor,
            word: state.card.word,
            meanings: state.card.meanings,
            caught: caught(state),
            guessed: state.guessed === null ? null : (state.options[state.guessed] ?? null),
            guessedRight: guessedRight(state),
            votes: state.votes.map((v) => ({ ...v })),
            escape: impostorEscape(state),
          }
        : null,
      seats: state.seats.map((x) => ({ seat: x.seat, left: x.left, score: scores ? (scores.get(x.seat) ?? 0) : null })),
      yourTurn: !over && state.phase === 'clues' && state.turn?.seat === seat,
      yourVote: !over && state.phase === 'vote' && seat !== null && toVote(state).includes(seat),
      yourGuess: !over && state.phase === 'guess' && seat === state.impostor,
      endedBy: state.endedBy,
    };
  },

  places(state: ImpostorState): readonly Placed[] {
    const scores = impostorScores(state);
    const rank = (list: SeatState[]): SeatState[] => [...list].sort((a, b) => (scores.get(b.seat) ?? 0) - (scores.get(a.seat) ?? 0) || a.seat - b.seat);
    // Still at the table first, by points; then those who left.
    const ordered = [...rank(state.seats.filter((x) => !x.left)), ...rank(state.seats.filter((x) => x.left))];
    const placed: Placed[] = [];
    ordered.forEach((x, i) => {
      const prev = ordered[i - 1];
      const score = scores.get(x.seat) ?? 0;
      const tie = prev && prev.left === x.left && (scores.get(prev.seat) ?? 0) === score;
      placed.push({ seat: x.seat, place: tie ? placed[i - 1]!.place : i + 1, score });
    });
    return placed;
  },
};
