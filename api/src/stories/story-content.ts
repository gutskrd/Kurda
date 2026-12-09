/**
 * A story's content as it is stored and compared: tidied before it is checked, kept where an older editor left a part
 * out, and compared whole or one interface language at a time to tell whether a change touched what a reviewer read.
 */
import {
  tidyQuestionTranslations,
  tidyStoryCompanions,
  type StoryInput,
  type StoryQuestionInput,
  type StoryTranslationReviewEntry,
  type StoryValidation,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';

export function trimmedOrNull(v: string | null | undefined): string | null {
  const t = typeof v === 'string' ? v.trim() : '';
  return t ? t : null;
}

/**
 * What is stored: titles, options and translations trimmed, empty optional fields as null, one kind of line ending,
 * blank translations dropped. Validation runs on this, so what is checked is what is saved. Client-sent gloss
 * dictionary links are dropped; the server resolves them on save.
 */
export function tidyStory<T extends StoryInput>(story: T): T {
  const translations: Record<string, string> = {};
  for (const [locale, text] of Object.entries(story.translations ?? {})) {
    const t = typeof text === 'string' ? text.replace(/\r\n?/g, '\n').trim() : '';
    if (t) translations[locale] = t;
  }
  return {
    ...story,
    language: story.language ?? 'ku',
    title: story.title.trim(),
    summary: trimmedOrNull(story.summary),
    body: story.body.replace(/\r\n?/g, '\n').trim(),
    glossary: story.glossary.map((entry) => {
      const meanings: Record<string, string> = {};
      for (const [locale, meaning] of Object.entries(entry.meanings)) {
        const t = typeof meaning === 'string' ? meaning.trim() : '';
        if (t) meanings[locale] = t;
      }
      return { term: entry.term.trim(), meanings: { ...meanings, en: meanings.en ?? '' } };
    }),
    questions: story.questions.map((q) => ({
      ...q,
      prompt: q.prompt.trim(),
      promptEn: trimmedOrNull(q.promptEn),
      options: q.options.map((o) => o.trim()),
      explanation: trimmedOrNull(q.explanation),
      explanationEn: trimmedOrNull(q.explanationEn),
      evidenceParagraph: q.evidenceParagraph ?? null,
      evidenceSentence: q.evidenceSentence ?? null,
      translations: tidyQuestionTranslations(q.translations),
    })),
    category: trimmedOrNull(story.category),
    tradition: (story.tradition ?? 'original').trim(),
    author: trimmedOrNull(story.author),
    source: trimmedOrNull(story.source),
    sourceUrl: trimmedOrNull(story.sourceUrl),
    attributionNote: trimmedOrNull(story.attributionNote),
    translations,
    cover: trimmedOrNull(story.cover),
    readingMinutes: story.readingMinutes ?? null,
    ...tidyStoryCompanions(story),
    ...(story.translationReview !== undefined ? { translationReview: story.translationReview } : {}),
  };
}

/** A map's entries in key order, for comparing two maps whatever order jsonb kept them in. */
function sorted<T>(map: Record<string, T> | null | undefined): Array<[string, T]> {
  return Object.entries(map ?? {}).sort(([a], [b]) => a.localeCompare(b));
}

/**
 * Everything of a story in one interface language, in a fixed order (text, title, summary, questions, reflections,
 * notes). Equal strings mean the same translation; any change marks the language unreviewed.
 */
export function canonicalLocale(story: StoryInput, locale: string): string {
  const meta = story.metaTranslations?.[locale];
  return JSON.stringify([
    story.translations?.[locale] ?? null,
    meta?.title ?? null,
    meta?.summary ?? null,
    story.questions.map((q) => {
      const t = q.translations?.[locale];
      return t ? [t.prompt, t.options, t.explanation ?? null] : null;
    }),
    (story.reflections ?? []).map((r) => r.translations?.[locale] ?? null),
    (story.notes ?? []).map((n) => {
      const t = n.translations?.[locale];
      return t ? [t.title, t.body] : null;
    }),
  ]);
}

/** Every interface language any part of a story is translated into. */
export function translatedLocales(story: StoryInput): string[] {
  const out = new Set<string>([...Object.keys(story.translations ?? {}), ...Object.keys(story.metaTranslations ?? {})]);
  for (const q of story.questions) for (const l of Object.keys(q.translations ?? {})) out.add(l);
  for (const r of story.reflections ?? []) for (const l of Object.keys(r.translations ?? {})) out.add(l);
  for (const n of story.notes ?? []) for (const l of Object.keys(n.translations ?? {})) out.add(l);
  return [...out].sort();
}

/**
 * The per-language review after a change: each language whose translation changed, appeared or went is unreviewed
 * again; others keep theirs. A language with nothing left keeps no entry.
 */
export function reviewAfterChange(
  before: StoryInput,
  after: StoryInput,
  review: Record<string, StoryTranslationReviewEntry> | null | undefined,
): Record<string, StoryTranslationReviewEntry> {
  const out: Record<string, StoryTranslationReviewEntry> = {};
  const now = new Set(translatedLocales(after));
  for (const locale of new Set([...translatedLocales(before), ...now, ...Object.keys(review ?? {})])) {
    if (!now.has(locale)) continue;
    const kept = review?.[locale];
    out[locale] = kept && canonicalLocale(before, locale) === canonicalLocale(after, locale) ? kept : { status: 'unreviewed' };
  }
  return out;
}

/**
 * A story's content in a fixed order (jsonb does not keep key order), for telling whether an import or save changed
 * what a reviewer read: title, summary, text, glossary (terms and meanings, not dictionary links), questions,
 * reflections, notes and their translations. Filing, attribution and sources are not content and do not undo a review.
 */
export function canonicalContent(story: StoryInput): string {
  return JSON.stringify([
    story.dialect,
    story.level,
    story.title,
    story.summary,
    story.body,
    story.glossary.map((g) => [g.term, Object.entries(g.meanings).sort(([a], [b]) => a.localeCompare(b))]),
    story.questions.map((q) => [
      q.kind,
      q.prompt,
      q.promptEn,
      q.options,
      q.correctIndex,
      q.explanation,
      q.explanationEn,
      q.evidenceParagraph,
      q.evidenceSentence,
    ]),
    sorted(story.translations),
    (story.reflections ?? []).map((r) => r.text),
    (story.notes ?? []).map((n) => [n.kind, n.title, n.body]),
    translatedLocales(story).map((locale) => [locale, canonicalLocale(story, locale)]),
  ]);
}

/**
 * Keep what a save left out from what is stored: per-language title and summary, reflections, notes, sources, and
 * question translations (only where the question's Kurdish is unchanged). An editor opened before these fields existed
 * must not delete them by saving.
 */
export function keepUnsent<T extends StoryInput>(input: T, stored: StoryInput): T {
  const same = (a: StoryQuestionInput, b: StoryQuestionInput | undefined): boolean =>
    b !== undefined && a.prompt.trim() === b.prompt.trim() && JSON.stringify(a.options.map((o) => o.trim())) === JSON.stringify(b.options.map((o) => o.trim()));
  return {
    ...input,
    metaTranslations: input.metaTranslations ?? stored.metaTranslations,
    reflections: input.reflections ?? stored.reflections,
    notes: input.notes ?? stored.notes,
    sources: input.sources ?? stored.sources,
    questions: input.questions.map((q, i) =>
      q.translations !== undefined ? q : { ...q, translations: same(q, stored.questions[i]) ? (stored.questions[i]!.translations ?? {}) : {} },
    ),
  };
}

/** The 422 a story with problems is refused with, carrying every problem and its path. */
export function invalid(validation: StoryValidation): AppError {
  const n = validation.errors.length;
  return new AppError('INVALID', 422, `the story has ${n} problem${n === 1 ? '' : 's'} to fix first`, validation);
}
