import type pg from 'pg';
import {
  DAY_WORDS,
  LESSON_AUDIO_TEXT_MAX,
  conversationClips,
  conversationLineKey,
  dayWordKurdish,
  isReactionKey,
  isSpeakerId,
  lessonAudioKey,
  lessonAudioTargets,
  normalizeKurdish,
  storyAudioSentences,
  storyParagraphs,
  storySentences,
  type ConversationPayload,
  type LipsyncData,
  type SpeakerId,
  type StoryDialect,
} from '@kurda/shared';
import type { ExerciseType } from '../content/repository.js';
import type { ContentStatus } from '../content/workflow.js';
import { playsRecordingOf } from './publish-guard.js';

/** One lesson that uses a text, and how. */
export interface LessonAudioUsage {
  courseId: string;
  /** The studio's course filter name (`?course=kurmanji-road`); for a story, its courseId. */
  courseSlug: string;
  courseTitle: string;
  unitId: string;
  unitTitle: string;
  skillId: string;
  skillTitle: string;
  /** the lesson's place in its skill: with skillId, the lesson across all its versions */
  lessonPosition: number;
  /** the newest version that uses the text */
  lessonId: string;
  lessonTitle: string;
  /** of the newest version that uses the text: a draft, when an editor has added it there */
  lessonStatus: ContentStatus;
  lessonVersion: number;
  /** the published version uses it: learners meet it today */
  live: boolean;
  /** the exercise types in this lesson that use the text, without repeats */
  exerciseTypes: ExerciseType[];
  /** A clipless listening item plays this text, so it cannot be done until this is recorded. */
  listeningNeedsIt: boolean;
}

export interface LessonAudioItem {
  key: string;
  /** As the first lesson using it writes it, or as recorded when no lesson does. */
  text: string;
  recorded: boolean;
  url: string | null;
  durationMs: number | null;
  updatedAt: string | null;
  /** who is shown saying it, or null for no character (and for no recording) */
  speaker: SpeakerId | null;
  /**
   * Who is to record it: a conversation line's character, else the `voice` of the first exercise in course order
   * naming one, a match-pairs item counting only where no other exercise does. Null when nothing plans it (a story
   * sentence, an unused recording, a lesson without voices). The recording's own `speaker` is who was heard; this is
   * who was meant.
   */
  plannedSpeaker: SpeakerId | null;
  /** it has a mouth timeline; PATCH /admin/audio/lesson sets one for a recording made without */
  hasLipsync: boolean;
  /** the stored timeline (null for none), only when the list is asked for it (`withLipsync`) */
  lipsync?: LipsyncData | null;
  /**
   * A conversation line: which conversation and who says it, by place and by name. Recorded with `&line=` and filed
   * under that part. Absent for plain texts and unused recordings.
   */
  line?: { conversation: string; part: number; name: string; character: SpeakerId | null };
  /** lessons that use it, in course order: the first is where the studio files it */
  usedIn: LessonAudioUsage[];
  /** Recorded, but no lesson uses it any more, or it was added by hand. */
  unused: boolean;
}

export interface LessonAudioList {
  items: LessonAudioItem[];
  summary: { needed: number; recorded: number; missing: number; unused: number };
}

interface ExerciseRow {
  course_id: string;
  course_slug: string;
  course_title: string;
  unit_id: string;
  unit_title: string;
  skill_id: string;
  skill_title: string;
  lesson_id: string;
  lesson_position: number;
  lesson_title: string;
  status: ContentStatus;
  version: number;
  type: ExerciseType;
  payload: unknown;
}

interface StoryRow {
  id: string;
  dialect: StoryDialect;
  title: string;
  status: Exclude<ContentStatus, 'archived'>;
  body: string;
}

const STORY_COURSE_TITLE: Record<StoryDialect, string> = {
  kurmanci: 'Stories — Kurmancî',
  sorani: 'Stories — Soranî',
};

const DAY_WORDS_TITLE = { kmr: 'The day’s words — Kurmancî', ckb: 'The day’s words — Soranî' } as const;

