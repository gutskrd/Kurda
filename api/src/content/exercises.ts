import { z } from 'zod';
import {
  ASKS_BY_TYPE,
  CONVERSATION_ID,
  CONVERSATION_LIMITS as CONV,
  GAP,
  SPEAKERS,
  WORD_PICTURES,
  conversationSpeaker,
  learnerPart,
  lessonAudioKey,
  splitGap,
  type AnswerCheck,
  type CheckResult,
  type ConversationPayload,
  type ExerciseAsk,
  type LessonLang,
  answerSchemas,
  gradeAnswer,
  gradingKey,
  pairsText,
  PUNCTUATION,
} from '@kurda/shared';
import type { ExerciseType } from './repository.js';

/**
 * Exercise payload schemas and server-side answer checkers. The client never decides correctness: authoring and import
 * validate payloads against these schemas, and lesson submission grades with `checkAnswer` on the server.
 */

// ---------- payload schemas (authoring-time) ----------

/**
 * The Kurdish a learner should hear for this item where the payload does not show it (a multiple-choice item's Kurdish
 * may be in the prompt or the options). Every type takes it; the audio studio asks for a recording of it
 * (`lessonAudioTargets` in @kurda/shared).
 */
const say = z.string().min(1).max(300).optional();

/**
 * Who should record this item's Kurdish: the character whose recording plays (`SPEAKERS`). The audio studio lists the
 * item for them (`plannedSpeaker`) so a voice actor can record a character's lines in a row. It is only the plan; the
 * recording itself says who is heard, so nothing sent to learners carries it. A conversation has no `voice`: each line
 * belongs to its part's character.
 */
const voice = z.enum(SPEAKERS, { error: 'must be hevalo, hamo or xezo' }).optional();

/**
 * What the item asks (`ExerciseAsk`), which sets its headline in the apps. With it, `prompt` holds only the line (the
 * Kurdish, or the English to put into Kurdish); without it, the prompt is the whole question as for the type's default.
 */
const askOf = (type: keyof typeof ASKS_BY_TYPE) => z.enum(ASKS_BY_TYPE[type] as [ExerciseAsk, ...ExerciseAsk[]]).optional();

/** A few words of context beside the line, where the line alone could be read two ways ("to two people"). */
const cue = z.string().min(1).max(60).optional();

/** The words the item brings in for the first time, each with its meaning: the apps mark them new. */
const newWords = z
  .array(z.object({ ku: z.string().min(1).max(60), en: z.string().min(1).max(80) }))
  .min(1)
  .max(6)
  .optional();

/** A `missing` line holds one gap, and the line it was cut from, when it is said, is the line with its answer in the gap. */
function checkGap(line: string, answers: readonly string[], whole: string | undefined, ctx: z.RefinementCtx): void {
  const gap = splitGap(line);
  if (!gap) {
    ctx.addIssue({ code: 'custom', path: ['prompt'], message: `a missing-word line holds exactly one ${GAP}` });
    return;
  }
  if (whole !== undefined && !answers.some((a) => lessonAudioKey(`${gap.before}${a}${gap.after}`) === lessonAudioKey(whole))) {
    ctx.addIssue({ code: 'custom', path: ['say'], message: 'is the line with its answer in the gap' });
  }
}

/** A word picture (shared art/word-pictures.ts) that shows what a cue names, drawn in its place. */
const cuePicture = z
  .string()
  .refine((id) => Object.hasOwn(WORD_PICTURES, id), { message: 'is not a word picture' })
  .optional();

export const multipleChoicePayloadSchema = z
  .object({
    say,
    voice,
    ask: askOf('multiple_choice'),
    cue,
    picture: cuePicture,
    new: newWords,
    prompt: z.string().min(1).max(500),
    options: z.array(z.string().min(1).max(200)).min(2).max(6),
    correctIndex: z.number().int().min(0),
  })
  .superRefine((p, ctx) => {
    if (p.correctIndex >= p.options.length) {
      ctx.addIssue({ code: 'custom', message: 'correctIndex must point at an option', path: ['correctIndex'] });
      return;
    }
    // a picture item's options are pictures the apps can draw
    if (p.ask === 'picture') {
      p.options.forEach((o, i) => {
        if (!Object.hasOwn(WORD_PICTURES, o)) ctx.addIssue({ code: 'custom', path: ['options', i], message: `is not a word picture: ${o}` });
      });
    }
    if (p.ask === 'missing') checkGap(p.prompt, [p.options[p.correctIndex]!], p.say, ctx);
  });

