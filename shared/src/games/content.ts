/**
 * The learning games' own content: the kinds of `game_content` row, what they share, and the shapes the apps are sent in
 * play. Games show only Kurdish a person approved: mostly from published lessons, stories and human recordings, otherwise
 * a `game_content` row a reviewer approved and an editor published (api/src/games); anything new goes in as a draft for
 * review. Every row has one variety. What a row must hold is checked in content-check.ts, apart from here so that an app
 * which only plays carries no validator.
 *
 * The view types at the end fix each game's server-to-app contract: one item, without its answer. `riddle` and `proverb`
 * belong to no game; they are the Stories collections (lore.ts), kept here to share the review workflow.
 */
import { localeDir, type AppLocale } from '../locales.js';
import type { RecordingVoice, SpeakerId } from '../lipsync/speakers.js';
import type { AdminContentTranslation } from '../lore.js';
import type { GameContentIssue, GameContentPayload } from './content-check.js';
import type { DetectiveSuspectIcon } from './detective/rules.js';
import type { GameDialect } from './dialect.js';
import type { GamesAvailability } from './solo.js';

// ---------- the kinds, and the workflow every row goes through ----------

/**
 * The kinds of row, one per thing a game needs written:
 *   sentence          Build a Sentence: a sentence, its meaning, the word orders it accepts
 *   passage           The Memory Thief: a passage and the key words that vanish from it
 *   case_file         Detective: suspects, evidence lines, deduction steps, the solution
 *   word_category     Impostor: a category's Kurdish name and meaning
 *   word_card         Impostor: a word, its category, the impostor's hint and the twin an odd-word round deals
 *   identity          Who Am I?: an identity and its facts (yes, no or sometimes)
 *   question_template Who Am I?: a question and the fact that answers it
 *   riddle            the Stories' riddles: a question, hints, the answer and the forms it accepts
 *   proverb           the Stories' proverbs: a saying, its themes, variants and a scene it is said in
 *
 * The database also holds `taboo_card`, `bluff_card`, `building_name` and `scenario` rows from retired games; nothing reads
 * them, since every query names the kinds it wants from this list.
 */
export const GAME_CONTENT_KINDS = [
  'sentence',
  'passage',
  'case_file',
  'word_category',
  'word_card',
  'identity',
  'question_template',
  'riddle',
  'proverb',
] as const;
export type GameContentKind = (typeof GAME_CONTENT_KINDS)[number];

/**
 * The stories' workflow, for game content:
 *
 *   draft ──submit──▶ in_review ──publish──▶ published ──unpublish──▶ draft
 *     └──────────────publish──────────────────▲      any ──archive──▶ archived
 *
 * Publishing needs a reviewer's approval first (the table checks it too), and changing an approved row's content removes
 * the approval.
 */
export const GAME_CONTENT_STATUSES = ['draft', 'in_review', 'published', 'archived'] as const;
export type GameContentStatus = (typeof GAME_CONTENT_STATUSES)[number];

export const GAME_CONTENT_REVIEW = ['unreviewed', 'approved'] as const;
export type GameContentReview = (typeof GAME_CONTENT_REVIEW)[number];

/** How a row came in: written or imported in the panel, or seeded as a starter for review. */
export const GAME_CONTENT_SOURCES = ['admin', 'starter'] as const;
export type GameContentSource = (typeof GAME_CONTENT_SOURCES)[number];

export const GAME_CONTENT_REVIEW_NOTE_MAX = 600;

/** A content level, 1 to 5, in the shared plain-name order. */
export const GAME_LEVELS = [1, 2, 3, 4, 5] as const;
export type GameLevel = (typeof GAME_LEVELS)[number];

// ---------- the parts the schemas share ----------

/** What something means by interface language: English always, the others where written. */
export type Meanings = { en: string } & Partial<Record<AppLocale, string>>;