interface RecordingRow {
  key: string;
  text: string;
  url: string;
  duration_ms: number;
  updated_at: Date;
  speaker: SpeakerId | null;
  has_lipsync: boolean;
  /** only when asked for */
  lipsync: LipsyncData | null;
}

/** One story sentence as the editor's audio section lists it: where it is, what is said, and its recording if any. */
export interface StorySentenceAudio {
  /** index into storyParagraphs(body) */
  paragraph: number;
  /** index into storySentences(paragraph), which is what the reader highlights */
  sentence: number;
  text: string;
  /** its recording key, the one the studio's PUT /admin/lesson-audio?text= files it under */
  key: string;
  recorded: boolean;
  url?: string;
  durationMs?: number;
  speaker?: SpeakerId | null;
  updatedAt?: string;
}

export interface StoryAudio {
  sentences: StorySentenceAudio[];
  recorded: number;
  total: number;
}

/**
 * A story's recordable sentences in reading order with their recordings, for the editor's audio section: the same
 * cut the reader plays and the studio lists (`storyAudioSentences`), with one query for the recordings rather than
 * the whole studio listing.
 */
export async function storySentenceRecordings(db: Pick<pg.Pool, 'query'>, body: string): Promise<StoryAudio> {
  const sentences: StorySentenceAudio[] = [];
  storyParagraphs(body).forEach((paragraph, p) => {
    const recordable = new Set(storyAudioSentences(paragraph));
    storySentences(paragraph).forEach((text, i) => {
      if (!recordable.has(text) || normalizeKurdish(text).length > LESSON_AUDIO_TEXT_MAX) return;
      sentences.push({ paragraph: p, sentence: i, text, key: lessonAudioKey(text), recorded: false });
    });
  });
  const keys = [...new Set(sentences.map((s) => s.key))];
  if (keys.length > 0) {
    const res = await db.query<{ key: string; url: string; duration_ms: number; speaker: SpeakerId | null; updated_at: Date }>(
      `SELECT key, url, duration_ms, speaker, updated_at FROM lesson_audio WHERE key = ANY($1::text[])`,
      [keys],
    );
    const byKey = new Map(res.rows.map((r) => [r.key, r]));
    for (const s of sentences) {
      const r = byKey.get(s.key);
      if (!r) continue;
      Object.assign(s, { recorded: true, url: r.url, durationMs: r.duration_ms, speaker: r.speaker, updatedAt: r.updated_at.toISOString() });
    }
  }
  return { sentences, recorded: sentences.filter((s) => s.recorded).length, total: sentences.length };
}

/** A text a lesson or story needs, before anything is known of its recording. */
function unrecorded(key: string, text: string): LessonAudioItem {
  return {
    key,
    text,
    recorded: false,
    url: null,
    durationMs: null,
    updatedAt: null,
    speaker: null,
    plannedSpeaker: null,
    hasLipsync: false,
    usedIn: [],
    unused: false,
  };
}

/** The character an exercise's payload plans its Kurdish for, if it names one. */
function plannedVoice(payload: unknown): SpeakerId | null {
  const voice = typeof payload === 'object' && payload !== null ? (payload as { voice?: unknown }).voice : undefined;
  return isSpeakerId(voice) ? voice : null;
}

/** Whether a listening payload has no clip of its own, and plays the text keyed `key` instead. */
function playsWithoutClip(payload: unknown, key: string): boolean {
  const text = playsRecordingOf(payload);
  return text !== null && lessonAudioKey(text) === key;
}

/**
 * The lessons' side of the audio studio: every Kurdish text a lesson wants heard, and every story sentence the reader
 * plays from the same recordings, with whether each is recorded and where it is used.
 */
export class LessonAudioService {
  constructor(private readonly pool: pg.Pool) {}

