/**
 * How an answer is graded: one function (`gradeAnswer`) for the server and for a lesson played offline on the phone, so
 * both say the same. It reads an `AnswerCheck`, which holds only what grading needs. The server builds the check from
 * the stored exercise and grades every answer with it; a downloaded lesson carries the same checks, so the phone can say
 * at once what the server says when it grades the answers again, and so does a session whose app asks for them.
 */
import { z } from 'zod';
import { englishKey } from './english-answer.js';
import { answerKey, foldDiacritics, normalizeKurdish } from './kurdish-text.js';
import { meaningKey, meaningLooseKey, meaningWordKey, type LessonLang } from './lesson-langs.js';
import type { DeliveredExercise, ExerciseType, SelfRating, Verdict } from './lesson-player.js';
import type { RecordingVoice } from './lipsync/speakers.js';

/** How the learner judged their recording: "Sounded right / Close / Try again". */
export const SELF_RATINGS = ['good', 'close', 'retry'] as const satisfies readonly SelfRating[];

/** What a learner may send for each exercise type; anything else is a wrong answer, never a crash. */
function buildAnswerSchemas() {
  return {
    multiple_choice: z.object({ choice: z.number().int().min(0) }),
    translate: z.object({ text: z.string().max(500) }),
    /** left→right pairing the learner made, as the two texts of each pair */
    match_pairs: z.object({
      matches: z
        .array(z.object({ left: z.string().max(120), right: z.string().max(120) }))
        .max(8),
    }),
    /** listening is transcription, the same shape as translate */
    listening: z.object({ text: z.string().max(500) }),
    /**
     * Speaking sends the learner's own rating after hearing their take beside the native model. The take stays on their
     * device. `audioKey` is still read from older clients that uploaded the take and sent no rating.
     */
    speaking: z.object({
      audioKey: z.string().min(1).max(300).optional(),
      selfRating: z.enum(SELF_RATINGS).optional(),
    }),
    writing: z.object({ text: z.string().max(1000) }),
    /** the answer to the question after the conversation, as a position in the order shown */
    conversation: z.object({ choice: z.number().int().min(0) }),
  } as const satisfies Record<ExerciseType, z.ZodType>;
}

type AnswerSchemas = ReturnType<typeof buildAnswerSchemas>;
let built: AnswerSchemas | undefined;

/** The answer schemas, built on first use, so a page that only shows exercises and never grades carries no validator. */
export function answerSchemas(): AnswerSchemas {
  return (built ??= buildAnswerSchemas());
}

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

/**
 * Grade one answer against its check. `answer` is the raw JSON a client sends, validated here so a malformed answer is
 * 'wrong'. A multiple-choice answer is a place in the order the learner was shown, which the check's `correct` is too.
 */
export function gradeAnswer(check: AnswerCheck, answer: unknown): CheckResult {
  const parsed = answerSchemas()[check.type].safeParse(answer);
  if (!parsed.success) return WRONG;
  switch (check.type) {
    case 'multiple_choice':
    case 'conversation': {
      const right = (parsed.data as { choice: number }).choice === check.correct;
      return { verdict: right ? 'correct' : 'wrong', accepted: right, correction: right ? undefined : check.correction };
    }
    case 'translate':
      return gradeText(check.accepted, (parsed.data as { text: string }).text, { strict: check.strict, meaning: check.meaning });
    case 'listening':
      return gradeText(check.accepted, (parsed.data as { text: string }).text, { strict: check.strict });
    case 'writing': {
      const text = (parsed.data as { text: string }).text;
      const given = gradingKey(text);
      // a prompt pasted back earns nothing, checked before the accepted answers so it cannot match one
      if (given.length > 0 && given === gradingKey(check.prompt)) return { verdict: 'wrong', accepted: false, correction: check.accepted[0] };
      return gradeText(check.accepted, text, { strict: check.strict });
    }
    case 'speaking': {
      const spoken = parsed.data as z.infer<AnswerSchemas['speaking']>;
      // neither a rating nor (from older clients) a recording: skipping is never a pass
      if (!spoken.selfRating && !spoken.audioKey) return WRONG;
      const grade = selfRatingGrade(spoken.selfRating);
      return { ...grade, correction: grade.verdict === 'correct' ? undefined : check.reference };
    }
    case 'match_pairs':
      return gradePairs(check.pairs, (parsed.data as { matches: Array<{ left: string; right: string }> }).matches);
  }
}