/** A short slug: lower-case letters, digits and dashes. */
export const GAME_SLUG_PATTERN = /^[a-z0-9-]{2,40}$/;

/** A detective evidence card's kind: a written message, a statement, overheard talk (with its recording), a note. */
export const EVIDENCE_KINDS = ['message', 'statement', 'overheard', 'note'] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** Where an importer took a row from: the lesson exercise or story it reuses. */
export interface ContentOrigin {
  type: 'lesson' | 'conversation' | 'story';
  /** the exercise or story id, and for a story its paragraph (`<storyId>:<paragraph>`) */
  ref: string;
}

/** Words per sentence a game lays out as tiles: fewer is no puzzle, more is a wall. */
export const SENTENCE_WORDS = { min: 3, max: 10 } as const;
/** Words that vanish from a memory passage. */
export const PASSAGE_HIDDEN = { min: 2, max: 6 } as const;

/** The languages a player reads meanings in, best first: their app's, then the one they learn through. */
export type Reader = readonly AppLocale[];

/** A meaning in the first of the reader's languages it is written in, else in English, with the language it is in. */
export function meaningFor(meanings: Partial<Meanings> | null | undefined, reader: Reader): { text: string; lang: AppLocale } | null {
  for (const lang of [...reader, 'en' as const]) {
    const text = meanings?.[lang];
    if (typeof text === 'string' && text.trim() !== '') return { text, lang };
  }
  return null;
}

/**
 * That meaning as the apps show it. One that runs the other way than the app is set apart from the line around it, so
 * an English sentence on a Persian screen keeps its full stop at its own end.
 */
export function meaningShown(meanings: Partial<Meanings> | null | undefined, reader: Reader): string | null {
  const found = meaningFor(meanings, reader);
  if (!found) return null;
  return localeDir(found.lang) === localeDir(reader[0] ?? found.lang) ? found.text : `\u2068${found.text}\u2069`;
}

/** The one language a whole round is shown in: the first of the reader's that is not the Kurdish being played, else English. */
export function roundLocale(reader: Reader, dialect: GameDialect): AppLocale {
  return reader.find((locale) => locale !== (dialect === 'ckb' ? 'ckb' : 'ku')) ?? 'en';
}

/** A meaning in one language, falling back to English. */
export function meaningIn(meanings: Partial<Meanings> | null | undefined, locale: string): string | null {
  if (!meanings) return null;
  const own = (meanings as Record<string, string | undefined>)[locale];
  if (typeof own === 'string' && own.trim() !== '') return own;
  return typeof meanings.en === 'string' && meanings.en.trim() !== '' ? meanings.en : null;
}

// ---------- what the apps are sent, game by game ----------

/** An opaque handle to a recording for one round; its address never says what it says. */
export type ClipHandle = string;

/**
 * Hear It, Find It: one clip and what is asked about it (games/hear-it). The text behind the clip is never sent; the clip
 * is a one-round handle played from `hearItClipPath`.
 */
export interface HearItItemView {
  index: number;
  stage: 'word' | 'phrase' | 'sentence' | 'type';
  clip: ClipHandle;
  /** replays left after the first play */
  replays: number;
  /** written forms to pick from (word, sentence); null on the other rungs */
  options: string[] | null;
  /** meanings to pick from (phrase), each by interface language; null on the other rungs */
  meanings: Array<Partial<Meanings>> | null;
  /** the character the recording is shown with, when one was chosen */
  speaker: SpeakerId | null;
  /** this text was heard before in another voice, and this is a different one */
  newVoice: boolean;
  level: GameLevel;
}

/**
 * The Memory Thief: the passage to study, then the same passage with its key words gone (games/memory-thief). It is sent
 * whole while studied and with gaps once the player asks for them (`POST /games/solo/sessions/:id/begin`), for good: a
 * round revisited after that never shows the passage again.
 */
