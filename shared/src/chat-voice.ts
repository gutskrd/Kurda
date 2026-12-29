/**
 * A voice message in a chat: recorded in the app, up to five minutes (post-voice.ts), and drawn as bars from what the message itself
 * carries, so the file is only fetched when somebody presses play. The file is private, reached through a link that works for a few
 * minutes, and kept for 90 days.
 */
import { VOICE_MAX_SECONDS } from './post-voice.js';

/** How many days a voice message can be listened to. After them its file is deleted and the message says so. */
export const CHAT_VOICE_KEPT_DAYS = 90;

/** What one is recorded at: a voice stays clear in a quarter of a megabyte a minute, and everybody's storage and data plan stays small. */
export const CHAT_VOICE_BITS_PER_SECOND = 32_000;

/** The largest file taken: the longest message at twice the asked rate, since phones do not keep to it exactly. */
export const CHAT_VOICE_MAX_BYTES = ((CHAT_VOICE_BITS_PER_SECOND * 2) / 8) * (VOICE_MAX_SECONDS + 5);

/** How many one person can send a day, and how many while their account is younger than a week. */
export const CHAT_VOICES_PER_DAY = 100;
export const CHAT_VOICES_PER_DAY_NEW = 20;

/** The files a phone records and a browser plays. */
export const CHAT_VOICE_TYPES = ['audio/mp4', 'audio/webm'] as const;
export type ChatVoiceType = (typeof CHAT_VOICE_TYPES)[number];

/** A voice message as a chat carries it to its readers. */
export interface ChatVoice {
  /** how long it runs, in milliseconds */
  ms: number;
  /** its bars, a digit each from quiet to loud (post-voice.ts) */
  bars: string;
  /** present (true) once it is past its days and no longer plays */
  gone?: true;
}

/** Where a recording goes before it is sent: `PUT` its bytes to `upload` with these headers, or to `/chat/voices/<id>` when that fails. */
export interface ChatVoiceUpload {
  id: string;
  upload: { url: string; headers: Record<string, string> } | null;
}

/** A sent voice message's own link, for a few minutes: `GET …/messages/<messageId>/voice`. */
export interface ChatVoiceLink {
  url: string;
}

/** The code of a voice message whose file is gone, past its days or taken back. */
export const CHAT_VOICE_GONE = 'VOICE_GONE';

/** Whether a voice message sent at `createdAt` is past the days it is kept for. */
export function chatVoiceExpired(createdAt: string | Date, now: Date = new Date()): boolean {
  return now.getTime() - new Date(createdAt).getTime() >= CHAT_VOICE_KEPT_DAYS * 86_400_000;
}
