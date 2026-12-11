/**
 * Kevok, the cloud flight: a pigeon seen from above flies into the cloud that holds the answer. A round is
 * FLIGHT_QUESTIONS words of one difficulty from the hand-checked word cards, each asked one of two ways: a Kurdish word
 * and its meaning among others, or a meaning and its Kurdish word among others, with two, three or four clouds. The
 * fifth and the last clouds are golden. The server deals and grades (api/src/games/flight.ts) with the solo kit, so a
 * missed word comes back once, its wrong cloud left out; the apps draw the flight from one page and are its host
 * (flight/protocol.ts).
 */
import { meaningIn, type Meanings } from '../content.js';
import { seededUnit } from '../last-letter/rules.js';
import { seededOrder } from '../multi/order.js';
import { DIFFICULTY_LEVELS, type GameDifficulty } from '../solo.js';

/** Questions in one round. */
export const FLIGHT_QUESTIONS = 10;
/** Where a round's golden clouds are: the fifth question and the last. */
export const FLIGHT_GOLDEN: readonly number[] = [4, 9];
/** The most clouds a question offers. */
export const FLIGHT_MAX_OPTIONS = 4;
/** Approved words a difficulty needs before rounds are offered at it, so rounds do not keep asking the same few. */
export const FLIGHT_MIN_WORDS = 40;

/**
 * How many clouds the eight ordinary questions of a round offer, by difficulty, before they are shuffled: every round
 * has two, three and four, and harder rounds more fours. Golden questions always have four.
 */
const OPTION_COUNTS: Readonly<Record<GameDifficulty, readonly number[]>> = {
  beginner: [2, 2, 2, 3, 3, 3, 3, 4],
  intermediate: [2, 3, 3, 3, 3, 4, 4, 4],
  advanced: [2, 3, 3, 4, 4, 4, 4, 4],
};

/** How many of the eight ordinary questions show a meaning and ask for the Kurdish word, the harder way round. */
const WORD_ASKS: Readonly<Record<GameDifficulty, number>> = { beginner: 2, intermediate: 3, advanced: 4 };

/** Which way a question is asked: a Kurdish word for its meaning, or a meaning for its Kurdish word. */
export type FlightAsk = 'meaning' | 'word';

/** A word a round can use: an approved word card's word, meanings, level and category. */
export interface FlightWord {
  key: string;
  ku: string;
  meanings: Partial<Meanings>;
  level: number;
  /** its card's category, so a question's other clouds can be the same sort of thing */
  kind: string | null;
}

/** One cloud: a word and its meanings. */
export interface FlightOption {
  ku: string;
  meanings: Partial<Meanings>;
}

/** A question as the server keeps it, the answer included. */
export interface FlightQuestion {
  key: string;
  level: number;
  ask: FlightAsk;
  golden: boolean;
  ku: string;
  meanings: Partial<Meanings>;
  options: FlightOption[];
  /** the right cloud's place in `options` */
  answer: number;
}

/** A question as the player is sent it: what is asked, and the other side of every cloud. */
export type FlightQuestionView =
  | { ask: 'meaning'; golden: boolean; ku: string; options: Array<Partial<Meanings>> }
  | { ask: 'word'; golden: boolean; meanings: Partial<Meanings>; options: string[] };

/** A try: the cloud flown into, by its place in the question as sent. */
export interface FlightAnswer {
  choice: number;
}

/** After a wrong first try: the cloud it flew into, which the word's second try leaves out. */
export interface FlightHint {
  without: number;
}

/** Once a question is done: where the right cloud was. */
export interface FlightCorrection {
  answer: number;
}

/** Whether a word can be asked or offered: it has Kurdish and an English meaning to tell it apart by. */
export function flightWordUsable(w: Pick<FlightWord, 'ku' | 'meanings'>): boolean {
  return w.ku.trim() !== '' && (w.meanings.en ?? '').trim() !== '';
}

/** A meaning's senses, as a reader tells them apart: lowercase, without notes in brackets, split at commas, slashes and "or". */
function senses(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\([^)]*\)/gu, ' ')
    .split(/[,;/،؛]|\s+or\s+/u)
    .map((s) => s.replace(/[\s.!?…]+$/u, '').replace(/^(to|a|an|the)\s+/u, '').trim())
    .filter((s) => s !== '');
}

/**
 * Two words a reader could take for each other: the same Kurdish, or a sense in common in a language both give. A
 * question never offers two such clouds, so exactly one is right in every language it may be read in.
 */
export function flightClash(a: FlightOption, b: FlightOption): boolean {
  if (a.ku.trim().toLowerCase() === b.ku.trim().toLowerCase()) return true;
  for (const [locale, text] of Object.entries(a.meanings)) {
    const other = (b.meanings as Record<string, string | undefined>)[locale];
    if (typeof text !== 'string' || typeof other !== 'string') continue;
    const mine = new Set(senses(text));
    if (senses(other).some((s) => mine.has(s))) return true;
  }
  return false;
}

/** A word's part of speech as far as its English says: a verb's meaning starts with "to". */
const isVerb = (w: FlightWord): boolean => /^to\s/iu.test((w.meanings.en ?? '').trim());

/**
 * How well a word stands as a wrong cloud for a target, best first: the same category, then the same part of speech,
 * then anything; within each, a word of the round's own difficulty first, so a beginner is not shown words far above
 * what they read.
 */
function decoyRank(target: FlightWord, pick: FlightWord, levels: readonly number[]): number {
  const sort = target.kind !== null && target.kind === pick.kind ? 0 : isVerb(target) === isVerb(pick) ? 1 : 2;
  return sort * 2 + (levels.includes(pick.level) ? 0 : 1);
}

