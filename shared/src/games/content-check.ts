/**
 * What a `game_content` row must hold before it is stored: one schema per kind (zod, built on first use), and the rules a
 * schema cannot see. The server and the admin panel check rows; the apps only play them, so nothing they use stands here.
 */
import { z } from 'zod';
import { SPEAKERS } from '../lipsync/speakers.js';
import { APP_LOCALE_CODES, type AppLocale } from '../locales.js';
import { LORE_COUNTS, LORE_LIMITS, LORE_TRADITIONS, PROVERB_THEMES, RIDDLE_CATEGORIES, RIDDLE_DIFFICULTIES } from '../lore.js';
import { isHttpsUrl } from '../sanitize.js';
import { EVIDENCE_KINDS, GAME_SLUG_PATTERN, PASSAGE_HIDDEN, SENTENCE_WORDS, type GameContentKind, type Meanings } from './content.js';
import { DETECTIVE_SUSPECT_ICONS } from './detective/rules.js';
import { GAME_DIALECTS, fitsDialect, foldForDialect, gameWords, type GameDialect } from './dialect.js';
import { WHO_AM_I_MAX_SOMETIMES } from './who-am-i/game.js';

function build() {
  const kurdish = (max: number) => z.string().trim().min(1, 'write the Kurdish here').max(max, `keep it to ${max} characters`);
  const plain = (max: number) => z.string().trim().min(1, 'fill this in').max(max, `keep it to ${max} characters`);
  const slug = z.string().regex(GAME_SLUG_PATTERN, 'use 2–40 lower-case letters, digits and dashes');
  const perLocale = (max: number) =>
    Object.fromEntries(APP_LOCALE_CODES.map((code) => [code, plain(max).optional()])) as Record<AppLocale, z.ZodOptional<z.ZodString>>;
  // English is required, since every other language falls back to it.
  const meanings = z.strictObject({ ...perLocale(400), en: plain(400) }) as unknown as z.ZodType<Meanings>;
  // A translation that may be missing altogether, but is never empty when present.
  const someMeanings = (max: number) =>
    z.strictObject(perLocale(max)).refine((m) => Object.values(m).some((v) => typeof v === 'string' && v !== ''), {
      message: 'give at least one language',
    }) as unknown as z.ZodType<Partial<Record<AppLocale, string>>>;
  const origin = z.strictObject({ type: z.enum(['lesson', 'conversation', 'story']), ref: plain(160) });

  const sentence = z.strictObject({
    ku: kurdish(240),
    meanings,
    /** every other word order the sentence is right in, each with the same words as `ku` */
    orders: z.array(kurdish(240)).max(11).default([]),
    /** what single words of it mean, for the correction after a round */
    glosses: z.array(z.strictObject({ word: kurdish(60), meanings })).max(SENTENCE_WORDS.max).default([]),
    origin: origin.optional(),
  });

  const passage = z.strictObject({
    title: kurdish(160).optional(),
    text: kurdish(2400),
    /** the whole passage in other languages, for after the round */
    translation: someMeanings(2400).optional(),
    /** the words that dissolve, each as written in the text */
    hidden: z.array(z.strictObject({ term: kurdish(60), meanings })).min(PASSAGE_HIDDEN.min).max(PASSAGE_HIDDEN.max),
    origin: origin.optional(),
  });

  const caseFile = z
    .strictObject({
      title: meanings,
      intro: meanings,
      /** each with the character drawn as their portrait, when one of the app's characters plays them, or the icon of an animal or a thing */
      suspects: z
        .array(z.strictObject({ id: slug, name: plain(60), about: meanings, portrait: z.enum(SPEAKERS).optional(), icon: z.enum(DETECTIVE_SUSPECT_ICONS).optional() }))
        .min(2)
        .max(6),
      evidence: z
        .array(
          z.strictObject({
            id: slug,
            kind: z.enum(EVIDENCE_KINDS),
            ku: kurdish(400),
            meanings,
            speaker: z.enum(SPEAKERS).optional(),
            /** the suspect it comes from, when it is theirs */
            from: slug.optional(),
            /** the lesson-audio key of its recording, when it has one */
            recording: plain(200).optional(),
            origin: origin.optional(),
          }),
        )
        .min(3)
        .max(16),
      steps: z
        .array(
          z.strictObject({
            prompt: meanings,
            options: z.array(meanings).min(2).max(4),
            correctIndex: z.number().int().min(0),
            /** the evidence that proves the answer, shown when the solution is walked back */
            evidence: z.array(slug).min(1).max(6),
          }),
        )
        .min(1)
        .max(6),
      culprit: slug,
      solution: meanings,
      hints: z.array(meanings).max(3).default([]),
    })
    .superRefine((c, ctx) => {
      const suspects = new Set(c.suspects.map((s) => s.id));
      const evidence = new Set(c.evidence.map((e) => e.id));
      if (suspects.size !== c.suspects.length) ctx.addIssue({ code: 'custom', path: ['suspects'], message: 'two suspects share an id' });
      if (evidence.size !== c.evidence.length) ctx.addIssue({ code: 'custom', path: ['evidence'], message: 'two pieces of evidence share an id' });
      if (!suspects.has(c.culprit)) ctx.addIssue({ code: 'custom', path: ['culprit'], message: 'the culprit must be one of the suspects' });
      c.evidence.forEach((e, i) => {
        if (e.from !== undefined && !suspects.has(e.from)) ctx.addIssue({ code: 'custom', path: ['evidence', i, 'from'], message: 'not one of the suspects' });
      });
      c.steps.forEach((s, i) => {
        if (s.correctIndex >= s.options.length) ctx.addIssue({ code: 'custom', path: ['steps', i, 'correctIndex'], message: 'must point at an option' });
        s.evidence.forEach((id, j) => {
          if (!evidence.has(id)) ctx.addIssue({ code: 'custom', path: ['steps', i, 'evidence', j], message: 'no evidence has this id' });
        });
      });
    });

  const wordCategory = z.strictObject({ slug, ku: kurdish(60), meanings });
  const wordCard = z.strictObject({
    word: kurdish(60),
    meanings,
    category: slug,
    /** what the impostor is told instead of the word: the category in Kurdish, with its meaning */
    hint: z.strictObject({ ku: kurdish(80), meanings }),
    /** other forms of the word a clue may not say either (plurals, the ezafe); common endings are caught anyway */
    forms: z.array(kurdish(60)).max(12).default([]),
    /** a word close to this one but not it (a cat for a dog), dealt to the odd one out in a round where they get their own word */
    twin: kurdish(60).optional(),
  });
  const identity = z.strictObject({
    word: kurdish(60),
    meanings,
    category: slug,
    /**
     * Facts by key ("four-legs": true) for the question templates: yes, no, or "sometimes" where either is honest; a
     * missing fact is never asked of this card.
     */
    facts: z
      .record(slug, z.union([z.boolean(), z.literal('sometimes')]))
      .refine((f) => Object.keys(f).length >= 4, { message: 'give at least four facts' })
      .refine((f) => Object.values(f).filter((v) => v === 'sometimes').length <= WHO_AM_I_MAX_SOMETIMES, {
        message: `mark at most ${WHO_AM_I_MAX_SOMETIMES} facts as sometimes`,
      }),
  });
  const questionTemplate = z.strictObject({ ku: kurdish(160), meanings, fact: slug });

  // The collections' rows (lore.ts): where each was found, and what a reviewer should know.
  const source = z.strictObject({
    title: plain(LORE_LIMITS.sourceTitle),
    author: plain(LORE_LIMITS.sourceAuthor).optional(),
    url: plain(LORE_LIMITS.sourceUrl).refine(isHttpsUrl, { message: 'use an https:// address' }).optional(),
    note: plain(LORE_LIMITS.note).optional(),
  });
  const sources = z.array(source).max(LORE_COUNTS.sources.max).default([]);
  /** for the row's reviewers; never sent to a learner */
  const notes = plain(LORE_LIMITS.notes).optional();
  const region = plain(LORE_LIMITS.region).optional();
  const riddle = z.strictObject({
    slug,
    difficulty: z.enum(RIDDLE_DIFFICULTIES),
    category: z.enum(RIDDLE_CATEGORIES),
    tradition: z.enum(LORE_TRADITIONS),
    region,
    question: kurdish(LORE_LIMITS.question),
    /** one or two, the second nearer the answer than the first */
    hints: z.array(kurdish(LORE_LIMITS.hint)).min(LORE_COUNTS.hints.min).max(LORE_COUNTS.hints.max),
    answer: kurdish(LORE_LIMITS.answer),
    /** what else a learner may type and be right: with and without an ending, synonyms, both spellings */
    accepted: z.array(kurdish(LORE_LIMITS.answer)).min(LORE_COUNTS.accepted.min).max(LORE_COUNTS.accepted.max),
    /** related words a reasoning player might give, called close rather than wrong (never a spelling of the answer) */
    near: z.array(kurdish(LORE_LIMITS.answer)).max(LORE_COUNTS.accepted.max).optional(),
    explanation: kurdish(LORE_LIMITS.explanation),
    sources,
    notes,
  });
  const proverb = z.strictObject({
    slug,
    text: kurdish(LORE_LIMITS.proverb),
    themes: z
      .array(z.enum(PROVERB_THEMES))
      .min(LORE_COUNTS.themes.min)
      .max(LORE_COUNTS.themes.max)
      .refine((t) => new Set(t).size === t.length, { message: 'name each theme once' }),
    tradition: z.enum(LORE_TRADITIONS),
    region,
    /** other wordings: another region's, or the other variety's counterpart, each in its own variety's script */
    variants: z
      .array(z.strictObject({ text: plain(LORE_LIMITS.proverb), dialect: z.enum(GAME_DIALECTS), region, note: plain(LORE_LIMITS.note).optional() }))
      .max(LORE_COUNTS.variants.max)
      .default([]),
    /** what it means, in the row's own Kurdish, for whoever reads the app in it: they get no translation */
    meaningKu: kurdish(LORE_LIMITS.translationShort).optional(),
    /** a short scene in the row's variety with the proverb said in it */
    exampleKu: kurdish(LORE_LIMITS.example),
    sources,
    notes,
  });

  return {
    sentence,
    passage,
    case_file: caseFile,
    word_category: wordCategory,
    word_card: wordCard,
    identity,
    question_template: questionTemplate,
    riddle,
    proverb,
  } satisfies Record<GameContentKind, z.ZodType>;
}

