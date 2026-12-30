/**
 * How a try at an item of a solo round is judged: one judge a game, for the server and for an app that judges its own
 * round. A judge reads only an item's `check`, which the server sends beside the items to an app that asks for it. Such
 * an app says at once whether a try is right and sends its tries later, where the server grades them again.
 */
import { gradeAnswer } from '../lesson-grading.js';
import type { SpeakerId } from '../lipsync/speakers.js';
import type { AppLocale } from '../locales.js';
import type { ProverbRoundAnswer, ProverbRoundCorrection, ProverbRoundHint, ProverbRoundMode } from '../lore.js';
import { firstMisplaced, type SentenceAnswer, type SentenceCorrection, type SentenceHint, type SentenceRung } from './build-sentence/ladder.js';
import type { MemoryThiefItemView, Meanings } from './content.js';
import { gameWords, sameInDialect, type GameDialect } from './dialect.js';
import type { HearItAnswer, HearItCorrection, HearItHint, HearStage, HearVerdict } from './hear-it/rules.js';
import type { MemoryPart, MemoryThiefAnswer, MemoryThiefCorrection, MemoryThiefHint, MemoryVerdict, MemoryWhy } from './memory-thief/rules.js';
import { typedVerdict, wordsInPlace } from './typed.js';

export interface SoloJudge<Check, Answer, Hint, Correction> {
  /** what judging needs of a stored item, and nothing else of it */
  check(item: Check): Check;
  grade(check: Check, answer: Answer, dialect: GameDialect): boolean;
  /** after a wrong try with one left */
  hint(check: Check, answer: Answer, dialect: GameDialect): Hint;
  /** once the item is done; `last` is the last try, null when there was none */
  correction(check: Check, last: Answer | null, dialect: GameDialect): Correction;
  /** the key of the explanation the apps word */
  why(check: Check): string | null;
}

export interface HearItCheck {
  stage: HearStage;
  text: string;
  meanings: Partial<Meanings> | null;
  speaker: SpeakerId | null;
  /** the right option's place, on a picking rung */
  answer: number | null;
  /** the recording's public address, which an app that knows the answer may play, and keep, in place of the round's own clip */
  audio?: string | null;
}

function heard(check: HearItCheck, answer: HearItAnswer, dialect: GameDialect): HearVerdict {
  if (check.stage === 'type') return 'text' in answer ? typedVerdict(answer.text, check.text, dialect) : 'wrong';
  return 'choice' in answer && answer.choice === check.answer ? 'right' : 'wrong';
}

export const hearItJudge: SoloJudge<HearItCheck, HearItAnswer, HearItHint, HearItCorrection> = {
  check: ({ stage, text, meanings, speaker, answer, audio }) => ({ stage, text, meanings, speaker, answer, audio }),
  grade: (check, answer, dialect) => heard(check, answer, dialect) !== 'wrong',
  hint: (check, answer, dialect) => ('text' in answer ? { struck: null, right: wordsInPlace(answer.text, check.text, dialect) } : { struck: answer.choice, right: null }),
  correction: (check, last, dialect) => ({
    text: check.text,
    meanings: check.meanings,
    verdict: last ? heard(check, last, dialect) : 'wrong',
    choice: check.answer,
    speaker: check.speaker,
  }),
  why: (check) => check.stage,
};

export interface SentenceCheck {
  ku: string;
  tiles: string[];
  /** the orders shown as right, and what grading accepts: those, then any other accepted wording */
  orders: string[];
  accepted: string[];
  rung: SentenceRung;
  /** what each word of `ku` means, where an approved source says */
  glosses: Array<Partial<Meanings> | null>;
}

/** The words a line of tiles says. */
function laid(check: SentenceCheck, answer: SentenceAnswer): string[] | null {
  if (new Set(answer.order).size !== answer.order.length) return null;
  const words = answer.order.map((i) => check.tiles[i]);
  return words.every((w): w is string => typeof w === 'string') ? words : null;
}

function built(check: SentenceCheck, answer: SentenceAnswer): boolean {
  const words = laid(check, answer);
  return words !== null && gradeAnswer({ type: 'translate', accepted: check.accepted }, { text: words.join(' ') }).accepted;
}

function astray(check: SentenceCheck, answer: SentenceAnswer, dialect: GameDialect): number | null {
  const words = laid(check, answer);
  return words ? firstMisplaced(words, check.orders, dialect) : 0;
}

