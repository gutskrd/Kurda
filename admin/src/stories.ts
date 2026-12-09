/**
 * Story authoring as data: the admin API's shapes, the editor's form, facts about the text and the live checks, kept
 * apart from the page so they test without a browser. The checks run the same `validateStory` (@kurda/shared) as the
 * API, on the story trimmed as the API trims it, so the editor shows exactly the server's problems; the API stays the
 * judge, and what it refuses comes back with its own list. Each language's translation is compared and saved on its own
 * (PUT /admin/stories/:id/translations/:locale), so a published story's translation can be fixed without unpublishing it.
 */

// What the admin API speaks, what each status allows, and the names the console shows.
export {
  AUDIO_NAME,
  CEFR_WORD,
  DIALECT_NAME,
  KIND_HINT,
  LENGTH_NAME,
  NOTE_KIND_NAME,
  REVIEW_NAME,
  SOURCE_TYPE_NAME,
  STATUS_NAME,
  TRADITION_HINT,
  TRADITION_NAME,
  TRANSLATION_LOCALES,
  TRANSLATION_REVIEW_NAME,
  availableActions,
  categoryLabel,
  cefrLabel,
  isEditable,
  levelOptions,
  needsNativeReview,
  traditionLine,
  type AdminStory,
  type AdminStoryQuestion,
  type AdminStorySummary,
  type AdminStoryVersion,
  type StoryAction,
  type StoryAudioCoverage,
  type StoryDraft,
  type StoryOrigin,
  type StoryReviewStatus,
  type StorySentenceAudio,
  type StoryStatus,
} from './story/model';

// The form, and the draft it sends.
export {
  autoSlug,
  blankForm,
  blankGloss,
  blankQuestion,
  draftFromForm,
  evidenceText,
  formFromStory,
  isDirty,
  kurdishChanged,
  looksRandomSlug,
  type GlossRow,
  type QuestionForm,
  type StoryForm,
} from './story/form';

// One language at a time.
export {
  changedBesidesTranslations,
  changedLocales,
  localeCoverage,
  localeProblems,
  localeReview,
  localeTranslationPayload,
  translatedLocales,
  translationChecks,
  withLocaleFrom,
  type LocaleCoverage,
  type LocaleTranslationPayload,
  type TranslationCheck,
} from './story/locales';

// Editing.
export { editorReducer, type EditorAction, type LibraryTextField } from './story/editing';

// The text.
export {
  bandLabel,
  bankNeeds,
  glossLocalesLeft,
  glossPlaces,
  kindTally,
  opening,
  sameTerm,
  textFacts,
  type ParagraphFacts,
  type SentenceFacts,
  type TextFacts,
} from './story/text';

// Checks, and where each problem is.
export {
  dedupeProblems,
  describePath,
  fieldId,
  fieldIdsFor,
  liveChecks,
  problemsAt,
  questionsOpenAtFirst,
  type LiveChecks,
} from './story/checks';

// The list.
export {
  DEFAULT_FILTER,
  PAGE_SIZE,
  STATUS_TABS,
  bankLabel,
  isFiltered,
  listParams,
  problemLabel,
  publishedCoverage,
  readListFilter,
  type ListFilter,
} from './story/list';