type Schemas = ReturnType<typeof build>;
let schemas: Schemas | null = null;

/** One kind's payload schema (zod), built on first use. */
export function gameContentSchema<K extends GameContentKind>(kind: K): Schemas[K] {
  schemas ??= build();
  return schemas[kind];
}

export type SentenceContent = z.infer<Schemas['sentence']>;
export type PassageContent = z.infer<Schemas['passage']>;
export type CaseFileContent = z.infer<Schemas['case_file']>;
export type WordCategoryContent = z.infer<Schemas['word_category']>;
export type WordCardContent = z.infer<Schemas['word_card']>;
export type IdentityContent = z.infer<Schemas['identity']>;
export type QuestionTemplateContent = z.infer<Schemas['question_template']>;
export type RiddleContent = z.infer<Schemas['riddle']>;
export type ProverbContent = z.infer<Schemas['proverb']>;

/** A payload of a kind, by its kind. */
export interface GameContentByKind {
  sentence: SentenceContent;
  passage: PassageContent;
  case_file: CaseFileContent;
  word_category: WordCategoryContent;
  word_card: WordCardContent;
  identity: IdentityContent;
  question_template: QuestionTemplateContent;
  riddle: RiddleContent;
  proverb: ProverbContent;
}
export type GameContentPayload = GameContentByKind[GameContentKind];

