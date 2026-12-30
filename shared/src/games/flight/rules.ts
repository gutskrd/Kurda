/**
 * Kevok, the cloud flight: a pigeon seen from above flies into the cloud that holds the answer. A round is
 * FLIGHT_QUESTIONS words of one difficulty from the hand-checked word cards, each asked one of two ways: a Kurdish word
 * and its meaning among others, or a meaning and its Kurdish word among others, with two, three or four clouds. Meanings
 * are read in passing, so they are short, and a word that is its own meaning to the reader is left out. The fifth and the
 * last clouds are golden. The server deals the round and grades it at its end (api/src/games/flight.ts) with the solo
 * kit; every question says which cloud is right, so the apps judge each try themselves (flight/host.ts). A missed word
 * shows its right cloud at once and comes back once later in the round, its clouds in a new order, since Kevok pays no
 * XP and a word found again soon after a miss is the one that stays. The apps draw the flight from one page and are its
 * host (flight/protocol.ts).
 */
import { isOwnMeaning, repeatsWord, shortMeaning } from '../../word-meaning.js';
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
/** The longest meaning a cloud holds, in letters: more cannot be read before the pigeon is through it. */
export const FLIGHT_MEANING_MAX = 24;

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

/** A question as the player is sent it: what is asked, the other side of every cloud, and the right cloud's place among them. */
export type FlightQuestionView = { golden: boolean; answer: number } & (
  | { ask: 'meaning'; ku: string; options: Array<Partial<Meanings>> }
  | { ask: 'word'; meanings: Partial<Meanings>; options: string[] }
);

/** A try: the cloud flown into, by its place in the question as sent. */
export interface FlightAnswer {
  choice: number;
}

/** After a wrong first try: where the right cloud was, shown at once; the word comes back later to be found again. */
export interface FlightHint {
  answer: number;
}

/** Once a question is done: where the right cloud was. */
export interface FlightCorrection {
  answer: number;
}

/** Whether a word can be asked or offered: it has Kurdish and an English meaning to tell it apart by. */
export function flightWordUsable(w: Pick<FlightWord, 'ku' | 'meanings'>): boolean {
  return w.ku.trim() !== '' && (w.meanings.en ?? '').trim() !== '';
}

/** A word's meaning as a cloud shows it to a reader of `locale`: in their language, else in English. */
const cloudMeaning = (meanings: Partial<Meanings>, locale: string): string => shortMeaning(meaningIn(meanings, locale) ?? '');

/**
 * Whether a word makes a question for a reader of `locale`: its meaning is short enough for a cloud and is not the word
 * itself, as a loan is in the language it came from and a name (Şahmaran) in every one.
 */