  /**
   * Walks every lesson in every course, reading per slot the newest unarchived version (so editors can record drafts)
   * and the newest published one. A text either uses is needed; a recording neither uses is unused. Rows come in
   * course order, newest first within a slot, so a text's first usage and first `voice` decide where it is filed and
   * who it is planned for.
   *
   * Then every playable sentence of every unarchived story, filed as a course per variety ("Stories — Kurmancî") with
   * the story as its unit and lesson; a sentence a lesson also uses stays under the lesson. Last the day's words, which
   * the phone says from the same recordings, a course per variety too. `withLipsync` adds each stored timeline, left out
   * otherwise as too large for the other screens.
   */
  async list(options: { withLipsync?: boolean } = {}): Promise<LessonAudioList> {
    const withLipsync = options.withLipsync === true;
    const [exercises, stories, recordings] = await Promise.all([
      this.pool.query<ExerciseRow>(
        `WITH current AS (
           (SELECT DISTINCT ON (skill_id, position) id FROM lessons
            WHERE status <> 'archived' ORDER BY skill_id, position, version DESC)
           UNION
           (SELECT DISTINCT ON (skill_id, position) id FROM lessons
            WHERE status = 'published' ORDER BY skill_id, position, version DESC)
         )
         SELECT c.id course_id, c.slug course_slug, c.title_en course_title, u.id unit_id, u.title_en unit_title,
                s.id skill_id, s.title_en skill_title,
                l.id lesson_id, l.position lesson_position, l.title_en lesson_title, l.status, l.version,
                e.type, e.payload
         FROM current
         JOIN lessons l ON l.id = current.id
         JOIN skills s ON s.id = l.skill_id
         JOIN units u ON u.id = s.unit_id
         JOIN courses c ON c.id = u.course_id
         JOIN exercises e ON e.lesson_id = l.id
         ORDER BY c.slug, u.position, s.position, l.position, l.version DESC, e.position`,
      ),
      this.pool.query<StoryRow>(
        `SELECT id, dialect, title, status, body FROM stories WHERE status <> 'archived'
         ORDER BY dialect, level, array_position(ARRAY['short','medium','long','saga'], length), title, id`,
      ),
      this.pool.query<RecordingRow>(
        `SELECT key, text, url, duration_ms, updated_at, speaker, lipsync IS NOT NULL AS has_lipsync,
                CASE WHEN $1::boolean THEN lipsync END AS lipsync
           FROM lesson_audio`,
        [withLipsync],
      ),
    ]);

    const items = new Map<string, LessonAudioItem>();
    // one usage per lesson slot, even when the draft and the live version both use the text
    const usageBySlot = new Map<string, LessonAudioUsage>();
    // a match-pairs card replays a word met elsewhere: its item's voice plans only what no other exercise does
    const cardPlans = new Map<string, SpeakerId>();
    for (const row of exercises.rows) {
      const clips =
        row.type === 'conversation'
          ? conversationClips(row.payload).map((c) => ({
              text: c.text,
              key: c.key,
              line: { conversation: (row.payload as ConversationPayload).id, part: c.part, name: c.name, character: c.character },
            }))
          : lessonAudioTargets(row.type, row.payload).map((text) => ({ text, key: lessonAudioKey(text), line: undefined }));
      const voice = row.type === 'conversation' ? null : plannedVoice(row.payload);
      for (const { text, key, line } of clips) {
        let item = items.get(key);
        if (!item) {
          item = unrecorded(key, text);
          if (line) item.line = line;
          items.set(key, item);
        }
        // rows come in course order: the first use that plans a voice decides it
        if (row.type === 'match_pairs') {
          if (voice && !cardPlans.has(key)) cardPlans.set(key, voice);
        } else item.plannedSpeaker ??= line ? line.character : voice;
        const slot = `${key}\u0000${row.skill_id}\u0000${row.lesson_position}`;
        let usage = usageBySlot.get(slot);
        if (!usage) {
          usage = {
            courseId: row.course_id,
            courseSlug: row.course_slug,
            courseTitle: row.course_title,
            unitId: row.unit_id,
            unitTitle: row.unit_title,
            skillId: row.skill_id,
            skillTitle: row.skill_title,
            lessonPosition: row.lesson_position,
            lessonId: row.lesson_id,
            lessonTitle: row.lesson_title,
            lessonStatus: row.status,
            lessonVersion: row.version,
            live: false,
            exerciseTypes: [],
            listeningNeedsIt: false,
          };
          usageBySlot.set(slot, usage);
          item.usedIn.push(usage);
        }
        if (row.status === 'published') usage.live = true;
        if (!usage.exerciseTypes.includes(row.type)) usage.exerciseTypes.push(row.type);
        if (row.type === 'listening' && playsWithoutClip(row.payload, key)) usage.listeningNeedsIt = true;
      }
    }
    for (const [key, voice] of cardPlans) {
      const item = items.get(key)!;
      item.plannedSpeaker ??= voice;
    }
    for (const story of stories.rows) {
      const usage: LessonAudioUsage = {
        courseId: `stories:${story.dialect}`,
        courseSlug: `stories:${story.dialect}`,
        courseTitle: STORY_COURSE_TITLE[story.dialect],
        unitId: story.id,
        unitTitle: story.title,
        skillId: story.id,
        skillTitle: story.title,
        lessonPosition: 0,
        lessonId: story.id,
        lessonTitle: story.title,
        lessonStatus: story.status,
        lessonVersion: 1,
        live: story.status === 'published',
        exerciseTypes: [],
        listeningNeedsIt: false,
      };
      for (const paragraph of storyParagraphs(story.body)) {
        for (const text of storyAudioSentences(paragraph)) {
          // A sentence no recording can hold is the editor's to split (validateStory says so), not the studio's to request.
          if (normalizeKurdish(text).length > LESSON_AUDIO_TEXT_MAX) continue;
          const key = lessonAudioKey(text);
          let item = items.get(key);
          if (!item) {
            item = unrecorded(key, text);
            items.set(key, item);
          }
          // one usage per story, however often the story says it
          if (!item.usedIn.includes(usage)) item.usedIn.push(usage);
        }
      }
    }
    for (const dialect of ['kmr', 'ckb'] as const) {
      const id = `day-words:${dialect}`;
      const title = DAY_WORDS_TITLE[dialect];
      const usage: LessonAudioUsage = {
        courseId: id,
        courseSlug: id,
        courseTitle: title,
        unitId: id,
        unitTitle: title,
        skillId: id,
        skillTitle: title,
        lessonPosition: 0,
        lessonId: id,
        lessonTitle: title,
        lessonStatus: 'published',
        lessonVersion: 1,
        live: true,
        exerciseTypes: [],
        listeningNeedsIt: false,
      };
      for (const word of DAY_WORDS) {
        const text = dayWordKurdish(word, dialect);
        const key = lessonAudioKey(text);
        const item = items.get(key) ?? unrecorded(key, text);
        items.set(key, item);
        item.usedIn.push(usage);
      }
    }
    const needed = items.size;
    if (withLipsync) for (const item of items.values()) item.lipsync = null;

    let recorded = 0;
    const unused: LessonAudioItem[] = [];
    for (const r of recordings.rows) {
      const found = items.get(r.key);
      const recording = {
        recorded: true,
        url: r.url,
        durationMs: r.duration_ms,
        updatedAt: r.updated_at.toISOString(),
        speaker: r.speaker,
        hasLipsync: r.has_lipsync,
        ...(withLipsync ? { lipsync: r.lipsync } : {}),
      };
      if (found) {
        Object.assign(found, recording);
        recorded += 1;
      } else if (!isReactionKey(r.key)) {
        // a reaction is the characters', recorded and listed on the record-by-person page
        unused.push({ key: r.key, text: r.text, ...recording, plannedSpeaker: null, usedIn: [], unused: true });
      }
    }
    unused.sort((a, b) => a.text.localeCompare(b.text));

    return {
      items: [...items.values(), ...unused],
      summary: { needed, recorded, missing: needed - recorded, unused: unused.length },
    };
  }