// ---------- checking a row ----------

/** One thing wrong with a row, by the path of the field it is about. */
export interface GameContentIssue {
  path: string;
  message: string;
}

/**
 * Every Kurdish text in a payload with its path: what must be in the row's script, or for a proverb's other-variety
 * variant, in that variety's script (`dialect`).
 */
export function kurdishTexts(kind: GameContentKind, payload: GameContentPayload): Array<{ path: string; text: string; dialect?: GameDialect }> {
  const out: Array<{ path: string; text: string; dialect?: GameDialect }> = [];
  const add = (path: string, text: string | undefined, dialect?: GameDialect): void => {
    if (typeof text === 'string') out.push(dialect ? { path, text, dialect } : { path, text });
  };
  switch (kind) {
    case 'sentence': {
      const p = payload as SentenceContent;
      add('ku', p.ku);
      p.orders.forEach((o, i) => add(`orders.${i}`, o));
      p.glosses.forEach((g, i) => add(`glosses.${i}.word`, g.word));
      break;
    }
    case 'passage': {
      const p = payload as PassageContent;
      add('title', p.title);
      add('text', p.text);
      p.hidden.forEach((h, i) => add(`hidden.${i}.term`, h.term));
      break;
    }
    case 'case_file':
      (payload as CaseFileContent).evidence.forEach((e, i) => add(`evidence.${i}.ku`, e.ku));
      break;
    case 'word_category':
      add('ku', (payload as WordCategoryContent).ku);
      break;
    case 'word_card': {
      const p = payload as WordCardContent;
      add('word', p.word);
      add('hint.ku', p.hint.ku);
      (p.forms ?? []).forEach((f, i) => add(`forms.${i}`, f));
      add('twin', p.twin);
      break;
    }
    case 'identity':
      add('word', (payload as IdentityContent).word);
      break;
    case 'question_template':
      add('ku', (payload as QuestionTemplateContent).ku);
      break;
    case 'riddle': {
      const p = payload as RiddleContent;
      add('question', p.question);
      p.hints.forEach((h, i) => add(`hints.${i}`, h));
      add('answer', p.answer);
      p.accepted.forEach((a, i) => add(`accepted.${i}`, a));
      (p.near ?? []).forEach((n, i) => add(`near.${i}`, n));
      add('explanation', p.explanation);
      break;
    }
    case 'proverb': {
      const p = payload as ProverbContent;
      add('text', p.text);
      (p.variants ?? []).forEach((v, i) => add(`variants.${i}.text`, v.text, v.dialect));
      if (p.meaningKu) add('meaningKu', p.meaningKu);
      add('exampleKu', p.exampleKu);
      break;
    }
  }
  return out;
}

