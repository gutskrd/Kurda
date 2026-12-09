/** Every edit the story editor makes to its form, as one reducer, and the evidence that follows its words through them. */
import {
  GLOSSARY_MAX,
  MAX_OPTIONS,
  MAX_QUESTION_BANK,
  MIN_OPTIONS,
  STORY_NOTES_MAX,
  STORY_REFLECTIONS_MAX,
  STORY_SOURCES_MAX,
  storyParagraphs,
  storySentences,
  type QuestionKind,
  type StoryDialect,
  type StoryLibraryInput,
  type StoryQuestionTranslation,
  type StoryTradition,
} from '@kurda/shared';
import { autoSlug, blankGloss, blankQuestion, evidenceText, type GlossRow, type QuestionForm, type StoryForm } from './form';
import { withLocaleFrom } from './locales';

type TextField = 'title' | 'summary' | 'body';
type QuestionTextField = 'prompt' | 'promptEn' | 'explanation' | 'explanationEn';
/** The library's text fields, typed as they are (the draft trims them). */
export type LibraryTextField = 'author' | 'source' | 'sourceUrl' | 'attributionNote';

export type EditorAction =
  | { type: 'load'; form: StoryForm }
  | { type: 'text'; field: TextField; value: string }
  | { type: 'slug'; value: string }
  | { type: 'dialect'; value: StoryDialect }
  | { type: 'level'; value: number }
  | { type: 'lib/text'; field: LibraryTextField; value: string }
  | { type: 'lib/category'; value: string | null }
  | { type: 'lib/tradition'; value: StoryTradition }
  | { type: 'lib/cover'; value: string | null }
  | { type: 'lib/minutes'; value: number | null }
  | { type: 'translation'; locale: string; value: string }
  /** One language of the title or summary, a question, a reflection or a note (the Translations section). */
  | { type: 'tr/meta'; locale: string; field: 'title' | 'summary'; value: string }
  | { type: 'tr/question'; locale: string; index: number; field: 'prompt' | 'explanation'; value: string }
  | { type: 'tr/option'; locale: string; index: number; option: number; value: string }
  | { type: 'tr/reflection'; locale: string; index: number; value: string }
  | { type: 'tr/note'; locale: string; index: number; field: 'title' | 'body'; value: string }
  /** One language as the server saved it, the rest of the form left as it is. */
  | { type: 'tr/merge'; locale: string; from: StoryForm }
  | { type: 'reflection/add' }
  | { type: 'reflection/set'; index: number; value: string }
  | { type: 'reflection/remove'; index: number }
  | { type: 'note/add' }
  | { type: 'note/set'; index: number; field: 'kind' | 'title' | 'body'; value: string }
  | { type: 'note/remove'; index: number }
  | { type: 'source/add' }
  | { type: 'source/set'; index: number; field: 'title' | 'author' | 'url' | 'type' | 'note'; value: string }
  | { type: 'source/remove'; index: number }
  /** Join another story's group (its id), leave the group (null), or take the change back (undefined). */
  | { type: 'link'; sameStoryAs: string | null | undefined }
  | { type: 'gloss/add'; row?: GlossRow }
  | { type: 'gloss/remove'; index: number }
  | { type: 'gloss/set'; index: number; field: 'term' | 'en'; value: string }
  | { type: 'gloss/extra-add'; index: number; locale: string }
  | { type: 'gloss/extra-set'; index: number; locale: string; value: string }
  | { type: 'gloss/extra-remove'; index: number; locale: string }
  | { type: 'q/add'; question?: QuestionForm }
  | { type: 'q/remove'; index: number }
  | { type: 'q/move'; index: number; step: -1 | 1 }
  | { type: 'q/kind'; index: number; value: QuestionKind }
  | { type: 'q/text'; index: number; field: QuestionTextField; value: string }
  | { type: 'q/option'; index: number; option: number; value: string }
  | { type: 'q/option-add'; index: number }
  | { type: 'q/option-remove'; index: number; option: number }
  | { type: 'q/correct'; index: number; option: number }
  | { type: 'q/evidence'; index: number; paragraph: number | null }
  | { type: 'q/evidence-sentence'; index: number; sentence: number | null };

