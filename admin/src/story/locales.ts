/**
 * One interface language of a story: which languages unsaved edits change, what saving one alone sends, how much of
 * the story each covers, and its problems. Each is saved on its own (PUT /admin/stories/:id/translations/:locale), so a
 * published story's translation can be fixed without unpublishing it.
 */
import {
  storyParagraphs,
  type StoryInput,
  type StoryNoteTranslation,
  type StoryProblem,
  type StoryQuestionTranslation,
  type StoryTranslationReviewEntry,
} from '@kurda/shared';
import { draftFromForm, tidyBody, type StoryForm } from './form';
import { TRANSLATION_LOCALES, type AdminStory, type StoryDraft } from './model';

/** Everything of a story in one interface language, as the API compares it (`canonicalLocale`). */
function localeOf(draft: StoryInput, locale: string): string {
  const meta = draft.metaTranslations?.[locale];
  return JSON.stringify([
    draft.translations?.[locale] ?? null,
    meta?.title ?? null,
    meta?.summary ?? null,
    draft.questions.map((q) => {
      const t = q.translations?.[locale];
      return t ? [t.prompt, t.options, t.explanation ?? null] : null;
    }),
    (draft.reflections ?? []).map((r) => r.translations?.[locale] ?? null),
    (draft.notes ?? []).map((n) => {
      const t = n.translations?.[locale];
      return t ? [t.title, t.body] : null;
    }),
  ]);
}

/** Every interface language some part of a story is translated into. */
export function translatedLocales(draft: StoryInput): string[] {
  const out = new Set<string>([...Object.keys(draft.translations ?? {}), ...Object.keys(draft.metaTranslations ?? {})]);
  for (const q of draft.questions) for (const l of Object.keys(q.translations ?? {})) out.add(l);
  for (const r of draft.reflections ?? []) for (const l of Object.keys(r.translations ?? {})) out.add(l);
  for (const n of draft.notes ?? []) for (const l of Object.keys(n.translations ?? {})) out.add(l);
  return [...out].sort();
}

/** The languages whose translation the unsaved edits change, in the order the editor lists them. */
export function changedLocales(form: StoryForm, loaded: StoryForm): string[] {
  const now = draftFromForm(form);
  const was = draftFromForm(loaded);
  return TRANSLATION_LOCALES.filter((locale) => localeOf(now, locale) !== localeOf(was, locale));
}

/**
 * Whether anything but translations changed: the story itself has to be saved
 * (as a whole) before one language of it can be saved alone, since that
 * language is checked against the story as it is stored.
 */
export function changedBesidesTranslations(form: StoryForm, loaded: StoryForm): boolean {
  const strip = (draft: StoryDraft): string =>
    JSON.stringify({
      ...draft,
      translations: null,
      metaTranslations: null,
      questions: draft.questions.map((q) => ({ ...q, translations: null })),
      reflections: (draft.reflections ?? []).map((r) => r.text),
      notes: (draft.notes ?? []).map((n) => ({ ...n, translations: null })),
    });
  return strip(draftFromForm(form)) !== strip(draftFromForm(loaded));
}

/**
 * What PUT /admin/stories/:id/translations/:locale takes for one language as
 * the form has it: every part, tidied, a part left empty as null (which
 * removes it), and the lists one entry per question, reflection and note.
 */
export interface LocaleTranslationPayload {
  body: string | null;
  title: string | null;
  summary: string | null;
  questions: Array<StoryQuestionTranslation | null>;
  reflections: Array<string | null>;
  notes: Array<StoryNoteTranslation | null>;
}

export function localeTranslationPayload(form: StoryForm, locale: string): LocaleTranslationPayload {
  const draft = draftFromForm(form);
  const meta = draft.metaTranslations?.[locale];
  return {
    body: draft.translations[locale] ?? null,
    title: meta?.title ?? null,
    summary: meta?.summary ?? null,
    questions: draft.questions.map((q) => q.translations?.[locale] ?? null),
    reflections: (draft.reflections ?? []).map((r) => r.translations?.[locale] ?? null),
    notes: (draft.notes ?? []).map((n) => n.translations?.[locale] ?? null),
  };
}