/**
 * Strict spelling: a diacritic slip (e for ê, s for ş) is not accepted, since those letters tell words apart. Off by
 * default, so beginners get the lenient "almost" (see `gradeText`).
 */
const strictSchema = z.boolean().optional();

export const translatePayloadSchema = z.object({
  say,
  voice,
  ask: askOf('translate'),
  cue,
  new: newWords,
  prompt: z.string().min(1).max(500),
  /** All accepted answers; the first is the canonical/shown correction. */
  accepted: z.array(z.string().min(1).max(300)).min(1).max(12),
  strict: strictSchema,
});

export const matchPairsPayloadSchema = z.object({
  say,
  voice,
  pairs: z
    .array(z.object({ left: z.string().min(1).max(120), right: z.string().min(1).max(120) }))
    .min(2)
    .max(8),
});

export const listeningPayloadSchema = z.object({
  say,
  voice,
  ask: askOf('listening'),
  cue,
  new: newWords,
  /**
   * CDN URL of the clip to play. Optional: a studio recording of the first accepted transcription plays instead when
   * there is one.
   */
  audioUrl: z.string().min(1).max(2000).optional(),
  /** optional on-screen hint shown alongside the audio */
  prompt: z.string().max(500).optional(),
  /** accepted transcriptions; graded diacritic-tolerantly like translate */
  accepted: z.array(z.string().min(1).max(300)).min(1).max(12),
  strict: strictSchema,
});

export const speakingPayloadSchema = z.object({
  say,
  voice,
  ask: askOf('speaking'),
  cue,
  new: newWords,
  /** what the learner is asked to say aloud */
  prompt: z.string().min(1).max(500),
  /** the target phrase, passed to the pronunciation scorer */
  reference: z.string().min(1).max(300),
  /** what the line means, in English; unwritten, it is taken from the item that asks for it (line-meanings.ts) */
  meaning: z.string().min(1).max(500).optional(),
});

export const writingPayloadSchema = z
  .object({
    say,
    voice,
    ask: askOf('writing'),
    cue,
    new: newWords,
    prompt: z.string().min(1).max(500),
    /** accepted full-text answers (a `missing` item's: the word for its gap); punctuation/case-insensitive, diacritic-tolerant */
    accepted: z.array(z.string().min(1).max(500)).min(1).max(12),
    strict: strictSchema,
  })
  .superRefine((p, ctx) => {
    if (p.ask === 'missing') checkGap(p.prompt, p.accepted, p.say, ctx);
  });

/**
 * A conversation (@kurda/shared conversation.ts): its parts, their lines in turn, then a question with one right
 * answer, asked and graded as multiple choice. `id` files the lines' recordings and stays the same across lesson
 * versions.
 *
 * Every line names a part and every part has a line (a silent part could not be recorded). Each part is one character
 * by name, and no character plays two parts. One part may be the learner's own (`learner: true`) when a character talks
 * with them: those lines are theirs to read and are never recorded, so at least one character takes part too.
 */
export const conversationPayloadSchema = z
  .object({
    id: z.string().regex(CONVERSATION_ID, 'must be 6–32 lower-case letters and digits'),
    title: z.string().min(1).max(CONV.titleMax).optional(),
    // each part is one of the characters, called by the character's own name whatever name was sent, or the learner's own
    speakers: z
      .array(
        z
          .object({
            name: z.string().max(CONV.nameMax).optional(),
            // null as well as absent: a stored payload is the parsed one, whose learner part carries `character: null`, and it is parsed again when sent
            character: z.enum(SPEAKERS, { error: 'needs a character: Hevalo, Hamo or Xezo' }).nullish(),
            learner: z.literal(true).optional(),
          })
          .superRefine((s, ctx) => {
            if (s.learner && s.character) ctx.addIssue({ code: 'custom', path: ['character'], message: 'the learner’s own part has no character' });
            if (!s.learner && !s.character) ctx.addIssue({ code: 'custom', path: ['character'], message: 'needs a character: Hevalo, Hamo or Xezo' });
          }),
      )
      .min(CONV.speakersMin)
      .max(CONV.speakersMax)
      .transform((speakers) => speakers.map((s) => (s.learner || !s.character ? learnerPart() : conversationSpeaker(s.character)))),
    lines: z
      .array(
        z.object({
          speaker: z.number().int().min(0),
          text: z.string().min(1).max(CONV.lineMax),
          en: z.string().min(1).max(CONV.translationMax).optional(),
        }),
      )
      .min(CONV.linesMin)
      .max(CONV.linesMax),
    prompt: z.string().min(1).max(CONV.promptMax),
    options: z.array(z.string().min(1).max(CONV.optionMax)).min(CONV.optionsMin).max(CONV.optionsMax),
    correctIndex: z.number().int().min(0),
  })
  .superRefine((p, ctx) => {
    if (p.correctIndex >= p.options.length) {
      ctx.addIssue({ code: 'custom', path: ['correctIndex'], message: 'correctIndex must point at an option' });
    }
    p.lines.forEach((line, i) => {
      if (line.speaker >= p.speakers.length) {
        ctx.addIssue({ code: 'custom', path: ['lines', i, 'speaker'], message: 'must be one of the speakers' });
      } else if (lessonAudioKey(line.text) === '') {
        ctx.addIssue({ code: 'custom', path: ['lines', i, 'text'], message: 'has nothing to say' });
      }
    });
    const cast = new Set<string>();
    p.speakers.forEach((speaker, i) => {
      // one character plays one part, and the learner one: who says a line is never in doubt
      const who = speaker.character ?? 'learner';
      if (cast.has(who)) {
        ctx.addIssue({ code: 'custom', path: ['speakers', i, speaker.character ? 'character' : 'learner'], message: `${speaker.character ? speaker.name : 'the learner'} already has a part` });
      }
      cast.add(who);
      if (!p.lines.some((line) => line.speaker === i)) {
        ctx.addIssue({ code: 'custom', path: ['speakers', i], message: 'says nothing: give them a line or remove them' });
      }
    });
    // the learner talks with someone: a conversation of theirs alone has nobody to hear
    if (p.speakers.every((speaker) => speaker.character === null)) {
      ctx.addIssue({ code: 'custom', path: ['speakers'], message: 'needs a character for the learner to talk with' });
    }
  });