export const sentenceJudge: SoloJudge<SentenceCheck, SentenceAnswer, SentenceHint, SentenceCorrection> = {
  check: ({ ku, tiles, orders, accepted, rung, glosses }) => ({ ku, tiles, orders, accepted, rung, glosses }),
  grade: built,
  hint: (check, answer, dialect) => ({ firstWrong: astray(check, answer, dialect) }),
  correction: (check, last, dialect) => ({
    answer: check.ku,
    words: gameWords(check.ku).map((word, i) => ({ word, meanings: check.glosses[i] ?? null })),
    firstWrong: last === null ? 0 : built(check, last) ? null : astray(check, last, dialect),
  }),
  why: (check) => check.rung,
};

export interface MemoryCheck {
  /** the vanished words, by gap */
  hidden: Array<{ term: string; meanings: Partial<Meanings> | null }>;
  /** what the passage gives way to once it has been studied */
  parts: MemoryPart[];
  tiles: string[] | null;
  why: MemoryWhy;
  /** the passage in other languages, for after it is done */
  meanings?: Partial<Meanings> | null;
}

/** How each gap's word was given back: from tiles it is the word or not; typed, a slip of a mark is a typo. */
function returned(check: MemoryCheck, answer: MemoryThiefAnswer, dialect: GameDialect): MemoryVerdict[] {
  return check.hidden.map(({ term }, n) => {
    const given = answer.gaps[n] ?? '';
    if (check.tiles) return sameInDialect(given, term, dialect) ? 'right' : 'wrong';
    return typedVerdict(given, term, dialect);
  });
}

export const memoryJudge: SoloJudge<MemoryCheck, MemoryThiefAnswer, MemoryThiefHint, MemoryThiefCorrection> = {
  check: ({ hidden, parts, tiles, why, meanings }) => ({ hidden: hidden.map((h) => ({ term: h.term, meanings: h.meanings })), parts, tiles, why, meanings }),
  grade: (check, answer, dialect) => returned(check, answer, dialect).every((v) => v !== 'wrong'),
  hint: (check, answer, dialect) => ({ wrong: returned(check, answer, dialect).flatMap((v, n) => (v === 'wrong' ? [n] : [])) }),
  correction: (check, last, dialect) => {
    const verdicts = last ? returned(check, last, dialect) : null;
    return {
      words: check.hidden.map(({ term, meanings }, n) => ({
        gap: n,
        term,
        meanings,
        given: last ? (last.gaps[n] ?? '') : null,
        verdict: verdicts?.[n] ?? 'wrong',
      })),
      passage: check.meanings ?? null,
    };
  },
  why: (check) => check.why,
};

/** A studied passage once its words have vanished: its gaps and tiles, and the passage no more. */
export const passageTaken = (view: MemoryThiefItemView, { parts, tiles }: Pick<MemoryCheck, 'parts' | 'tiles'>): MemoryThiefItemView => ({
  ...view,
  phase: 'restore',
  text: null,
  parts,
  tiles,
});

export interface ProverbCheck {
  mode: ProverbRoundMode;
  /** the right option's place */
  answer: number;
  slug: string;
  text: string;
  locale: AppLocale;
  translation: string;
  meaning: string;
}

export const proverbJudge: SoloJudge<ProverbCheck, ProverbRoundAnswer, ProverbRoundHint, ProverbRoundCorrection> = {
  check: ({ mode, answer, slug, text, locale, translation, meaning }) => ({ mode, answer, slug, text, locale, translation, meaning }),
  grade: (check, answer) => answer.choice === check.answer,
  hint: (_check, answer) => ({ struck: answer.choice }),
  correction: ({ answer, slug, text, locale, translation, meaning }) => ({ choice: answer, slug, text, locale, translation, meaning }),
  why: (check) => check.mode,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJudge = SoloJudge<any, any, any, any>;

/** The games an app can judge itself. Detective is not one: its hints and its case board are the server's. */
const JUDGES: Readonly<Record<string, AnyJudge>> = {
  'hear-it': hearItJudge,
  'build-sentence': sentenceJudge,
  'memory-thief': memoryJudge,
  'proverb-meaning': proverbJudge,
  'proverb-situation': proverbJudge,
  'proverb-complete': proverbJudge,
};

export const soloJudge = (game: string): AnyJudge | null => JUDGES[game] ?? null;
