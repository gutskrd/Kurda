/**
 * The shapes of the story admin's API: a story's status and origin, a story as the editor opens and lists it, the
 * list's filter, and what goes with a change (who made it, which story a save is a version of, one language's text).
 */
import type {
  CefrLevel,
  StoryAudioCoverage,
  StoryDialect,
  StoryGlossEntry,
  StoryInput,
  StoryLanguage,
  StoryLength,
  StoryMetaTranslation,
  StoryNoteInput,
  StoryNoteTranslation,
  StoryQuestionInput,
  StoryQuestionTranslation,
  StoryReflectionInput,
  StorySourceInput,
  StoryTradition,
  StoryTranslationReviewEntry,
  StoryValidation,
} from '@kurda/shared';
import type { StoryAudio } from '../lessonaudio/service.js';

export type StoryStatus = 'draft' | 'in_review' | 'published' | 'archived';
/** Which door a story came in by: written in the panel, or seeded from api/content/stories (the `source` column). */
export type StoryOrigin = 'admin' | 'starter';
export type StoryReviewStatus = 'unreviewed' | 'approved';

/** Who writes stories: whoever edits lessons and records their audio (the routes and the import command ask for it). */
export const STORY_EDITOR_ROLES = ['superadmin', 'content_editor', 'admin'] as const;

/** A story as an editor sends it: everything, every time (PUT replaces the whole draft). */
export interface StoryDraft extends StoryInput {
  slug: string;
}

/** What goes with a save besides the story: which other story it is a version of. */
export interface SaveOptions {
  /**
   * Another story's id: this one joins its translation group (the same story in another variety). Null leaves the
   * group; omitted, the group is unchanged.
   */
  sameStoryAs?: string | null;
}

export interface AdminStoryQuestion extends StoryQuestionInput {
  id: string;
}

/** Another telling of the same story, any status, for the editor's Versions section. */
export interface AdminStoryVersion {
  id: string;
  slug: string;
  title: string;
  dialect: StoryDialect;
  language: StoryLanguage;
  status: StoryStatus;
}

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
  /** the collection, teller, region or publication it comes from */
  source: string | null;
  sourceUrl: string | null;
  attributionNote: string | null;
  /** by interface language, the whole text as the editor typed it */
  translations: Record<string, string>;
  /** by interface language, the title and summary */
  metaTranslations: Record<string, StoryMetaTranslation>;
  /** open questions to think about after reading, each with its translations */
  reflections: StoryReflectionInput[];
  notes: StoryNoteInput[];
  sources: StorySourceInput[];
  /** by interface language, whether a native speaker has read its translation; a language with none is unreviewed */
  translationReview: Record<string, StoryTranslationReviewEntry>;
  cover: string | null;
  /** the editor's reading time, null for the estimate (`readingMinutes` is whichever applies) */
  readingMinutesOverride: number | null;
  status: StoryStatus;
  /** 'starter': seeded from api/content/stories, written for the app, waiting for a native speaker */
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
  /** the glossary terms that are dictionary headwords, with the entry each was linked to */
  glossaryMatches: Array<{ term: string; entryId: string; headword: string }>;
  /** the story's sentences in order with their recordings, for the editor's audio section */
  audio: StoryAudio;
  /** what would stop it being published (errors) and what is worth a look (warnings) */
  problems: StoryValidation;
}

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
  /** counts of `validateStory(…, 'publish')` problems */
  problems: { errors: number; warnings: number };
}

export interface AdminStoryFilter {
  /** matched against the title and the slug */
  q?: string;
  status?: StoryStatus;
  dialect?: StoryDialect;
  level?: number;
  category?: string;
  review?: StoryReviewStatus;
  featured?: boolean;
  limit?: number;
  offset?: number;
}

/** The admin list shows this many rows at most per page. */
export const ADMIN_LIST_MAX = 100;
export const ADMIN_LIST_DEFAULT = 50;

export interface ActionContext {
  adminId: string;
  requestId?: string | null;
  /** why, for the audit (the importer says it was the import) */
  reason?: string | null;
}

/**
 * One language of a story as an editor corrects it (PUT /admin/stories/:id/translations/:locale). Each part is
 * optional: omitted stays, null (or a null list entry) removes it. Lists line up one-to-one with the story's questions,
 * reflections and notes, so they are sent whole or not at all.
 */
export interface LocaleTranslationInput {
  /** the whole text in this language, paragraph for paragraph, headings included */
  body?: string | null;
  title?: string | null;
  summary?: string | null;
  questions?: Array<StoryQuestionTranslation | null>;
  reflections?: Array<string | null>;
  notes?: Array<StoryNoteTranslation | null>;
}