export function flightReadable(w: Pick<FlightWord, 'ku' | 'meanings'>, locale: string): boolean {
  const meaning = cloudMeaning(w.meanings, locale);
  return meaning.length <= FLIGHT_MEANING_MAX && !repeatsWord(w.ku, meaning) && !isOwnMeaning(w.ku, w.meanings);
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
 * English senses a learner reading quickly could take for one another: a thing and a kind of it (sheep and ewe, flower
 * and rose), near twins (door and gate, road and street), and a word beside its own adjective (hope and hopeful). No
 * question offers two words from one group, so its wrong clouds are plainly wrong. Senses are written as `senses`
 * reads them: lowercase, without brackets, without a leading "to", "a" or "the".
 */
const FLIGHT_CLOSE: ReadonlyArray<readonly string[]> = [
  ['sheep', 'ewe', 'ram', 'lamb', 'flock'],
  ['goat', 'kid'],
  ['deer', 'gazelle'],
  ['child', 'son', 'daughter', 'boy', 'grandchild', 'childhood'],
  ['young person', 'young man', 'youth', 'young'],
  ['trousers', 'wide traditional trousers'],
  ['shoe', 'klash'],
  ['jacket', 'cloak', 'kewa'],
  ['belt', 'sash'],
  ['door', 'gate'],
  ['carpet', 'rug', 'felt rug'],
  ['quilt', 'blanket', 'bed', 'bedding', 'pillow'],
  ['floor', 'ground', 'soil', 'mud'],
  ['stairs', 'ladder'],
  ['stove', 'clay oven for bread', 'saj'],
  ['cup', 'drinking glass'],
  ['tray', 'cloth a meal is laid on'],
  ['seller', 'shopkeeper'],
  ['market', 'shop', 'bakery', 'pharmacy'],
  ['singer', 'dengbêj', 'storyteller'],
  ['craftsman', 'builder', 'worker', 'labour', 'effort'],
  ['judge', 'lawyer'],
  ['doctor', 'nurse'],
  ['writer', 'journalist'],
  ['flower', 'rose'],
  ['tree', 'sapling', 'forest'],
  ['stone', 'cliff', 'big rock', 'precipice'],
  ['mountain', 'hill', 'mountainside', 'foothills'],
  ['sea', 'ocean', 'lake'],
  ['meadow', 'field', 'plain', 'summer pasture', 'grass'],
  ['fog', 'mist', 'cloud'],
  ['ice', 'hail', 'snow'],
  ['storm', 'wind'],
  ['sunshine', 'warmth', 'heat', 'hot', 'warm'],
  ['road', 'way', 'street'],
  ['square', 'centre'],
  ['garden', 'orchard', 'park', 'vineyard', 'yard', 'courtyard'],
  ['car', 'taxi'],
  ['bus', 'minibus'],
  ['ship', 'boat'],
  ['aeroplane', 'helicopter'],
  ['bicycle', 'motorbike'],
  ['yellow', 'golden', 'gold', 'treasure'],
  ['dark', 'black'],
  ['student', 'classmate'],
  ['lesson', 'class', 'learning', 'subject', 'topic'],
  ['book', 'notebook'],
  ['information', 'news', 'message', 'rumour'],
  ['morning', 'dawn', 'breakfast'],
  ['noon', 'lunch'],
  ['evening', 'dinner'],
  ['yesterday', 'day before yesterday'],
  ['tomorrow', 'day after tomorrow'],
  ['year', 'last year'],
  ['wheat', 'ear of wheat', 'barley'],
  ['sheepfold', 'stable'],
  ['fire', 'firewood'],
  ['newroz', 'new year'],
  ['sweet', 'sweets', 'kulîçe'],
  ['salt', 'salty'],
  ['spicy', 'hot pepper'],
  ['yoghurt', 'ayran'],
  ['cheese', 'dried curd'],
  ['butter', 'ghee', 'cooking oil'],
  ['melon', 'watermelon'],
  ['tea', 'tea house', 'café'],
  ['dance', 'govend', 'kurdish circle dance'],
  ['song', 'kilam', 'lawik', 'lullaby', 'tune', 'melody', 'verse', 'stanza'],
  ['frame drum', 'big drum'],
  ['zurna', 'shepherd’s flute'],
  ['football', 'ball'],
  ['player', 'goalkeeper', 'actor'],
  ['bag', 'schoolbag', 'sack', 'suitcase', 'backpack'],
  ['nail', 'fingernail'],
  ['promise', 'oath', 'contract', 'agreement'],
  ['silence', 'quiet', 'calm'],
  ['happiness', 'joy', 'festivity', 'good mood', 'cheerfulness', 'glad', 'pleased', 'happy', 'content', 'agreeing'],
  ['sad', 'heavy-hearted', 'upset', 'hurt', 'heartbroken', 'regretful', 'pain', 'wound', 'sulk'],
  ['tired', 'bored', 'fed up'],
  ['anger', 'angry'],
  ['hope', 'hopeful'],
  ['courage', 'brave', 'gallant', 'hero'],
  ['thanks', 'grateful', 'thankful'],
  ['truth', 'true'],
  ['lie', 'liar'],
  ['joke', 'joker', 'funny', 'riddle'],
  ['secret', 'hidden', 'hide'],
  ['beautiful', 'pretty', 'nice', 'pleasant', 'good'],
  ['long', 'high', 'tall'],
  ['short', 'low'],
  ['thin', 'frail', 'weak'],
  ['clean', 'clear'],
  ['dirty', 'nasty', 'awful'],
  ['fresh', 'new'],
  ['distance', 'far'],
  ['clever', 'wise', 'skilful', 'learned'],
  ['kind', 'gentle', 'soft', 'dear', 'lovely', 'hospitable', 'hospitality'],
  ['loyal', 'honest'],
  ['medicine', 'pill'],
  ['ill', 'illness', 'sick'],
  ['trip', 'journey', 'visit', 'outing in the open', 'picnic', 'outing in the countryside', 'tourist', 'passenger', 'traveller'],
  ['result', 'success', 'progress', 'step'],
  ['solution', 'answer'],
  ['preparations', 'programme', 'plan', 'goal', 'aim'],
  ['problem', 'fault', 'blame'],
  ['brotherhood', 'fellowship', 'friendship', 'friend'],
  ['tradition', 'traditional', 'custom', 'heritage'],
  ['respect', 'honour', 'dignity'],
  ['bill', 'debt', 'price', 'rent'],
  ['event', 'adventure', 'what happened to someone'],
  ['country', 'homeland', 'nation', 'continent'],
];

/** For each sense, the groups of FLIGHT_CLOSE it is in. */
const CLOSE_GROUPS: ReadonlyMap<string, readonly number[]> = (() => {
  const out = new Map<string, number[]>();
  FLIGHT_CLOSE.forEach((group, i) => {
    for (const sense of group) out.set(sense, [...(out.get(sense) ?? []), i]);
  });
  return out;
})();

/** The FLIGHT_CLOSE groups an English meaning falls in. */
function closeGroups(english: string | undefined): Set<number> {
  const out = new Set<number>();
  for (const sense of senses(english ?? '')) for (const g of CLOSE_GROUPS.get(sense) ?? []) out.add(g);
  return out;
}

/** The same Kurdish word give or take an ending of up to three letters (bizin and bizinek), which a learner cannot tell apart at a glance. */
function sameStem(a: string, b: string): boolean {
  const [x, y] = [a.trim().toLowerCase().normalize('NFC'), b.trim().toLowerCase().normalize('NFC')];
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 3 && long.startsWith(short) && long.length - short.length <= 3;
}

/**
 * Two words a reader could take for each other: the same Kurdish or one with an ending, a sense in common in a
 * language both give, or senses FLIGHT_CLOSE groups together. A question never offers two such clouds, so exactly one
 * is right in every language it may be read in.
 */
export function flightClash(a: FlightOption, b: FlightOption): boolean {
  if (sameStem(a.ku, b.ku)) return true;
  const mine = closeGroups(a.meanings.en);
  if (mine.size > 0 && [...closeGroups(b.meanings.en)].some((g) => mine.has(g))) return true;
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

/** Whether a word has a meaning of its own in a language. */
const writtenIn = (w: FlightWord, locale: string): boolean => ((w.meanings as Record<string, string | undefined>)[locale] ?? '').trim() !== '';

/**
 * A round of FLIGHT_QUESTIONS questions for a reader of `locale`, drawn with the seed (pure, for tests). Its words are of
 * the difficulty's levels, each a different one whose meaning no other question of the round shares; words met longest ago
 * come first, those never met before all (`seenAt`, by key in ms). Each question's other clouds are words a reader could not take for its
 * own (`flightClash`), of the same sort where there are enough (`decoyRank`), the right cloud at a drawn place. Null when
 * the words cannot make a whole round.
 */
export function flightRound(
  words: readonly FlightWord[],
  difficulty: GameDifficulty,
  seed: string,
  seenAt: ReadonlyMap<string, number> = new Map(),
  locale = 'en',
): FlightQuestion[] | null {
  const usable = words.filter((w) => flightWordUsable(w) && flightReadable(w, locale));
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
      // a question's clouds all read in one language: the reader's where its word has it, else English
      const lang = writtenIn(target, locale) ? locale : 'en';
      const ranked = seededOrder(seed, `flight-decoys:${i}`, usable)
        .map((pick) => ({ pick, rank: decoyRank(target, pick, levels) }))
        .sort((x, y) => x.rank - y.rank)
        .map((r) => r.pick);
      const decoys: FlightWord[] = [];
      for (const pick of ranked) {
        if (decoys.length >= step.count - 1) break;
        if (!writtenIn(pick, lang) || !flightReadable(pick, lang)) continue;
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

/** Every language's meaning, short enough for a cloud. */
const shortMeanings = (meanings: Partial<Meanings>): Partial<Meanings> =>
  Object.fromEntries(Object.entries(meanings).map(([locale, text]) => [locale, shortMeaning(text)]));

/** A question as the player is sent it: its meanings short. */
export function flightView(q: FlightQuestion): FlightQuestionView {
  return q.ask === 'meaning'
    ? { ask: 'meaning', golden: q.golden, ku: q.ku, options: q.options.map((o) => shortMeanings(o.meanings)), answer: q.answer }
    : { ask: 'word', golden: q.golden, meanings: shortMeanings(q.meanings), options: q.options.map((o) => o.ku), answer: q.answer };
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