export interface MemoryThiefItemView {
  index: number;
  /** studied (the passage whole), or given back (its gaps) */
  phase: 'study' | 'restore';
  /** a story's paragraph, or lines of a lesson's conversation */
  kind: 'story' | 'conversation';
  title: string | null;
  /** the whole passage while studied (a conversation one line per line); null once its words have vanished */
  text: string | null;
  /** once its words have vanished, the passage in parts: text, a gap numbered from 0, or a conversation line's start; null while studied */
  parts: Array<{ text: string } | { gap: number } | { line: number }> | null;
  /** who says each line (a story's one line: null) */
  speakers: Array<SpeakerId | null>;
  /** how many words vanish */
  gaps: number;
  studySeconds: number;
  /** once its words have vanished, tiles to pick them from (beginner, intermediate); null to type them (advanced), and while studied */
  tiles: string[] | null;
  level: GameLevel;
}

/**
 * A recording played beside the Kurdish it says, and who says it (with the mouth's timeline, as lessons send it).
 * Detective sends the recording's address rather than a handle: the words are on screen beside it, as a lesson sends a
 * conversation's lines, so nothing behind it can give anything away.
 */
export interface SpokenAudio {
  src: string;
  voice: RecordingVoice | null;
}

/**
 * Detective: the case board as opened (games/detective). The solution stays on the server, and so does a card's meaning
 * until found by a deduction or translated with a hint.
 */
export interface DetectiveBoardView {
  title: Meanings;
  intro: Meanings;
  /** `icon` is the picture of an animal or a thing no character plays; a board opened before icons has none */
  suspects: Array<{ id: string; name: string; about: Meanings; portrait: SpeakerId | null; icon?: DetectiveSuspectIcon | null }>;
  evidence: Array<{
    id: string;
    kind: EvidenceKind;
    ku: string;
    /** null until it is found or translated */
    meanings: Meanings | null;
    speaker: SpeakerId | null;
    /** the suspect it comes from, when it is theirs */
    from: string | null;
    audio: SpokenAudio | null;
  }>;
  steps: number;
  hintsLeft: number;
  hintsUsed: number;
  /** the written hints read so far, in order */
  hints: Meanings[];
  /** a written hint is left to read; when none is, a hint can only translate a card */
  moreHints: boolean;
  /** the notebook: each deduction made, with its answer and the evidence proving it */
  notebook: Array<{ step: number; prompt: Meanings; answer: Meanings; evidence: string[] }>;
  level: GameLevel;
}

/** One case item: a deduction step, or at the end the accusation (suspects by id, in board order). */
export type DetectiveItemView =
  | { index: number; kind: 'step'; prompt: Meanings; options: Meanings[] }
  | { index: number; kind: 'accuse'; suspects: string[] };

// ---------- what the admin panel is sent ----------

/** One row of game content as the admin panel lists and edits it. */
export interface AdminGameContent {
  id: string;
  kind: GameContentKind;
  /** the game its kind belongs to */
  game: string | null;
  dialect: GameDialect;
  level: number;
  payload: GameContentPayload;
  /** its main Kurdish, for a list */
  headline: string;
  status: GameContentStatus;
  reviewStatus: GameContentReview;
  reviewedBy: { id: string; username: string | null } | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  source: GameContentSource;
  /** where an importer took it from: 'lesson:<exerciseId>', 'story:<storyId>:<paragraph>' */
  origin: string | null;
  lockVersion: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** what would stop it being stored now, such as a row saved before a rule tightened */
  issues: GameContentIssue[];
  /** A riddle's or proverb's translations, one per language with its own review (lore.ts); sent when one row is opened, not in lists. */
  translations?: Partial<Record<AppLocale, AdminContentTranslation>>;
}

/** The readiness view: what each game can be played with per variety, and every row's state. */
export interface GameContentReadiness {
  availability: GamesAvailability[];
  counts: Array<{ kind: GameContentKind; dialect: GameDialect; status: GameContentStatus; reviewStatus: GameContentReview; n: number }>;
}
