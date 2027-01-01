/**
 * How an answer is graded: one function (`gradeAnswer`) for the server and for a lesson played offline on the phone, so
 * both say the same. It reads an `AnswerCheck`, which holds only what grading needs. The server builds the check from
 * the stored exercise and grades every answer with it; a downloaded lesson carries the same checks, so the phone can say
 * at once what the server says when it grades the answers again, and so does a session whose app asks for them.
 */
import { englishKey } from './english-answer.js';
import { answerKey, foldDiacritics, normalizeKurdish } from './kurdish-text.js';
import { meaningKey, meaningLooseKey, meaningWordKey, type LessonLang } from './lesson-langs.js';
import type { DeliveredExercise, SelfRating, Verdict } from './lesson-player.js';
import type { RecordingVoice } from './lipsync/speakers.js';

/** How the learner judged their recording: "Sounded right / Close / Try again". */
export const SELF_RATINGS = ['good', 'close', 'retry'] as const satisfies readonly SelfRating[];

/** What grading needs of an exercise, and nothing the learner is not about to be told anyway. */
export type AnswerCheck =
  /** `correct` is the right option's place in the order the learner was shown; `correction` is its text */
  | { type: 'multiple_choice' | 'conversation'; correct: number; correction: string }
  /** `meaning` is set when the answer is a meaning typed in that language (a to-English item) */
  | { type: 'translate'; accepted: string[]; strict?: boolean; meaning?: LessonLang }
  | { type: 'listening'; accepted: string[]; strict?: boolean }
  /** `prompt` is kept so a prompt pasted back is never taken for an answer */
  | { type: 'writing'; accepted: string[]; strict?: boolean; prompt: string }
  | { type: 'speaking'; reference: string }
  | { type: 'match_pairs'; pairs: Array<{ left: string; right: string }> };

/** An exercise an app can judge itself: as a session shows it, with what grading needs and what plays once it is answered. */
export interface JudgedExercise extends DeliveredExercise {
  check: AnswerCheck;
  /** the native recording to hear once it is answered, as an answer graded by the server brings it */
  afterAnswer?: { modelAudioUrl: string; modelAudioVoice?: RecordingVoice };
}

/** A first answer an app judged itself, as it is sent for the server to grade and record: `ago` is how many milliseconds before the sending it was given. */
export interface GivenAnswer {
  exerciseId: string;
  answer: unknown;
  ago: number;
}

/** The longest an answer may have waited to be sent; its session is over by then. */
export const GIVEN_AGO_MAX_MS = 7 * 86_400_000;

/** The most answers one sending holds, more than any session asks. */
export const GIVEN_MAX = 60;

export interface CheckResult {
  verdict: Verdict;
  /** True when correct, and for a typo unless the item is strict (a typo counts as right with a nudge). Never true when wrong. */
  accepted: boolean;
  /** The right answer to show beside a miss. */
  correction?: string;
}

const WRONG: CheckResult = { verdict: 'wrong', accepted: false };

/**
 * Latin and Arabic-script punctuation as a regex character class: what grading reads as a space and what a word tile is
 * trimmed of.
 */
export const PUNCTUATION = String.raw`[.,!?;:"'“”‘’()¡¿…—–\-؟،؛«»]`;

const PUNCTUATION_ANYWHERE = new RegExp(PUNCTUATION, 'gu');

