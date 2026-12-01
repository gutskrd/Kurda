/**
 * Who says a recording: the characters a learner sees speak it. The database, the admin panel and the apps share this
 * list; a recording with no speaker shows no character.
 */
import type { LipsyncData } from './timeline.js';

export const SPEAKERS = [
  /** the deer, the app's own mascot */
  'hevalo',
  /** a man */
  'hamo',
  /** a woman */
  'xezo',
] as const;

export type SpeakerId = (typeof SPEAKERS)[number];

export function isSpeakerId(value: unknown): value is SpeakerId {
  return typeof value === 'string' && (SPEAKERS as readonly string[]).includes(value);
}

/**
 * The character who says a recording, sent beside its URL only when an editor has chosen one. Without `lipsync` no
 * timeline exists yet: animate from the text (`lipsyncFromText`) or hold the mouth at rest. Decode it with
 * `decodeLipsync` before playing. `lipsyncSource` is missing when the timeline came from the sound, and `'text'` when the
 * server spread the words over the recording's length instead.
 */
export interface RecordingVoice {
  speaker: SpeakerId;
  lipsync?: LipsyncData;
  lipsyncSource?: 'audio' | 'text';
}

/** GET /alphabet/audio: the alphabet page's recordings by sound key, and the speakers of those that have one. */
export interface AlphabetAudioResponse {
  clips: Record<string, string>;
  voices?: Record<string, RecordingVoice>;
}

/** One pronunciation of a dictionary entry as GET /dictionary/entries/:id lists it, its speaker and timeline beside its URL. */
export interface DictionaryAudio {
  /** what an editor names it by to choose a speaker (PATCH /admin/audio/dictionary?key=…) */
  id: string;
  url: string;
  dialect: string;
  speaker?: SpeakerId;
  lipsync?: LipsyncData;
}

/** One dictionary pronunciation as GET /admin/dictionary/audio lists it. */
export interface DictionaryAudioAdminItem {
  /** its key for PATCH /admin/audio/dictionary and GET /admin/audio/dictionary/file */
  id: string;
  entryId: string;
  headword: string;
  dialect: string;
  url: string;
  speaker: SpeakerId | null;
  /** a timeline is stored: one made from the recording's sound */
  hasLipsync: boolean;
  lipsync: LipsyncData | null;
}

/** A page of GET /admin/dictionary/audio. */
export interface DictionaryAudioAdminPage {
  items: DictionaryAudioAdminItem[];
  /** sent back as `?cursor=` for the next page; null on the last one */
  nextCursor: string | null;
  /** over every pronunciation, whatever the filters */
  counts: { total: number; noSpeaker: number; speakerNoTimeline: number };
}

/**
 * Why a character is suggested for a recording with none: the person who recorded it is linked to that character's
 * voice ("Record by person"), or nearly all of their other recordings are said as it.
 */
export type SpeakerSuggestion = { speaker: SpeakerId; why: 'linked' } | { speaker: SpeakerId; why: 'usual'; same: number; of: number };

/** One lesson or alphabet recording no character is shown saying, as GET /admin/audio/unvoiced lists it. */
export interface UnvoicedRecording {
  kind: 'lesson' | 'alphabet';
  /** its key for PATCH /admin/audio/:kind */
  key: string;
  /** the words said */
  text: string;
  url: string;
  durationMs: number | null;
  recordedAt: string;
  /** who recorded it, by username; null where that was not kept or the account is gone */
  recordedBy: string | null;
  suggestion: SpeakerSuggestion | null;
}

/** GET /admin/audio/unvoiced */
export interface UnvoicedRecordings {
  items: UnvoicedRecording[];
}

/** The fewest of a person's other recordings that say who their voice is, and the share of them that must agree. */
export const USUAL_VOICE = { min: 3, share: 0.9 } as const;

/**
 * The character a person's recording most likely is: the one character their account is linked to, or else the one
 * nearly all their recordings with a character are said as (`USUAL_VOICE`). Null where neither is clear.
 */
export function suggestSpeaker(linked: readonly SpeakerId[], said: Readonly<Partial<Record<SpeakerId, number>>>): SpeakerSuggestion | null {
  const characters = [...new Set(linked)];
  if (characters.length === 1) return { speaker: characters[0]!, why: 'linked' };
  const counts = SPEAKERS.map((speaker) => ({ speaker, n: said[speaker] ?? 0 }));
  const of = counts.reduce((sum, c) => sum + c.n, 0);
  const top = counts.reduce((best, c) => (c.n > best.n ? c : best));
  // where the account voices several characters, its usual one must be among them
  if (characters.length > 1 && !characters.includes(top.speaker)) return null;
  if (of < USUAL_VOICE.min || top.n / of < USUAL_VOICE.share) return null;
  return { speaker: top.speaker, why: 'usual', same: top.n, of };
}