function withQuestion(form: StoryForm, index: number, fn: (q: QuestionForm) => QuestionForm): StoryForm {
  return { ...form, questions: form.questions.map((q, i) => (i === index ? fn(q) : q)) };
}

function withGloss(form: StoryForm, index: number, fn: (g: GlossRow) => GlossRow): StoryForm {
  return { ...form, glossary: form.glossary.map((g, i) => (i === index ? fn(g) : g)) };
}

function withLibrary(form: StoryForm, patch: Partial<StoryLibraryInput>): StoryForm {
  return { ...form, library: { ...form.library, ...patch } };
}

/** A question's translation into `locale` with one change; a new one starts with as many options as the question. */
function withQuestionTranslation(q: QuestionForm, locale: string, fn: (t: StoryQuestionTranslation) => StoryQuestionTranslation): QuestionForm {
  const was = q.translations[locale] ?? { prompt: '', options: q.options.map(() => '') };
  const options = q.options.map((_, i) => was.options[i] ?? '');
  return { ...q, translations: { ...q.translations, [locale]: fn({ ...was, options }) } };
}

/** A title or variety change carries the slug along while the editor has not chosen one. */
function followTitle(form: StoryForm): StoryForm {
  return form.slugEdited ? form : { ...form, slug: autoSlug(form) };
}