  /**
   * One conversation for the page its parts are recorded on: the lesson, the conversation and each line with its
   * recording and who made it, so remote recorders see each other's takes. Looked up in the newest unarchived lesson
   * version that has it, so an older link still works; with `lessonId`, in that lesson's slot.
   */
  async conversation(id: string, lessonId: string | null): Promise<ConversationRecording | null> {
    const { rows } = await this.pool.query<ConversationRow>(
      `SELECT l.id lesson_id, l.title_en, l.title_ku, l.status, l.version, l.skill_id, l.position, e.position exercise_position, e.payload
         FROM exercises e
         JOIN lessons l ON l.id = e.lesson_id
        WHERE e.type = 'conversation' AND e.payload->>'id' = $1
          AND ($2::uuid IS NULL OR (l.skill_id, l.position) = (SELECT skill_id, position FROM lessons WHERE id = $2))
        ORDER BY l.status = 'archived', l.version DESC, l.id = $2 DESC NULLS LAST
        LIMIT 1`,
      [id, lessonId],
    );
    const row = rows[0];
    if (!row) return null;
    const payload = row.payload as ConversationPayload;
    const keys = payload.lines.map((line) => conversationLineKey(payload.id, line.speaker, line.text) || null);
    const recorded = await this.pool.query<{
      key: string;
      url: string;
      duration_ms: number;
      updated_at: Date;
      speaker: SpeakerId | null;
      has_lipsync: boolean;
      recorded_by: string | null;
      username: string | null;
    }>(
      `SELECT a.key, a.url, a.duration_ms, a.updated_at, a.speaker, a.lipsync IS NOT NULL AS has_lipsync,
              a.recorded_by, u.username
         FROM lesson_audio a LEFT JOIN users u ON u.id = a.recorded_by
        WHERE a.key = ANY($1::text[])`,
      [keys.filter((k): k is string => k !== null)],
    );
    const byKey = new Map(recorded.rows.map((r) => [r.key, r]));
    return {
      lesson: {
        id: row.lesson_id,
        titleEn: row.title_en,
        titleKu: row.title_ku,
        status: row.status,
        version: row.version,
        skillId: row.skill_id,
        position: row.position,
        exercisePosition: row.exercise_position,
      },
      conversation: payload,
      lines: payload.lines.map((line, index) => {
        const key = keys[index] ?? null;
        const r = key ? byKey.get(key) : undefined;
        return {
          index,
          part: line.speaker,
          key,
          recording: r
            ? {
                url: r.url,
                durationMs: r.duration_ms,
                updatedAt: r.updated_at.toISOString(),
                speaker: r.speaker,
                hasLipsync: r.has_lipsync,
                recordedBy: r.recorded_by ? { id: r.recorded_by, username: r.username ?? null } : null,
              }
            : null,
        };
      }),
    };
  }
}

interface ConversationRow {
  lesson_id: string;
  title_en: string;
  title_ku: string;
  status: ContentStatus;
  version: number;
  skill_id: string;
  position: number;
  exercise_position: number;
  payload: unknown;
}

/** GET /admin/lesson-audio/conversations/:id */
export interface ConversationRecording {
  lesson: {
    id: string;
    titleEn: string;
    titleKu: string;
    status: ContentStatus;
    version: number;
    skillId: string;
    position: number;
    /** where the conversation is among the lesson's exercises, from 1 */
    exercisePosition: number;
  };
  conversation: ConversationPayload;
  /** every line, in order, with its recording or null */
  lines: Array<{
    index: number;
    part: number;
    /** what its recording is filed under; null for a line too malformed to file */
    key: string | null;
    recording: {
      url: string;
      durationMs: number;
      updatedAt: string;
      speaker: SpeakerId | null;
      hasLipsync: boolean;
      /** who made this take: null when the account is gone */
      recordedBy: { id: string; username: string | null } | null;
    } | null;
  }>;
}