/** The round's plan: for each question, how many clouds and which way it is asked. */
function planOf(difficulty: GameDifficulty, seed: string): Array<{ count: number; ask: FlightAsk; golden: boolean }> {
  const counts = seededOrder(seed, 'flight-counts', OPTION_COUNTS[difficulty]);
  const asks = new Set(seededOrder(seed, 'flight-asks', [...counts.keys()]).slice(0, WORD_ASKS[difficulty]));
  const share = WORD_ASKS[difficulty] / counts.length;
  const plan: Array<{ count: number; ask: FlightAsk; golden: boolean }> = [];
  let ordinary = 0;
  for (let i = 0; i < FLIGHT_QUESTIONS; i++) {
    if (FLIGHT_GOLDEN.includes(i)) {
      plan.push({ count: FLIGHT_MAX_OPTIONS, ask: seededUnit(seed, `flight-gold:${i}`) < share ? 'word' : 'meaning', golden: true });
    } else {
      plan.push({ count: counts[ordinary]!, ask: asks.has(ordinary) ? 'word' : 'meaning', golden: false });
      ordinary++;
    }
  }
  return plan;
}

/**
 * A round of FLIGHT_QUESTIONS questions drawn with the seed (pure, for tests). Its words are of the difficulty's levels,
 * each a different one whose meaning no other question of the round shares; words met longest ago come first, those
 * never met before all (`seenAt`, by key in ms). Each question's other clouds are words a reader could not take for its
 * own (`flightClash`), of the same sort where there are enough (`decoyRank`), the right cloud at a drawn place. Null when
 * the words cannot make a whole round.
 */
export function flightRound(
  words: readonly FlightWord[],
  difficulty: GameDifficulty,
  seed: string,
  seenAt: ReadonlyMap<string, number> = new Map(),
): FlightQuestion[] | null {
  const usable = words.filter(flightWordUsable);
  const levels: readonly number[] = DIFFICULTY_LEVELS[difficulty];
  const pool = usable.filter((w) => levels.includes(w.level));
  if (pool.length < FLIGHT_QUESTIONS || usable.length < FLIGHT_MAX_OPTIONS) return null;
  // a stable sort keeps the seed's order among words never met, and among words met at the same moment
  const order = seededOrder(seed, 'flight-words', pool).sort((a, b) => (seenAt.get(a.key) ?? -Infinity) - (seenAt.get(b.key) ?? -Infinity));
  const round: FlightQuestion[] = [];
  const asked: FlightWord[] = [];
  let next = 0;
  for (const [i, step] of planOf(difficulty, seed).entries()) {
    let made: FlightQuestion | null = null;
    while (!made && next < order.length) {
      const target = order[next++]!;
      if (asked.some((w) => flightClash(w, target))) continue;
      const ranked = seededOrder(seed, `flight-decoys:${i}`, usable)
        .map((pick) => ({ pick, rank: decoyRank(target, pick, levels) }))
        .sort((x, y) => x.rank - y.rank)
        .map((r) => r.pick);
      const decoys: FlightWord[] = [];
      for (const pick of ranked) {
        if (decoys.length >= step.count - 1) break;
        if (pick.key === target.key || flightClash(pick, target) || decoys.some((d) => flightClash(d, pick))) continue;
        decoys.push(pick);
      }
      if (decoys.length < step.count - 1) continue;
      const answer = Math.min(step.count - 1, Math.floor(seededUnit(seed, `flight-answer:${i}`) * step.count));
      const options: FlightOption[] = decoys.map((d) => ({ ku: d.ku, meanings: d.meanings }));
      options.splice(answer, 0, { ku: target.ku, meanings: target.meanings });
      made = { key: target.key, level: target.level, ask: step.ask, golden: step.golden, ku: target.ku, meanings: target.meanings, options, answer };
      asked.push(target);
    }
    if (!made) return null;
    round.push(made);
  }
  return round;
}

/** A question as the player is sent it: never which cloud is right. */
export function flightView(q: FlightQuestion): FlightQuestionView {
  return q.ask === 'meaning'
    ? { ask: 'meaning', golden: q.golden, ku: q.ku, options: q.options.map((o) => o.meanings) }
    : { ask: 'word', golden: q.golden, meanings: q.meanings, options: q.options.map((o) => o.ku) };
}

/** Whether a try flew into the right cloud. */
export function flightRight(q: Pick<FlightQuestion, 'answer'>, answer: FlightAnswer): boolean {
  return answer.choice === q.answer;
}

/**
 * A question's words in the reader's language: what is asked, and each cloud. Meanings are all in the reader's language
 * where every one has it, else all in English, so no single cloud stands out as the answer or as plainly wrong.
 */
export function flightTexts(view: FlightQuestionView, locale: string): { prompt: string; promptKurdish: boolean; options: string[]; optionsKurdish: boolean } {
  if (view.ask === 'word') {
    return { prompt: meaningIn(view.meanings, locale) ?? '', promptKurdish: false, options: [...view.options], optionsKurdish: true };
  }
  const own = view.options.map((m) => (m as Record<string, string | undefined>)[locale]?.trim() ?? '');
  const options = own.every((text) => text !== '') ? own : view.options.map((m) => m.en?.trim() ?? '');
  return { prompt: view.ku, promptKurdish: true, options, optionsKurdish: false };
}

/** A round's stars: one for finishing it, two for four in five right on the first try, three for every one. */
export function flightStars(firstTry: number, total: number): 1 | 2 | 3 {
  if (total > 0 && firstTry >= total) return 3;
  return firstTry >= Math.ceil(total * 0.8) ? 2 : 1;
}
