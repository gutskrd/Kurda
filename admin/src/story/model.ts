/**
 * What the admin API speaks about a story (GET/POST/PUT /admin/stories…), what each status allows, and the names the
 * console gives the values it shows.
 */
import {
  APP_LOCALES,
  STORY_LEVELS,
  cefrOf,
  isStoryLevel,
  type CefrLevel,
  type QuestionKind,
  type SpeakerId,
  type StoryCategory,
  type StoryDialect,
  type StoryGlossEntry,
  type StoryInput,
  type StoryLanguage,
  type StoryLength,
  type StoryMetaTranslation,
  type StoryNoteInput,
  type StoryNoteKind,
  type StoryQuestionInput,
  type StoryReflectionInput,
  type StorySourceInput,
  type StorySourceType,
  type StoryTradition,
  type StoryTranslationReviewEntry,
  type StoryTranslationReviewStatus,
  type StoryValidation,
} from '@kurda/shared';

export type StoryStatus = 'draft' | 'in_review' | 'published' | 'archived';
/** 'starter': one of the stories the app shipped with, waiting for a native speaker to read and publish it. */
export type StoryOrigin = 'admin' | 'starter';
export type StoryReviewStatus = 'unreviewed' | 'approved';
export type StoryAudioCoverage = 'none' | 'partial' | 'full';

/** One sentence of the story with its recording, for the editor's audio section. */
export interface StorySentenceAudio {
  paragraph: number;
  sentence: number;
  text: string;
  key: string;
  recorded: boolean;
  url?: string;
  durationMs?: number;
  speaker?: SpeakerId | null;
  updatedAt?: string;
}

/** Another telling of the same story, in the editor's Versions section. */
export interface AdminStoryVersion {
  id: string;
  slug: string;
  title: string;
  dialect: StoryDialect;
  language: StoryLanguage;
  status: StoryStatus;
}

export interface AdminStoryQuestion extends StoryQuestionInput {
  id: string;
}

/** One story with its questions (GET /admin/stories/:id, and every write's reply). */
export interface AdminStory {
  id: string;
  slug: string;
  dialect: StoryDialect;
  language: StoryLanguage;
  level: number;
  cefr: CefrLevel | null;
  title: string;
  summary: string | null;
  body: string;
  glossary: StoryGlossEntry[];
  questions: AdminStoryQuestion[];
  category: string | null;
  tradition: StoryTradition;
  author: string | null;
  /** The collection, teller, region or publication it comes from. */
  source: string | null;
  sourceUrl: string | null;
  attributionNote: string | null;
  translations: Record<string, string>;
  /** By interface language, the title and summary. */
  metaTranslations: Record<string, StoryMetaTranslation>;
  /** Open questions to think about after reading, each with its translations. */
  reflections: StoryReflectionInput[];
  notes: StoryNoteInput[];
  sources: StorySourceInput[];
  /** By interface language, whether a native speaker has read its translation; a language with none is unreviewed. */
  translationReview: Record<string, StoryTranslationReviewEntry>;
  cover: string | null;
  /** The editor's reading time, null for the estimate (`readingMinutes` is whichever applies). */
  readingMinutesOverride: number | null;
  status: StoryStatus;
  origin: StoryOrigin;
  wordCount: number;
  length: StoryLength | null;
  readingMinutes: number;
  lockVersion: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  featured: boolean;
  featuredAt: string | null;
  reviewStatus: StoryReviewStatus;
  reviewedBy: { id: string; username: string | null } | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  translationGroup: string | null;
  versions: AdminStoryVersion[];
  /** The glossary terms that are dictionary headwords, with the entry each was linked to. */
  glossaryMatches: Array<{ term: string; entryId: string; headword: string }>;
  audio: { sentences: StorySentenceAudio[]; recorded: number; total: number };
  /** What would stop it being published (errors) and what is worth a look (warnings). */
  problems: StoryValidation;
}

/** A row of the list (GET /admin/stories). */
export interface AdminStorySummary {
  id: string;
  slug: string;
  dialect: StoryDialect;
  language: StoryLanguage;
  level: number;
  cefr: CefrLevel | null;
  title: string;
  status: StoryStatus;
  origin: StoryOrigin;
  wordCount: number;
  length: StoryLength | null;
  questionCount: number;
  lockVersion: number;
  publishedAt: string | null;
  updatedAt: string;
  category: string | null;
  tradition: StoryTradition;
  reviewStatus: StoryReviewStatus;
  featured: boolean;
  audio: StoryAudioCoverage;
  translationGroup: string | null;
  /** How many problems `validateStory(…, 'publish')` finds. */
  problems: { errors: number; warnings: number };
}

/**
 * What POST and PUT take: the whole story, every time (PUT adds `lockVersion`).
 * `sameStoryAs` only when the editor changed which story this is a version
 * of: another story's id joins its group, null leaves the group, and left out
 * the group stays as it is.
 */
export interface StoryDraft extends StoryInput {
  slug: string;
  sameStoryAs?: string | null;
}

