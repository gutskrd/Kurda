/**
 * The editor's form: a stored story read into it, a blank one, and the draft it sends, tidied exactly as the API tidies
 * it so the editor validates what the server will.
 */
import {
  STORY_DIALECTS,
  emptyStoryLibraryInput,
  storyParagraphs,
  storySentences,
  storySlugFor,
  tidyQuestionTranslations,
  tidyStoryCompanions,
  type QuestionKind,
  type StoryDialect,
  type StoryGlossEntry,
  type StoryLibraryInput,
  type StoryQuestionTranslation,
} from '@kurda/shared';
import type { AdminStory, StoryDraft } from './model';

export interface GlossRow {
  /** Stable across reorders, for React; never sent. */
  key: string;
  term: string;
  en: string;
  /** Meanings in other interface languages, in the order the editor added them. */
  extra: Array<{ locale: string; text: string }>;
}

export interface QuestionForm {
  key: string;
  kind: QuestionKind;
  prompt: string;
  promptEn: string;
  options: string[];
  /** -1 until the editor marks one: removing the right option never quietly makes another one right. */
  correctIndex: number;
  explanation: string;
  explanationEn: string;
  evidenceParagraph: number | null;
  evidenceSentence: number | null;
  /** The words the evidence pointed at when loaded or last chosen (never sent), so a change to them can be flagged. */
  evidenceQuote: string | null;
  /** The question in interface languages, as typed: options in the order of `options` (the Translations section edits them). */
  translations: Record<string, StoryQuestionTranslation>;
}

export interface StoryForm {
  dialect: StoryDialect;
  level: number;
  title: string;
  slug: string;
  /** The slug follows the title until the editor types in it; an existing story keeps its address, as links point at it. */
  slugEdited: boolean;
  /** Six fixed numbers in [0, 1) for a fallback slug's random part ("sorani-k3m9xq"), so it holds still while typing. */
  slugSeed: number[];
  summary: string;
  body: string;
  glossary: GlossRow[];
  questions: QuestionForm[];
  /**
   * How the story is filed and attributed (category, tradition, source, translations, cover, reading time), sent back
   * whole so a save never drops what another editor set. Text fields hold what was typed; the draft trims them.
   */
  library: StoryLibraryInput;
  /** A changed version group: another story's id to join, null to leave, absent for no change. Cleared after a save. */
  sameStoryAs?: string | null;
}

let nextKey = 0;
function key(prefix: string): string {
  nextKey += 1;
  return `${prefix}${nextKey}`;
}

function seeded(seed: readonly number[]): () => number {
  let i = 0;
  return () => seed[i++ % seed.length] ?? 0;
}

/**
 * The address a new story gets from its title, as the API makes it: Qelema Şîn → qelema-sin, while a Soranî title,
 * whose script a slug cannot hold, gets `sorani-` and six random characters to replace.
 */
export function autoSlug(form: Pick<StoryForm, 'title' | 'dialect' | 'slugSeed'>): string {
  return storySlugFor(form.title, form.dialect, seeded(form.slugSeed));
}

// What storySlugFor falls back to: the variety, then six characters from its alphabet (no l, o, 0 or 1).
const RANDOM_SLUG = new RegExp(`^(?:${STORY_DIALECTS.join('|')})-[a-km-np-z2-9]{6}$`);

/**
 * Whether an address has the shape of a random fallback ("sorani-k3m9xq"), so it is still noticed after a save. A real
 * six-letter word looks the same, which is fine for a warning.
 */
export function looksRandomSlug(slug: string): boolean {
  return RANDOM_SLUG.test(slug);
}

export function blankQuestion(): QuestionForm {
  return {
    key: key('q'),
    kind: 'detail',
    prompt: '',
    promptEn: '',
    options: ['', '', ''],
    correctIndex: -1,
    explanation: '',
    explanationEn: '',
    evidenceParagraph: null,
    evidenceSentence: null,
    evidenceQuote: null,
    translations: {},
  };
}