/** The same words in any order: what makes another order of a sentence an order rather than another sentence. */
export function sameWords(a: string, b: string, dialect: GameDialect): boolean {
  const key = (s: string) =>
    gameWords(s)
      .map((w) => foldForDialect(w, dialect))
      .sort()
      .join(' ');
  return key(a) === key(b);
}

/**
 * Whether a payload may be stored for a kind and variety: the kind's schema, then the rules a schema cannot see (every
 * Kurdish text in the row's script, a sentence's other orders made of its own words, a passage's hidden words in its text).
 * Returns the payload as stored (trimmed, defaults filled) or every issue at once.
 */
export function checkGameContent<K extends GameContentKind>(
  kind: K,
  dialect: GameDialect,
  payload: unknown,
): { ok: true; payload: GameContentByKind[K] } | { ok: false; issues: GameContentIssue[] } {
  const parsed = gameContentSchema(kind).safeParse(payload);
  if (!parsed.success) {
    return { ok: false, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) };
  }
  const data = parsed.data as GameContentByKind[K];
  const issues: GameContentIssue[] = [];
  for (const { path, text, dialect: own } of kurdishTexts(kind, data)) {
    const script = own ?? dialect;
    if (!fitsDialect(text, script)) {
      issues.push({ path, message: script === 'ckb' ? 'write this in Soranî’s Arabic script only' : 'write this in Kurmancî’s Latin letters only' });
    }
  }
  if (kind === 'riddle' || kind === 'proverb') {
    const p = data as RiddleContent | ProverbContent;
    // The slug names it in learner routes beside fixed words (/riddles/daily, /proverbs/rounds), so the variety prefix keeps them apart.
    if (!p.slug.startsWith(`${dialect}-`)) issues.push({ path: 'slug', message: `start the slug with its variety: ${dialect}-…` });
    // Nothing is presented as old without saying where it was found, and a regional form says where it is said.
    if (p.tradition !== 'new' && p.sources.length === 0) issues.push({ path: 'sources', message: 'a traditional or regional one names at least one source' });
    if (p.tradition === 'regional' && !p.region) issues.push({ path: 'region', message: 'a regional form names its region' });
  }
  if (kind === 'sentence') {
    const s = data as SentenceContent;
    const n = gameWords(s.ku).length;
    if (n < SENTENCE_WORDS.min || n > SENTENCE_WORDS.max) {
      issues.push({ path: 'ku', message: `a sentence for the tiles has ${SENTENCE_WORDS.min} to ${SENTENCE_WORDS.max} words (this has ${n})` });
    }
    s.orders.forEach((o, i) => {
      if (!sameWords(o, s.ku, dialect)) issues.push({ path: `orders.${i}`, message: 'another order uses exactly the same words as the sentence' });
    });
  }
  if (kind === 'passage') {
    const p = data as PassageContent;
    const words = new Set(gameWords(p.text).map((w) => foldForDialect(w, dialect)));
    const text = ` ${gameWords(p.text).map((w) => foldForDialect(w, dialect)).join(' ')} `;
    p.hidden.forEach((h, i) => {
      const term = foldForDialect(h.term, dialect);
      if (!words.has(term) && !text.includes(` ${term} `)) issues.push({ path: `hidden.${i}.term`, message: 'the passage does not contain this word as written' });
    });
  }
  return issues.length > 0 ? { ok: false, issues } : { ok: true, payload: data };
}

/** A row's headline for a list: its main Kurdish, else its English. */
export function contentHeadline(kind: GameContentKind, payload: GameContentPayload): string {
  switch (kind) {
    case 'sentence':
      return (payload as SentenceContent).ku;
    case 'passage': {
      const p = payload as PassageContent;
      return p.title ?? p.text.slice(0, 80);
    }
    case 'case_file':
      return (payload as CaseFileContent).title.en;
    case 'word_category':
      return (payload as WordCategoryContent).ku;
    case 'word_card':
      return (payload as WordCardContent).word;
    case 'identity':
      return (payload as IdentityContent).word;
    case 'question_template':
      return (payload as QuestionTemplateContent).ku;
    case 'riddle':
      return (payload as RiddleContent).question;
    case 'proverb':
      return (payload as ProverbContent).text;
  }
}