export const DIALECT_NAME: Record<StoryDialect, string> = { kurmanci: 'Kurmancî', sorani: 'Soranî' };
export const LENGTH_NAME: Record<StoryLength, string> = { short: 'Short', medium: 'Medium', long: 'Long', saga: 'Saga' };
export const STATUS_NAME: Record<StoryStatus, string> = {
  draft: 'Draft',
  in_review: 'In review',
  published: 'Published',
  archived: 'Archived',
};
export const REVIEW_NAME: Record<StoryReviewStatus, string> = { unreviewed: 'Unreviewed', approved: 'Approved' };
export const AUDIO_NAME: Record<StoryAudioCoverage, string> = { none: 'No audio', partial: 'Partly recorded', full: 'Recorded' };

/** The word beside each CEFR letter, as the reader is shown it ("A2 · Elementary"). */
export const CEFR_WORD: Record<CefrLevel, string> = {
  A1: 'Beginner',
  A2: 'Elementary',
  B1: 'Intermediate',
  B2: 'Upper intermediate',
  C1: 'Advanced',
};

/** "A2 — Elementary" for the select; a level outside the scale (an old row) is named by its number. */
export function cefrLabel(level: number, separator = ' — '): string {
  if (!isStoryLevel(level)) return `Level ${level}`;
  const cefr = cefrOf(level);
  return `${cefr}${separator}${CEFR_WORD[cefr]}`;
}

/** The levels the select offers: the five of the scale, plus a stored one outside it so it is not quietly changed. */
export function levelOptions(current: number): Array<{ level: number; label: string }> {
  const levels: number[] = [...STORY_LEVELS];
  if (!levels.includes(current)) levels.push(current);
  return levels.map((level) => ({ level, label: cefrLabel(level) }));
}

export const TRADITION_NAME: Record<StoryTradition, string> = { traditional: 'Traditional', adapted: 'Adapted', original: 'Original' };

/** What each tradition means, in one line beside its radio. */
export const TRADITION_HINT: Record<StoryTradition, string> = {
  traditional: 'Documented folklore, retold close to a source.',
  adapted: 'Traditional material, retold freely for learners.',
  original: 'Written for learners. Never presented as folklore.',
};

/** How the reader is told where a story comes from: "Traditional tale, retold for learners". */
export function traditionLine(tradition: string): string {
  switch (tradition) {
    case 'traditional':
      return 'Traditional tale';
    case 'adapted':
      return 'Traditional tale, retold for learners';
    default:
      return 'Written for learners';
  }
}

/** A category's name for the admin (English, as the console is), or its slug while the list is not loaded. */
export function categoryLabel(categories: readonly StoryCategory[] | undefined, slug: string | null): string | null {
  if (!slug) return null;
  return categories?.find((c) => c.slug === slug)?.name.en ?? slug;
}

/** The interface languages a translation can be in, English first since it is the fallback the reader gets. */
export const TRANSLATION_LOCALES: readonly string[] = ['en', ...APP_LOCALES.map((l) => l.code).filter((c) => c !== 'en')];

/** What each kind of note is about, for the select in the editor. */
export const NOTE_KIND_NAME: Record<StoryNoteKind, string> = {
  history: 'History: what is known to have happened',
  legend: 'Legend: what is told, not recorded',
  versions: 'Versions: how the tellings differ',
  culture: 'Culture: a custom, a place or an object in it',
};

/** What each kind of source is, for the select in the editor. */
export const SOURCE_TYPE_NAME: Record<StorySourceType, string> = {
  historical: 'Historical record',
  legendary: 'Legend as collected',
  oral: 'Oral telling',
  literary: 'Literary work',
  adapted: 'Adaptation',
};

export const TRANSLATION_REVIEW_NAME: Record<StoryTranslationReviewStatus, string> = { unreviewed: 'Needs review', reviewed: 'Reviewed' };

/** What each kind of question asks, for the select in the editor. */
export const KIND_HINT: Record<QuestionKind, string> = {
  gist: 'what the story is about as a whole (a game asks it last)',
  detail: 'a fact the text states',
  vocabulary: 'what a word means here',
  sequence: 'the order things happen in',
  inference: 'what the text implies without saying it',
};

/**
 * A starter story nobody has published yet. Starters were not written by a native speaker and nothing unreviewed
 * reaches learners, so publishing one is its review; one unpublished later is not marked again.
 */
export function needsNativeReview(story: { origin: StoryOrigin; publishedAt: string | null }): boolean {
  return story.origin === 'starter' && story.publishedAt === null;
}

export type StoryAction = 'save' | 'submit' | 'publish' | 'unpublish' | 'archive' | 'delete';

/**
 * What the API allows in each status: a draft or a story in review is edited, submitted or published, a published one
 * is unpublished before editing, an archived one stays. Delete is always offered; the API refuses it (IN_USE) once a
 * game has used the story.
 */
export function availableActions(status: StoryStatus | null): StoryAction[] {
  switch (status) {
    case null:
      return ['save'];
    case 'draft':
      return ['save', 'submit', 'publish', 'archive', 'delete'];
    case 'in_review':
      return ['save', 'publish', 'archive', 'delete'];
    case 'published':
      return ['unpublish', 'archive', 'delete'];
    case 'archived':
      return ['delete'];
  }
}

export function isEditable(status: StoryStatus | null): boolean {
  return status === null || status === 'draft' || status === 'in_review';
}