/**
 * `form` with one language taken from `from` (the story as the server saved
 * it): the rest of the form, unsaved edits and all, stays as it is.
 */
export function withLocaleFrom(form: StoryForm, from: StoryForm, locale: string): StoryForm {
  const put = <T>(map: Record<string, T> | undefined, source: Record<string, T> | undefined): Record<string, T> => {
    const next = { ...(map ?? {}) };
    const value = source?.[locale];
    if (value === undefined) delete next[locale];
    else next[locale] = structuredClone(value);
    return next;
  };
  const lib = form.library;
  return {
    ...form,
    questions: form.questions.map((q, i) => ({ ...q, translations: put(q.translations, from.questions[i]?.translations) })),
    library: {
      ...lib,
      translations: put(lib.translations, from.library.translations),
      metaTranslations: put(lib.metaTranslations, from.library.metaTranslations),
      reflections: (lib.reflections ?? []).map((r, i) => ({ ...r, translations: put(r.translations, from.library.reflections?.[i]?.translations) })),
      notes: (lib.notes ?? []).map((n, i) => ({ ...n, translations: put(n.translations, from.library.notes?.[i]?.translations) })),
    },
  };
}

/** How much of the story one language covers, as the Translations section summarises it. */
export interface LocaleCoverage {
  locale: string;
  /** The text: none yet, lined up with the Kurdish paragraph for paragraph, or not. */
  text: 'empty' | 'ok' | 'mismatch';
  title: boolean;
  questions: { done: number; total: number };
  reflections: { done: number; total: number };
  notes: { done: number; total: number };
  /** Whether any of it is written. */
  any: boolean;
}

export function localeCoverage(form: StoryForm, locale: string): LocaleCoverage {
  const draft = draftFromForm(form);
  const expected = storyParagraphs(draft.body).length;
  const body = draft.translations[locale];
  const n = body ? storyParagraphs(body).length : 0;
  const count = <T>(list: readonly T[], has: (item: T) => boolean) => ({ done: list.filter(has).length, total: list.length });
  return {
    locale,
    text: n === 0 ? 'empty' : n === expected ? 'ok' : 'mismatch',
    title: Boolean(draft.metaTranslations?.[locale]?.title),
    questions: count(draft.questions, (q) => q.translations?.[locale] !== undefined),
    reflections: count(draft.reflections ?? [], (r) => r.translations?.[locale] !== undefined),
    notes: count(draft.notes ?? [], (nt) => nt.translations?.[locale] !== undefined),
    any: translatedLocales(draft).includes(locale),
  };
}

/**
 * The problems that are about one language's translation and nothing else
 * (the API's own rule for what refuses a save of that language alone).
 */
export function localeProblems(problems: readonly StoryProblem[], locale: string): StoryProblem[] {
  const own = new RegExp(`^(?:(?:translations|metaTranslations)\\.${locale}|(?:questions|reflections|notes)\\[\\d+\\]\\.translations\\.${locale})(?:$|[.[])`);
  return problems.filter((p) => own.test(p.path));
}

/** A language's review as stored: unreviewed unless someone said otherwise. */
export function localeReview(story: Pick<AdminStory, 'translationReview'> | null, locale: string): StoryTranslationReviewEntry {
  return story?.translationReview?.[locale] ?? { status: 'unreviewed' };
}

export interface TranslationCheck {
  locale: string;
  text: string;
  /** blank-line-separated paragraphs in the translation. */
  paragraphs: number;
  /** Paragraphs in the body, which the translation's must match one for one. */
  expected: number;
  state: 'empty' | 'ok' | 'mismatch';
}

/** Each interface language's translation against the body's paragraphs, as the editor types, English first. */
export function translationChecks(form: Pick<StoryForm, 'body' | 'library'>): TranslationCheck[] {
  const expected = storyParagraphs(tidyBody(form.body)).length;
  return TRANSLATION_LOCALES.map((locale) => {
    const text = form.library.translations[locale] ?? '';
    const paragraphs = storyParagraphs(tidyBody(text)).length;
    return { locale, text, paragraphs, expected, state: paragraphs === 0 ? 'empty' : paragraphs === expected ? 'ok' : 'mismatch' };
  });
}