/** A typed answer as grading compares it: `answerKey` (NFC, lowercase, keyboard variants), then punctuation stripped and spaces collapsed. */
export function gradingKey(text: string): string {
  return answerKey(text).replace(PUNCTUATION_ANYWHERE, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Diacritic-tolerant text check. Answers compare by `gradingKey`, so case, punctuation, spacing, invisible formatting
 * and the Soranî keyboard used do not matter. An exact match with any accepted answer is correct, and so, for an English
 * answer, is one that differs only in its articles or contractions (`englishKey`). A match only after folding Kurdish
 * diacritics (ê→e, ş→s, …) is a 'typo', accepted with a nudge unless the item is strict. Otherwise wrong.
 *
 * `meaning` is the language of an answer that is a meaning rather than Kurdish. English is graded as above; any other
 * lesson language by its own rules (`meaningKey`), with its forgiven marks a 'typo' (`meaningLooseKey`).
 */
function gradeText(acceptedAnswers: readonly string[], text: string, { strict = false, meaning }: { strict?: boolean; meaning?: LessonLang } = {}): CheckResult {
  if (meaning !== undefined && meaning !== 'en') return gradeMeaning(meaning, acceptedAnswers, text, strict);
  const english = meaning === 'en';
  const answer = gradingKey(text);
  const accepted = acceptedAnswers.map(gradingKey);
  if (answer.length > 0 && accepted.includes(answer)) return { verdict: 'correct', accepted: true };
  if (english && answer.length > 0) {
    const key = englishKey(answer);
    if (key.length > 0 && accepted.some((a) => englishKey(a) === key)) return { verdict: 'correct', accepted: true };
  }
  const foldedAnswer = foldDiacritics(answer);
  const foldedAccepted = accepted.map((a) => foldDiacritics(a));
  const correction = closestAnswer(acceptedAnswers, text, (t) => foldDiacritics(gradingKey(t)).split(' '));
  if (answer.length > 0 && foldedAccepted.includes(foldedAnswer)) return { verdict: 'typo', accepted: !strict, correction };
  return { verdict: 'wrong', accepted: false, correction };
}

/**
 * The accepted answer to show as the correction: the one sharing the most words with what was given, the first on a
 * tie, so a learner who wrote a name or a word one accepted way is set beside that way rather than another.
 */
function closestAnswer(acceptedAnswers: readonly string[], given: string, words: (text: string) => string[]): string | undefined {
  const mine = new Set(words(given));
  let best = acceptedAnswers[0];
  let most = -1;
  for (const answer of acceptedAnswers) {
    const shared = new Set(words(answer).filter((w) => w !== '' && mine.has(w))).size;
    if (shared > most) [best, most] = [answer, shared];
  }
  return best;
}

/** A typed meaning in a lesson language other than English, compared as that language is (lesson-langs.ts). */
function gradeMeaning(lang: LessonLang, acceptedAnswers: readonly string[], text: string, strict: boolean): CheckResult {
  // Persian writers part and join words freely (چند تا and چندتا), so there spaces decide nothing.
  const spaced = (key: string) => (lang === 'fa' ? key.replaceAll(' ', '') : key);
  const answer = spaced(meaningKey(lang, text));
  if (answer.length > 0 && acceptedAnswers.some((a) => spaced(meaningKey(lang, a)) === answer)) return { verdict: 'correct', accepted: true };
  const loose = spaced(meaningLooseKey(lang, text));
  const correction = closestAnswer(acceptedAnswers, text, (t) => meaningKey(lang, t).split(' ').map((w) => meaningWordKey(lang, w)));
  if (loose.length > 0 && acceptedAnswers.some((a) => spaced(meaningLooseKey(lang, a)) === loose)) return { verdict: 'typo', accepted: !strict, correction };
  return { verdict: 'wrong', accepted: false, correction };
}

/**
 * A learner's rating of their own recording as a grade: good is correct, close an accepted typo, try again wrong. A
 * client that sends no rating predates the rating and gets 'typo': it recorded something nobody heard, so neither pass
 * nor fail would be true.
 */
export function selfRatingGrade(rating: SelfRating | undefined): Pick<CheckResult, 'verdict' | 'accepted'> {
  switch (rating) {
    case 'good':
      return { verdict: 'correct', accepted: true };
    case 'retry':
      return { verdict: 'wrong', accepted: false };
    case 'close':
    case undefined:
      return { verdict: 'typo', accepted: true };
  }
}

/**
 * Which of a match-pairs side's texts a submitted text is: the exact one, else the only one with the same `answerKey`;
 * null when none or ambiguous, because cards can share a key ("A" and "a", or words differing only in a final ھ and ە).
 */
function resolveCard(sent: string, cards: readonly string[]): string | null {
  const exact = normalizeKurdish(sent);
  if (cards.includes(exact)) return exact;
  const key = answerKey(sent);
  const candidates = new Set(cards.filter((card) => answerKey(card) === key));
  return candidates.size === 1 ? [...candidates][0]! : null;
}

/** Every pair of a match-pairs item, as feedback and results show the right answer. */
export function pairsText(pairs: ReadonlyArray<{ left: string; right: string }>): string {
  return pairs.map((pair) => `${pair.left} = ${pair.right}`).join(', ');
}

/** Right only when every pair made is one of the item's pairs, each used once, and all are made. */
function gradePairs(pairsIn: ReadonlyArray<{ left: string; right: string }>, matches: ReadonlyArray<{ left: string; right: string }>): CheckResult {
  const pairs = pairsIn.map((p) => ({ left: normalizeKurdish(p.left), right: normalizeKurdish(p.right) }));
  const lefts = pairs.map((p) => p.left);
  const rights = pairs.map((p) => p.right);
  const unmade = [...pairs];
  const allRight =
    matches.length === pairs.length &&
    matches.every((m) => {
      const left = resolveCard(m.left, lefts);
      const right = resolveCard(m.right, rights);
      const i = unmade.findIndex((p) => p.left === left && p.right === right);
      if (left === null || right === null || i < 0) return false;
      unmade.splice(i, 1);
      return true;
    });
  return allRight ? { verdict: 'correct', accepted: true } : { verdict: 'wrong', accepted: false, correction: pairsText(pairsIn) };
}

/** The longest text, one side of a pair, and the most pairs a learner may send. */
const ANSWER_MAX = { text: 500, writing: 1000, side: 120, pairs: 8, audioKey: 300 } as const;

// What was sent is read by hand: a validator library would have to be woken on the phone as the first answer is checked.

const partOf = (sent: unknown, name: string): unknown =>
  typeof sent === 'object' && sent !== null && !Array.isArray(sent) ? (sent as Record<string, unknown>)[name] : undefined;

const textOf = (sent: unknown, name: string, max: number): string | null => {
  const text = partOf(sent, name);
  return typeof text === 'string' && text.length <= max ? text : null;
};

function pairsOf(sent: unknown): Array<{ left: string; right: string }> | null {
  const matches = partOf(sent, 'matches');
  if (!Array.isArray(matches) || matches.length > ANSWER_MAX.pairs) return null;
  const pairs = [];
  for (const match of matches as unknown[]) {
    const left = textOf(match, 'left', ANSWER_MAX.side);
    const right = textOf(match, 'right', ANSWER_MAX.side);
    if (left === null || right === null) return null;
    pairs.push({ left, right });
  }
  return pairs;
}

/**
 * Speaking sends the learner's own rating after hearing their take beside the native model; the take stays on their
 * device. `audioKey` is still read from older clients that uploaded the take and sent no rating.
 */
function spokenOf(sent: unknown): { rating: SelfRating | undefined } | null {
  const rating = partOf(sent, 'selfRating') as SelfRating | undefined;
  const audioKey = partOf(sent, 'audioKey');
  if (rating !== undefined && !SELF_RATINGS.includes(rating)) return null;
  if (audioKey !== undefined && !textOf(sent, 'audioKey', ANSWER_MAX.audioKey)) return null;
  // Neither a rating nor a recording: skipping is never a pass.
  return rating || audioKey ? { rating } : null;
}

/**
 * Grade one answer against its check. `answer` is the raw JSON a client sends: one that is not what its exercise is
 * answered with is 'wrong', never a crash. A multiple-choice answer is a place in the order the learner was shown, which
 * the check's `correct` is too, and so is the answer to the question after a conversation.
 */
export function gradeAnswer(check: AnswerCheck, answer: unknown): CheckResult {
  switch (check.type) {
    case 'multiple_choice':
    case 'conversation': {
      const choice = partOf(answer, 'choice');
      if (!Number.isSafeInteger(choice) || (choice as number) < 0) return WRONG;
      const right = choice === check.correct;
      return { verdict: right ? 'correct' : 'wrong', accepted: right, correction: right ? undefined : check.correction };
    }
    case 'translate':
    case 'listening': {
      const text = textOf(answer, 'text', ANSWER_MAX.text);
      if (text === null) return WRONG;
      return gradeText(check.accepted, text, check.type === 'translate' ? { strict: check.strict, meaning: check.meaning } : { strict: check.strict });
    }
    case 'writing': {
      const text = textOf(answer, 'text', ANSWER_MAX.writing);
      if (text === null) return WRONG;
      const given = gradingKey(text);
      // a prompt pasted back earns nothing, checked before the accepted answers so it cannot match one
      if (given.length > 0 && given === gradingKey(check.prompt)) return { verdict: 'wrong', accepted: false, correction: check.accepted[0] };
      return gradeText(check.accepted, text, { strict: check.strict });
    }
    case 'speaking': {
      const spoken = spokenOf(answer);
      if (!spoken) return WRONG;
      const grade = selfRatingGrade(spoken.rating);
      return { ...grade, correction: grade.verdict === 'correct' ? undefined : check.reference };
    }
    case 'match_pairs': {
      const pairs = pairsOf(answer);
      return pairs ? gradePairs(check.pairs, pairs) : WRONG;
    }
  }
}