export function blankGloss(): GlossRow {
  return { key: key('g'), term: '', en: '', extra: [] };
}

export function blankForm(dialect: StoryDialect = 'kurmanci', random: () => number = Math.random): StoryForm {
  const slugSeed = Array.from({ length: 6 }, () => random());
  const form: StoryForm = {
    dialect,
    level: 1,
    title: '',
    slug: '',
    slugEdited: false,
    slugSeed,
    summary: '',
    body: '',
    glossary: [],
    questions: [],
    library: emptyStoryLibraryInput(),
  };
  return { ...form, slug: autoSlug(form) };
}

/**
 * The form for a stored story. `previous` is the form it replaces (after a
 * save): its rows' keys are kept, row for row, so what the editor had open
 * stays open.
 */
export function formFromStory(
  story: AdminStory,
  opts: { random?: () => number; previous?: StoryForm } = {},
): StoryForm {
  const random = opts.random ?? Math.random;
  const glossKeys = opts.previous?.glossary.map((g) => g.key) ?? [];
  const questionKeys = opts.previous?.questions.map((q) => q.key) ?? [];
  const paragraphs = storyParagraphs(story.body);
  return {
    dialect: story.dialect,
    level: story.level,
    title: story.title,
    slug: story.slug,
    // The story has an address already, and links may point at it.
    slugEdited: true,
    slugSeed: Array.from({ length: 6 }, () => random()),
    summary: story.summary ?? '',
    body: story.body,
    glossary: story.glossary.map((entry, i) => ({
      key: glossKeys[i] ?? key('g'),
      term: entry.term,
      en: entry.meanings.en ?? '',
      extra: Object.entries(entry.meanings)
        .filter(([locale, text]) => locale !== 'en' && typeof text === 'string')
        .map(([locale, text]) => ({ locale, text: text as string })),
    })),
    questions: story.questions.map((q, i) => ({
      key: questionKeys[i] ?? key('q'),
      kind: q.kind as QuestionKind,
      prompt: q.prompt,
      promptEn: q.promptEn ?? '',
      options: [...q.options],
      correctIndex: q.correctIndex,
      explanation: q.explanation ?? '',
      explanationEn: q.explanationEn ?? '',
      evidenceParagraph: q.evidenceParagraph,
      evidenceSentence: q.evidenceSentence,
      evidenceQuote: evidenceText(paragraphs, q.evidenceParagraph, q.evidenceSentence),
      translations: structuredClone(q.translations ?? {}),
    })),
    library: {
      language: story.language,
      category: story.category,
      tradition: story.tradition,
      author: story.author,
      source: story.source,
      sourceUrl: story.sourceUrl,
      attributionNote: story.attributionNote,
      translations: { ...story.translations },
      cover: story.cover,
      readingMinutes: story.readingMinutesOverride,
      metaTranslations: structuredClone(story.metaTranslations ?? {}),
      reflections: structuredClone(story.reflections ?? []),
      notes: structuredClone(story.notes ?? []),
      sources: structuredClone(story.sources ?? []),
    },
  };
}

/** The words evidence points at — a sentence, or a whole paragraph — or null when it points at none. */
export function evidenceText(paragraphs: readonly string[], paragraph: number | null, sentence: number | null): string | null {
  const text = paragraph === null ? undefined : paragraphs[paragraph];
  if (text === undefined) return null;
  return sentence === null ? text : (storySentences(text)[sentence] ?? null);
}

function trimmedOrNull(v: string): string | null {
  const t = v.trim();
  return t ? t : null;
}

export function tidyBody(body: string): string {
  return body.replace(/\r\n?/g, '\n').trim();
}