export function editorReducer(form: StoryForm, action: EditorAction): StoryForm {
  switch (action.type) {
    case 'load':
      return action.form;
    case 'text': {
      const next = { ...form, [action.field]: action.value };
      if (action.field === 'title') return followTitle(next);
      if (action.field === 'body') return { ...next, questions: followEvidence(form.questions, form.body, action.value) };
      return next;
    }
    case 'slug':
      // Emptied, it goes back to following the title — the way to undo an edit.
      return action.value === ''
        ? followTitle({ ...form, slugEdited: false })
        : { ...form, slug: action.value.toLowerCase().replace(/\s+/g, '-'), slugEdited: true };
    case 'dialect':
      return followTitle({ ...form, dialect: action.value });
    case 'level':
      return { ...form, level: action.value };

    case 'lib/text':
      return { ...form, library: { ...form.library, [action.field]: action.value } };
    case 'lib/category':
      return { ...form, library: { ...form.library, category: action.value } };
    case 'lib/tradition':
      return { ...form, library: { ...form.library, tradition: action.value } };
    case 'lib/cover':
      return { ...form, library: { ...form.library, cover: action.value } };
    case 'lib/minutes':
      return { ...form, library: { ...form.library, readingMinutes: action.value } };
    case 'translation':
      return { ...form, library: { ...form.library, translations: { ...form.library.translations, [action.locale]: action.value } } };
    case 'tr/meta': {
      const meta = form.library.metaTranslations ?? {};
      return withLibrary(form, { metaTranslations: { ...meta, [action.locale]: { ...meta[action.locale], [action.field]: action.value } } });
    }
    case 'tr/question':
      return withQuestion(form, action.index, (q) => withQuestionTranslation(q, action.locale, (t) => ({ ...t, [action.field]: action.value })));
    case 'tr/option':
      return withQuestion(form, action.index, (q) =>
        withQuestionTranslation(q, action.locale, (t) => ({ ...t, options: t.options.map((o, i) => (i === action.option ? action.value : o)) })),
      );
    case 'tr/reflection':
      return withLibrary(form, {
        reflections: (form.library.reflections ?? []).map((r, i) =>
          i === action.index ? { ...r, translations: { ...r.translations, [action.locale]: action.value } } : r,
        ),
      });
    case 'tr/note':
      return withLibrary(form, {
        notes: (form.library.notes ?? []).map((n, i) => {
          if (i !== action.index) return n;
          const was = n.translations?.[action.locale] ?? { title: '', body: '' };
          return { ...n, translations: { ...n.translations, [action.locale]: { ...was, [action.field]: action.value } } };
        }),
      });
    case 'tr/merge':
      return withLocaleFrom(form, action.from, action.locale);
    case 'reflection/add':
      return (form.library.reflections ?? []).length >= STORY_REFLECTIONS_MAX
        ? form
        : withLibrary(form, { reflections: [...(form.library.reflections ?? []), { text: '', translations: {} }] });
    case 'reflection/set':
      return withLibrary(form, { reflections: (form.library.reflections ?? []).map((r, i) => (i === action.index ? { ...r, text: action.value } : r)) });
    case 'reflection/remove':
      return withLibrary(form, { reflections: (form.library.reflections ?? []).filter((_, i) => i !== action.index) });
    case 'note/add':
      return (form.library.notes ?? []).length >= STORY_NOTES_MAX
        ? form
        : withLibrary(form, { notes: [...(form.library.notes ?? []), { kind: 'legend', title: '', body: '', translations: {} }] });
    case 'note/set':
      return withLibrary(form, { notes: (form.library.notes ?? []).map((n, i) => (i === action.index ? { ...n, [action.field]: action.value } : n)) });
    case 'note/remove':
      return withLibrary(form, { notes: (form.library.notes ?? []).filter((_, i) => i !== action.index) });
    case 'source/add':
      return (form.library.sources ?? []).length >= STORY_SOURCES_MAX
        ? form
        : withLibrary(form, { sources: [...(form.library.sources ?? []), { title: '', type: 'oral' }] });
    case 'source/set':
      return withLibrary(form, { sources: (form.library.sources ?? []).map((src, i) => (i === action.index ? { ...src, [action.field]: action.value } : src)) });
    case 'source/remove':
      return withLibrary(form, { sources: (form.library.sources ?? []).filter((_, i) => i !== action.index) });
    case 'link': {
      const rest = { ...form };
      delete rest.sameStoryAs;
      return action.sameStoryAs === undefined ? rest : { ...rest, sameStoryAs: action.sameStoryAs };
    }

    case 'gloss/add':
      return form.glossary.length >= GLOSSARY_MAX
        ? form
        : { ...form, glossary: [...form.glossary, action.row ?? blankGloss()] };
    case 'gloss/remove':
      return { ...form, glossary: form.glossary.filter((_, i) => i !== action.index) };
    case 'gloss/set':
      return withGloss(form, action.index, (g) => ({ ...g, [action.field]: action.value }));
    case 'gloss/extra-add':
      return withGloss(form, action.index, (g) =>
        action.locale === 'en' || g.extra.some((e) => e.locale === action.locale)
          ? g
          : { ...g, extra: [...g.extra, { locale: action.locale, text: '' }] },
      );
    case 'gloss/extra-set':
      return withGloss(form, action.index, (g) => ({
        ...g,
        extra: g.extra.map((e) => (e.locale === action.locale ? { ...e, text: action.value } : e)),
      }));
    case 'gloss/extra-remove':
      return withGloss(form, action.index, (g) => ({ ...g, extra: g.extra.filter((e) => e.locale !== action.locale) }));

    case 'q/add':
      return form.questions.length >= MAX_QUESTION_BANK
        ? form
        : { ...form, questions: [...form.questions, action.question ?? blankQuestion()] };
    case 'q/remove':
      return { ...form, questions: form.questions.filter((_, i) => i !== action.index) };
    case 'q/move': {
      const to = action.index + action.step;
      if (to < 0 || to >= form.questions.length) return form;
      const questions = [...form.questions];
      [questions[action.index], questions[to]] = [questions[to]!, questions[action.index]!];
      return { ...form, questions };
    }
    case 'q/kind':
      return withQuestion(form, action.index, (q) => ({ ...q, kind: action.value }));
    case 'q/text':
      return withQuestion(form, action.index, (q) => ({ ...q, [action.field]: action.value }));
    case 'q/option':
      return withQuestion(form, action.index, (q) => ({
        ...q,
        options: q.options.map((o, i) => (i === action.option ? action.value : o)),
      }));
    case 'q/option-add':
      return withQuestion(form, action.index, (q) =>
        q.options.length >= MAX_OPTIONS ? q : { ...q, options: [...q.options, ''] },
      );
    case 'q/option-remove':
      return withQuestion(form, action.index, (q) => {
        if (q.options.length <= MIN_OPTIONS) return q;
        const correctIndex =
          q.correctIndex === action.option ? -1 : q.correctIndex > action.option ? q.correctIndex - 1 : q.correctIndex;
        return { ...q, options: q.options.filter((_, i) => i !== action.option), correctIndex };
      });
    case 'q/correct':
      return withQuestion(form, action.index, (q) => ({ ...q, correctIndex: action.option }));
    case 'q/evidence':
      // A sentence index means nothing in another paragraph.
      return withQuestion(form, action.index, (q) =>
        q.evidenceParagraph === action.paragraph
          ? q
          : {
              ...q,
              evidenceParagraph: action.paragraph,
              evidenceSentence: null,
              evidenceQuote: evidenceText(storyParagraphs(form.body), action.paragraph, null),
            },
      );
    case 'q/evidence-sentence':
      return withQuestion(form, action.index, (q) => ({
        ...q,
        evidenceSentence: action.sentence,
        evidenceQuote: evidenceText(storyParagraphs(form.body), q.evidenceParagraph, action.sentence),
      }));
  }
}