const PAYLOAD_SCHEMAS = {
  multiple_choice: multipleChoicePayloadSchema,
  translate: translatePayloadSchema,
  match_pairs: matchPairsPayloadSchema,
  listening: listeningPayloadSchema,
  speaking: speakingPayloadSchema,
  writing: writingPayloadSchema,
  conversation: conversationPayloadSchema,
} as const;

export type MultipleChoicePayload = z.infer<typeof multipleChoicePayloadSchema>;
export type TranslatePayload = z.infer<typeof translatePayloadSchema>;
export type MatchPairsPayload = z.infer<typeof matchPairsPayloadSchema>;
export type ListeningPayload = z.infer<typeof listeningPayloadSchema>;
export type SpeakingPayload = z.infer<typeof speakingPayloadSchema>;
export type WritingPayload = z.infer<typeof writingPayloadSchema>;

export class InvalidExercisePayloadError extends Error {
  constructor(
    public readonly type: ExerciseType,
    public readonly issues: Array<{ path: string; message: string }>,
    message?: string,
  ) {
    super(message ?? `invalid ${type} payload`);
  }
}

/** Validates + returns the typed payload, or throws with per-field issues. */
export function validateExercisePayload(type: ExerciseType, payload: unknown): unknown {
  const schema = PAYLOAD_SCHEMAS[type];
  if (!schema) {
    throw new InvalidExercisePayloadError(
      type,
      [{ path: 'type', message: `unknown exercise type: ${type}` }],
      `unknown exercise type: ${type}`,
    );
  }
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new InvalidExercisePayloadError(
      type,
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

// ---------- answer schemas (submission-time) ----------

/** What a learner may send for each type, shared with the phone's offline grading (@kurda/shared lesson-grading.ts). */
export { answerSchemas };

// ---------- client-safe sanitization ----------

import { createHmac } from 'node:crypto';
import { DEV_JWT_SECRET } from '../config/env.js';

/**
 * The key the per-session shuffle uses. The seed (session id and exercise id) is sent to the client, so a plain hash
 * would let anyone recompute the authored order and the right option. Keyed with a server secret, the order is stable
 * for a session (resume and grading agree) and across instances, but not reproducible outside the server. Set from the
 * app's JWT secret at start-up.
 */
let shuffleKey: string = DEV_JWT_SECRET;

export function setShuffleKey(key: string): void {
  shuffleKey = key;
}

/**
 * A secret digest of a seed under the same server key as the shuffles: what a round's random draws start from
 * (games/draw.ts), one hash per draw. The label keeps it apart from shuffle digests.
 */
export function keyedDigest(seed: string): Buffer {
  return createHmac('sha256', shuffleKey).update(`game-draw:${seed}`).digest();
}

/**
 * Deterministic shuffle by seed, so a resumed session sees the same order. Positions depend only on index and seed,
 * never on the items, so equal-length lists shuffle alike.
 */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  return items
    .map((value, i) => ({
      value,
      key: createHmac('sha256', shuffleKey).update(`option-shuffle:${seed}:${i}`).digest('hex'),
    }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map((x) => x.value);
}

/**
 * The order a multiple-choice item's options are shown in for a seed: `displayed[i] = options[order[i]]`. Authored
 * order would leak the answer (seeded items had it first). The seed is `${sessionId}:${exerciseId}`, so the order
 * varies by session and item but is stable within a session, and grading (`checkAnswer`, same seed) maps the tapped
 * position back to the option.
 */
export function optionOrder(count: number, seed: string): number[] {
  return seededShuffle(
    Array.from({ length: count }, (_, i) => i),
    seed,
  );
}

/** The seed an exercise is delivered and graded with in a session (a lesson's, a practice session's, a placement's). */
export function exerciseSeed(sessionId: string, exerciseId: string): string {
  return `${sessionId}:${exerciseId}`;
}

/** What an item asks, its cue and the words it brings in, as the apps are sent them: only what it says. */
function asked(p: { ask?: ExerciseAsk; cue?: string; new?: Array<{ ku: string; en: string }> }): Record<string, unknown> {
  return {
    ...(p.ask ? { ask: p.ask } : {}),
    ...(p.cue ? { cue: p.cue } : {}),
    ...(p.new ? { newWords: p.new.map((w) => ({ ku: w.ku, en: w.en })) } : {}),
  };
}

/**
 * Strip the answer from a stored exercise before it goes to the client: never correctIndex or accepted, nor `voice`
 * (the recording plan; who is heard travels with each recording, lessonaudio/delivery.ts). Multiple-choice options and
 * match-pairs sides are shuffled per session with `seed` (`${sessionId}:${exerciseId}`). Match pairs is the one
 * exception: answered pair by pair, it says which meaning each card pairs with (`pairOf`); the full matching is still
 * graded here when sent.
 */
export function sanitizeExercise(
  type: ExerciseType,
  payload: unknown,
  seed: string,
): Record<string, unknown> {
  const parsed = PAYLOAD_SCHEMAS[type]?.safeParse(payload);
  if (!parsed || !parsed.success) throw new Error(`stored payload for ${type} is invalid`);

  switch (type) {
    case 'multiple_choice': {
      // the answer comes back as an index into THIS order; grading maps it
      // back with the same seed
      const p = parsed.data as MultipleChoicePayload;
      return {
        prompt: p.prompt,
        ...asked(p),
        ...(p.picture ? { cuePicture: p.picture } : {}),
        options: optionOrder(p.options.length, seed).map((i) => p.options[i]!),
      };
    }
    case 'translate': {
      const p = parsed.data as TranslatePayload;
      return { prompt: p.prompt, ...asked(p) };
    }
    case 'listening': {
      // send the audio + hint, never the transcription
      const p = parsed.data as ListeningPayload;
      return { audioUrl: p.audioUrl, prompt: p.prompt, ...asked(p) };
    }
    case 'speaking': {
      // send only the phrase to say; the reference stays server-side
      const p = parsed.data as SpeakingPayload;
      return { prompt: p.prompt, ...(p.meaning ? { meaning: p.meaning } : {}), ...asked(p) };
    }
    case 'writing': {
      const p = parsed.data as WritingPayload;
      return { prompt: p.prompt, ...asked(p) };
    }
    case 'conversation': {
      // the whole conversation is the reading; the answer is only in correctIndex
      const p = parsed.data as ConversationPayload;
      return {
        ...(p.title ? { title: p.title } : {}),
        speakers: p.speakers.map((s) => (s.learner ? { name: s.name, character: null, learner: true as const } : { name: s.name, character: s.character })),
        lines: p.lines.map((l) => (l.en ? { speaker: l.speaker, text: l.text, en: l.en } : { speaker: l.speaker, text: l.text })),
        prompt: p.prompt,
        options: optionOrder(p.options.length, seed).map((i) => p.options[i]!),
      };
    }
    case 'match_pairs': {
      // each side's order as places in `pairs`, so a card is followed to its partner by its pair, never by its text
      const p = parsed.data as MatchPairsPayload;
      const places = p.pairs.map((_, i) => i);
      const lefts = seededShuffle(places, `${seed}:L`);
      const rights = seededShuffle(places, `${seed}:R`);
      return {
        lefts: lefts.map((i) => p.pairs[i]!.left),
        rights: rights.map((i) => p.pairs[i]!.right),
        pairOf: lefts.map((i) => rights.indexOf(i)),
      };
    }
  }
}

// ---------- grading ----------

/** 'correct' | 'typo' (right word, diacritic slip) | 'wrong'. */
export type Verdict = 'correct' | 'typo' | 'wrong';

export type { CheckResult };

/** Grading's text keys and punctuation, for what reads answers the way grading does (tiles, prompt words). */
export { PUNCTUATION, gradingKey };

/**
 * What grading needs of a stored exercise (`AnswerCheck`, @kurda/shared lesson-grading.ts), the payload already in the
 * learner's language. A multiple-choice item's right option is given as its place in the order `seed` shows, so the
 * check means the same to the server and to a phone holding it for a downloaded lesson. Throws for a payload that is not
 * a valid one of its type.
 */
export function answerCheckOf(type: ExerciseType, payload: unknown, seed: string, meaningLang: LessonLang = 'en'): AnswerCheck {
  const valid = PAYLOAD_SCHEMAS[type].safeParse(payload);
  if (!valid.success) throw new Error(`stored payload for ${type} is invalid`);
  switch (type) {
    case 'multiple_choice':
    case 'conversation': {
      const p = valid.data as Pick<MultipleChoicePayload, 'options' | 'correctIndex'>;
      return { type, correct: optionOrder(p.options.length, seed).indexOf(p.correctIndex), correction: p.options[p.correctIndex]! };
    }
    case 'translate': {
      const p = valid.data as TranslatePayload;
      return { type, accepted: p.accepted, ...(p.strict ? { strict: true } : {}), ...(p.ask === 'to-english' ? { meaning: meaningLang } : {}) };
    }
    case 'listening': {
      const p = valid.data as ListeningPayload;
      return { type, accepted: p.accepted, ...(p.strict ? { strict: true } : {}) };
    }
    case 'writing': {
      const p = valid.data as WritingPayload;
      return { type, accepted: p.accepted, prompt: p.prompt, ...(p.strict ? { strict: true } : {}) };
    }
    case 'speaking':
      return { type, reference: (valid.data as SpeakingPayload).reference };
    case 'match_pairs':
      return { type, pairs: (valid.data as MatchPairsPayload).pairs.map((pair) => ({ left: pair.left, right: pair.right })) };
  }
}

/**
 * Grade one answer server-side, with the one grading function the phone uses for a downloaded lesson (`gradeAnswer`).
 * `payload` and `answer` are raw stored and submitted JSON: a malformed answer is 'wrong', never a crash. `seed` is the
 * one the exercise was delivered with (`${sessionId}:${exerciseId}`): a multiple-choice answer is a position in that
 * shuffled order. `meaningLang` is the language a to-English item's meanings are typed in, its payload already in that
 * language (content/lesson-i18n.ts `checkAnswerIn`).
 */
export function checkAnswer(type: ExerciseType, payload: unknown, answer: unknown, seed: string, meaningLang: LessonLang = 'en'): CheckResult {
  return gradeAnswer(answerCheckOf(type, payload, seed, meaningLang), answer);
}

/**
 * Exercise kinds a learner may put off without penalty: listening ("Can't listen now", or a clip that will not play)
 * and speaking ("Can't speak now", or the "skip speaking" setting), since lacking sound, a microphone or a quiet room
 * is not a wrong answer. One put off and never answered is left out of the score (`LessonSessionService.complete`,
 * `PracticeService.complete`).
 */
export const SKIPPABLE_TYPES: readonly ExerciseType[] = ['listening', 'speaking'];

/**
 * What a results screen shows for a missed exercise: the question as asked and the right answer, read from the stored
 * payload, so only ever sent once the session is over. Match pairs has no prompt; its answer is every pair.
 */
export function revealExercise(type: ExerciseType, payload: unknown): { prompt?: string; correction?: string } {
  const parsed = PAYLOAD_SCHEMAS[type]?.safeParse(payload);
  if (!parsed || !parsed.success) return {};
  switch (type) {
    case 'multiple_choice':
    case 'conversation': {
      const p = parsed.data as MultipleChoicePayload | ConversationPayload;
      return { prompt: p.prompt, correction: p.options[p.correctIndex] };
    }
    case 'translate':
    case 'writing': {
      const p = parsed.data as TranslatePayload | WritingPayload;
      return { prompt: p.prompt, correction: p.accepted[0] };
    }
    case 'listening': {
      const p = parsed.data as ListeningPayload;
      return { prompt: p.prompt, correction: p.accepted[0] };
    }
    case 'speaking': {
      const p = parsed.data as SpeakingPayload;
      return { prompt: p.prompt, correction: p.reference };
    }
    case 'match_pairs': {
      const p = parsed.data as MatchPairsPayload;
      return { correction: pairsText(p.pairs) };
    }
  }
}