/** A glossary row as stored: trimmed, and a meaning left empty is no meaning (English always present). */
export function glossEntry(row: GlossRow): StoryGlossEntry {
  const meanings: Record<string, string> = {};
  for (const { locale, text } of row.extra) {
    const t = text.trim();
    if (t && locale !== 'en') meanings[locale] = t;
  }
  return { term: row.term.trim(), meanings: { ...meanings, en: row.en.trim() } };
}

/**
 * The story as it would be sent, tidied exactly as the API tidies it (trimmed, empty optional fields as null, one kind
 * of line ending), so the editor validates what the server will. Nothing is dropped, so a problem's path
 * (`questions[3].options[1]`) is the same row on screen.
 */
export function draftFromForm(form: StoryForm): StoryDraft {
  const lib = form.library;
  const translations: Record<string, string> = {};
  for (const [locale, text] of Object.entries(lib.translations)) {
    const tidy = tidyBody(text);
    // A translation left empty is no translation, not an empty one the reader would be shown.
    if (tidy) translations[locale] = tidy;
  }
  return {
    language: lib.language,
    category: lib.category === null ? null : trimmedOrNull(lib.category),
    tradition: lib.tradition,
    author: lib.author === null ? null : trimmedOrNull(lib.author),
    source: lib.source === null ? null : trimmedOrNull(lib.source),
    sourceUrl: lib.sourceUrl === null ? null : trimmedOrNull(lib.sourceUrl),
    attributionNote: lib.attributionNote === null ? null : trimmedOrNull(lib.attributionNote),
    translations,
    cover: lib.cover === null ? null : trimmedOrNull(lib.cover),
    readingMinutes: lib.readingMinutes,
    ...tidyStoryCompanions(lib),
    ...(form.sameStoryAs !== undefined ? { sameStoryAs: form.sameStoryAs } : {}),
    slug: form.slug.trim(),
    dialect: form.dialect,
    level: form.level,
    title: form.title.trim(),
    summary: trimmedOrNull(form.summary),
    body: tidyBody(form.body),
    glossary: form.glossary.map(glossEntry),
    questions: form.questions.map((q) => ({
      kind: q.kind,
      prompt: q.prompt.trim(),
      promptEn: trimmedOrNull(q.promptEn),
      options: q.options.map((o) => o.trim()),
      correctIndex: q.correctIndex,
      explanation: trimmedOrNull(q.explanation),
      explanationEn: trimmedOrNull(q.explanationEn),
      evidenceParagraph: q.evidenceParagraph,
      evidenceSentence: q.evidenceSentence,
      translations: tidyQuestionTranslations(q.translations),
    })),
  };
}

/** Whether the form says something different from what was loaded (whitespace the API trims away aside). */
export function isDirty(form: StoryForm, loaded: StoryForm): boolean {
  return JSON.stringify(draftFromForm(form)) !== JSON.stringify(draftFromForm(loaded));
}

/** The Kurdish a reviewer read, in the order the API compares it (`canonicalContent`, translations left out). */
function kurdishOf(draft: StoryDraft): string {
  return JSON.stringify([
    draft.dialect,
    draft.level,
    draft.title,
    draft.summary,
    draft.body,
    draft.glossary.map((g) => [g.term, Object.entries(g.meanings).sort(([a], [b]) => a.localeCompare(b))]),
    draft.questions.map((q) => [q.kind, q.prompt, q.promptEn, q.options, q.correctIndex, q.explanation, q.explanationEn, q.evidenceParagraph, q.evidenceSentence]),
    (draft.reflections ?? []).map((r) => r.text),
    (draft.notes ?? []).map((n) => [n.kind, n.title, n.body]),
  ]);
}

/**
 * Whether the unsaved edits touch the Kurdish a reviewer read, so that saving takes an approved story's approval away.
 * Filing, attribution and translations do not count: translations are saved language by language, keeping the approval.
 */
export function kurdishChanged(form: StoryForm, loaded: StoryForm): boolean {
  return kurdishOf(draftFromForm(form)) !== kurdishOf(draftFromForm(loaded));
}
