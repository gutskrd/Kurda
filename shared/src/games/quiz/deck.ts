/**
 * The questions of a quiz night (rules.ts): `quizDeck` draws them with the room's seed from approved words and proverbs.
 * A night opens on a word most know and closes on a fair one, since the last question counts double; between them the
 * kinds of question take turns.
 */
import { isOwnMeaning, repeatsWord } from '../../word-meaning.js';
import { meaningIn, type Meanings } from '../content.js';
import { seededUnit } from '../last-letter/rules.js';
import { seededOrder } from '../multi/order.js';
import { QUIZ_OPTIONS, type QuizKind, type QuizQuestion } from './rules.js';

/** An approved word with its meanings, as the server reads published lessons, story glossaries and word cards. */
export interface QuizWord {
  key: string;
  ku: string;
  meanings: Partial<Meanings>;
  /** what sort of thing it names where a source says (a word card's category), so its wrong options can be the same sort */
  kind?: string | null;
  /** how hard it is, 1 to 5, where a source says */
  level?: number | null;
}

/** An approved proverb with one of its words taken out, and three other words that could stand there. */
export interface QuizProverb {
  key: string;
  text: string;
  before: string;
  word: string;
  after: string;
  others: string[];
  /** what the whole proverb says */
  meaning: Partial<Meanings>;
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
 * The kinds of question in the order a night asks them; a longer or shorter night keeps the first and the last. One that
 * cannot be dealt is asked as a meaning instead.
 */
const ORDER: readonly QuizKind[] = ['meaning', 'word', 'odd', 'proverb', 'meaning', 'word', 'meaning', 'odd', 'word', 'meaning', 'proverb', 'word', 'odd', 'word'];

/** The kinds a night of `count` questions asks, in order. */
export function quizKinds(count: number): QuizKind[] {
  return Array.from({ length: count }, (_, i) => (i === count - 1 ? 'meaning' : ORDER[i % ORDER.length]!));
}

/** The proverbs a night of `count` questions asks for. */
export function quizProverbCount(count: number): number {
  return quizKinds(count).filter((k) => k === 'proverb').length;
}

/**
 * The sorts an odd-one-out question is made of, each with what it could be mixed up with: a pear and a pan both belong
 * in a kitchen, a singer is also a person with a job, a horse also carries. Two sorts of the same group never meet, and
 * loose sorts (things, nature, home) are left out.
 */
const ODD_SORTS: Readonly<Record<string, string>> = {
  animals: 'moving',
  transport: 'moving',
  fruit: 'table',
  vegetables: 'table',
  kitchen: 'table',
  family: 'people',
  jobs: 'people',
  body: 'people',
  music: 'people',
  clothes: 'clothes',
  weather: 'weather',
};

/** The hardest level a night opens and closes on. */
const EASY_LEVEL = 2;
const FAIR_LEVEL = 3;

/** A night's questions, and the keys of the words and proverbs they ask, for the room's record of what it has met. */
export interface QuizDeal {
  questions: QuizQuestion[];
  met: string[];
}

/**
 * `count` questions drawn with the seed (pure, for tests), each about a different word, with wrong options that read
 * differently from the right one in every language they share and are of its sort where there are enough (`decoyRank`).
 * `seenAt` says when the room last met a word or proverb (by key, in ms): those nobody met come first, then those met
 * longest ago. `locales` are the languages the room reads in, so no question gives its answer away in any of them. Null
 * when the words cannot make that many.
 */
export function quizDeck(
  words: readonly QuizWord[],
  count: number,
  seed: string,
  { seenAt = new Map(), locales = ['en'], proverbs = [] }: { seenAt?: ReadonlyMap<string, number>; locales?: readonly string[]; proverbs?: readonly QuizProverb[] } = {},
): QuizDeal | null {
  const usable = words.filter((w) => quizWordUsable(w) && asksSomething(w, locales));
  if (usable.length < QUIZ_OPTIONS) return null;
  const last = (key: string): number => seenAt.get(key) ?? -Infinity;
  // a stable sort keeps the seed's order among the words nobody met, and among words met at the same moment
  const order = seededOrder(seed, 'quiz-words', usable).sort((a, b) => last(a.key) - last(b.key));
  const sayings = [...proverbs].sort((a, b) => last(a.key) - last(b.key));
  const questions: QuizQuestion[] = [];
  const met: string[] = [];
  const asked = new Set<string>();
  const free = (w: QuizWord): boolean => !asked.has(meaningKey(w.meanings));

  const add = (kind: QuizKind, right: { ku: string; word: string; meanings: Partial<Meanings> | null }, wrong: Array<{ word: string; meanings: Partial<Meanings> | null }>, line?: QuizQuestion['line']): void => {
    const answer = Math.min(QUIZ_OPTIONS - 1, Math.floor(seededUnit(seed, `answer:${questions.length}`) * QUIZ_OPTIONS));
    const all: Array<{ word: string; meanings: Partial<Meanings> | null }> = [...wrong];
    all.splice(answer, 0, right);
    questions.push({ kind, ku: right.ku, words: all.map((o) => o.word), options: all.flatMap((o) => (o.meanings ? [o.meanings] : [])), answer, ...(line ? { line } : {}) });
  };
  const ask = (w: QuizWord): void => {
    asked.add(meaningKey(w.meanings));
    met.push(w.key);
  };

  /** A word and three wrong options, asked for its meaning or by it; false when no word is left that has them. */
  const single = (kind: 'meaning' | 'word', hardest: number | null): boolean => {
    const fitting = hardest === null ? [] : order.filter((w) => last(w.key) === -Infinity && typeof w.level === 'number' && w.level <= hardest);
    for (const target of [...fitting, ...order]) {
      if (!free(target)) continue;
      const own = meaningKey(target.meanings);
      const targetLocales = localesOf(target.meanings);
      const ranked = seededOrder(seed, `decoys:${questions.length}`, usable)
        .map((pick) => ({ pick, rank: decoyRank(target, pick, targetLocales) }))
        .sort((x, y) => x.rank - y.rank)
        .map((r) => r.pick);
      const decoys: QuizWord[] = [];
      for (const pick of ranked) {
        if (decoys.length >= QUIZ_OPTIONS - 1) break;
        if (pick.ku === target.ku || meaningKey(pick.meanings) === own || clash(pick.meanings, target.meanings)) continue;
        if (decoys.some((d) => d.ku === pick.ku || meaningKey(d.meanings) === meaningKey(pick.meanings) || clash(d.meanings, pick.meanings))) continue;
        decoys.push(pick);
      }
      if (decoys.length < QUIZ_OPTIONS - 1) continue;
      add(kind, { ku: target.ku, word: target.ku, meanings: target.meanings }, decoys.map((d) => ({ word: d.ku, meanings: d.meanings })));
      ask(target);
      return true;
    }
    return false;
  };

  /** Three words of one sort and one of another. */
  const odd = (): boolean => {
    const sorted = order.filter((w) => free(w) && typeof w.kind === 'string' && w.kind in ODD_SORTS);
    for (const sort of seededOrder(seed, `odd:${questions.length}`, Object.keys(ODD_SORTS))) {
      const group = ODD_SORTS[sort]!;
      const alike: QuizWord[] = [];
      for (const w of sorted) {
        if (alike.length === QUIZ_OPTIONS - 1) break;
        if (w.kind === sort && !alike.some((a) => a.ku === w.ku || clash(a.meanings, w.meanings))) alike.push(w);
      }
      const other = sorted.find((w) => ODD_SORTS[w.kind!] !== group && !alike.some((a) => a.ku === w.ku || clash(a.meanings, w.meanings)));
      if (alike.length < QUIZ_OPTIONS - 1 || !other) continue;
      add('odd', { ku: other.ku, word: other.ku, meanings: other.meanings }, alike.map((w) => ({ word: w.ku, meanings: w.meanings })));
      for (const w of [other, ...alike]) ask(w);
      return true;
    }
    return false;
  };

  const proverb = (): boolean => {
    const p = sayings.shift();
    if (!p || p.others.length < QUIZ_OPTIONS - 1) return false;
    add('proverb', { ku: p.text, word: p.word, meanings: null }, p.others.slice(0, QUIZ_OPTIONS - 1).map((word) => ({ word, meanings: null })), { before: p.before, after: p.after, meaning: p.meaning });
    met.push(p.key);
    return true;
  };

  for (const [i, kind] of quizKinds(count).entries()) {
    const hardest = i === 0 ? EASY_LEVEL : i === count - 1 ? FAIR_LEVEL : null;
    const dealt = kind === 'odd' ? odd() : kind === 'proverb' ? proverb() : single(kind, hardest);
    if (!dealt && !single('meaning', hardest)) return null;
  }
  return { questions, met };
}