interface Place {
  p: number;
  s: number;
}

/** Of `places`, the one nearest `from` — paragraphs away first, then sentences — or null. */
function nearest<T extends Place>(places: readonly T[], from: Place): T | null {
  const away = (c: Place): number => Math.abs(c.p - from.p) * 10_000 + Math.abs(c.s - from.s);
  return places.reduce<T | null>((best, c) => (best === null || away(c) < away(best) ? c : best), null);
}

/**
 * Moves each question's evidence with its words after a text change. Evidence is stored as places (paragraph 3,
 * sentence 2), so a split, join or insertion above it would silently point at another sentence. It follows the whole
 * paragraph if that only moved, else the sentence as it read a keystroke ago or when chosen; where the words
 * themselves changed it stays put, and `liveChecks` asks for a look.
 */
function followEvidence(questions: QuestionForm[], before: string, after: string): QuestionForm[] {
  const was = storyParagraphs(before);
  const now = storyParagraphs(after);
  if (was.length === now.length && was.every((text, i) => text === now[i])) return questions;
  let nowSentences: Array<Place & { text: string }> | null = null;
  const sentences = (): Array<Place & { text: string }> =>
    (nowSentences ??= now.flatMap((text, p) => storySentences(text).map((sentence, s) => ({ p, s, text: sentence }))));

  return questions.map((q) => {
    const p = q.evidenceParagraph;
    const s = q.evidenceSentence;
    const paragraph = p === null ? undefined : was[p];
    if (p === null || paragraph === undefined || now[p] === paragraph) return q;
    const from = { p, s: s ?? 0 };

    // The paragraph, unchanged, somewhere else: others came or went before it.
    const words = s === null ? [paragraph, q.evidenceQuote] : [paragraph];
    for (const w of words) {
      const moved = w ? nearest(now.flatMap((text, i) => (text === w ? [{ p: i, s: 0 }] : [])), from) : null;
      if (moved) return { ...q, evidenceParagraph: moved.p };
    }
    if (s === null) return q;

    // The paragraph itself changed: find the sentence — in another paragraph
    // only when paragraphs were split, joined, added or taken out, so editing
    // a sentence said twice does not send its question to the other one.
    const sentence = storySentences(paragraph)[s];
    if (sentence === undefined) return q;
    if (sentences().some((c) => c.p === p && c.s === s && c.text === sentence)) return q;
    const anywhere = was.length !== now.length;
    for (const w of [sentence, q.evidenceQuote]) {
      const found = w ? nearest(sentences().filter((c) => c.text === w && (anywhere || c.p === p)), from) : null;
      if (found) return { ...q, evidenceParagraph: found.p, evidenceSentence: found.s };
    }
    return q;
  });
}
