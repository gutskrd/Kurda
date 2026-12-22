/**
 * Where each message sits in a chat thread, for both apps: day, then run (one sender, one burst), then message. The
 * web folds a thread into nested days and runs; the phone's list is flat, so each row carries its own place instead.
 */
import { dateTag } from './date-tag.js';

/** The least a message needs to be placed. */
export interface Threaded {
  id: string;
  senderId: string;
  createdAt: string;
  /** a one-tap thanks ('thanks') is a line of its own, never part of a run of bubbles */
  kind?: string;
}

/** Consecutive messages from one sender, close together in time; or one event, such as a one-tap thanks, alone. */
export interface ThreadRun<T> {
  senderId: string;
  messages: T[];
  /** a run of one event, drawn as a quiet line across the thread rather than as a bubble */
  event?: boolean;
}

/** All the runs of one calendar day. */
export interface ThreadDay<T> {
  /** `YYYY-MM-DD` in local time, or 'unknown' for a message whose time will not parse. */
  day: string;
  /** What the separator says: today, yesterday, a weekday, a date. */
  label: string;
  runs: ThreadRun<T>[];
}

/** Where one message sits in a flat list. */
export interface ThreadPlace {
  /** The name of the day that begins with this message, printed above it; null once its day has begun. */
  day: string | null;
  /** The first of its run: the name goes over it (in a group), and the run stands slightly apart from the one before. */
  first: boolean;
  /** The last of its run: it wears the tail, and the face sits at its foot. */
  last: boolean;
  /** Its run ends a moment of the conversation, so the time is printed under this, the run's last message. */
  timed: boolean;
}

/** The language days are written in and the words for the two days that have names, passed in to stay pure. */
export interface DayWords {
  locale?: string;
  today?: string;
  yesterday?: string;
  /** The heading over a message whose time will not parse. */
  earlier?: string;
}

/**
 * A gap longer than this starts a new run even for the same sender: long enough to keep a burst together, short enough
 * that a reply an hour later reads as separate.
 */
const RUN_GAP_MS = 5 * 60 * 1000;

/** A gap this long between runs is a pause, and the run before it shows its time. */
const MOMENT_GAP_MS = 10 * 60 * 1000;

/** Whether a message is drawn as an event line rather than as something its sender wrote. */
function isEvent(message: { kind?: string }): boolean {
  return message.kind === 'thanks';
}

/** The local calendar day, not UTC: a message at one in the morning belongs to the day it was read on. */
function localDay(d: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days between two local dates, whatever the time of day. */
function daysApart(a: Date, b: Date): number {
  const at = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
  const bt = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
  return Math.round((bt - at) / 86_400_000);
}

/** A date in the reader's language; a language the device has no date data for falls back to the device's own. */
function written(date: Date, locale: string | undefined, options: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat(dateTag(locale), options).format(date);
  } catch {
    return new Intl.DateTimeFormat(undefined, options).format(date);
  }
}

/** A day's name over its messages: today and yesterday by name, the rest of the week by weekday, anything older by date. */
export function dayLabel(date: Date, now = new Date(), words: DayWords = {}): string {
  const diff = daysApart(date, now);
  if (diff === 0) return words.today ?? 'Today';
  if (diff === 1) return words.yesterday ?? 'Yesterday';
  if (diff > 1 && diff < 7) return written(date, words.locale, { weekday: 'long' });
  const sameYear = date.getFullYear() === now.getFullYear();
  return written(date, words.locale, { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) });
}

/**
 * The clock time, "14:05" or "7:46 PM": the language chooses 12 or 24 hours, and the hour has no leading zero where
 * the language omits one, as the apps write clock times elsewhere. Blank for a time that will not parse.
 */
export function timeLabel(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return written(d, locale, { hour: 'numeric', minute: '2-digit' });
}

/**
 * Folds an oldest-first thread into days of runs. A new run starts on a new sender, a new day or a gap over five
 * minutes; a message whose time will not parse never joins a neighbour's run, rather than being filed under the wrong day.
 */
export function groupMessages<T extends Threaded>(messages: readonly T[], now = new Date(), words: DayWords = {}): ThreadDay<T>[] {
  const days: ThreadDay<T>[] = [];
  let lastAt: number | null = null;

  for (const message of messages) {
    const at = new Date(message.createdAt);
    const valid = !Number.isNaN(at.getTime());
    const day = valid ? localDay(at) : 'unknown';

    let section = days[days.length - 1];
    if (!section || section.day !== day) {
      section = { day, label: valid ? dayLabel(at, now, words) : (words.earlier ?? 'Earlier'), runs: [] };
      days.push(section);
      // A new day always starts a new run.
      lastAt = null;
    }

    const run = section.runs[section.runs.length - 1];
    const event = isEvent(message);
    const continues =
      run !== undefined &&
      !run.event &&
      !event &&
      valid &&
      lastAt !== null &&
      run.senderId === message.senderId &&
      at.getTime() - lastAt <= RUN_GAP_MS;

    if (continues) run.messages.push(message);
    else section.runs.push({ senderId: message.senderId, messages: [message], ...(event ? { event: true } : {}) });

    lastAt = valid ? at.getTime() : null;
  }

  return days;
}

/** Whether a run ends a moment of the conversation (last of its day or before a pause), and so prints its time. */
export function endsAMoment<T extends Threaded>(runs: readonly ThreadRun<T>[], index: number): boolean {
  const next = runs[index + 1];
  if (!next) return true;
  const run = runs[index]!;
  const ended = new Date(run.messages[run.messages.length - 1]!.createdAt).getTime();
  const resumed = new Date(next.messages[0]!.createdAt).getTime();
  if (Number.isNaN(ended) || Number.isNaN(resumed)) return true;
  return resumed - ended >= MOMENT_GAP_MS;
}

/** The same rules as `groupMessages`, laid flat: each message's place, keyed by its id. */
export function placeMessages<T extends Threaded>(messages: readonly T[], now = new Date(), words: DayWords = {}): Map<string, ThreadPlace> {
  const places = new Map<string, ThreadPlace>();
  for (const section of groupMessages(messages, now, words)) {
    section.runs.forEach((run, index) => {
      const timed = endsAMoment(section.runs, index);
      const lastIndex = run.messages.length - 1;
      run.messages.forEach((message, i) => {
        places.set(message.id, {
          day: index === 0 && i === 0 ? section.label : null,
          first: i === 0,
          last: i === lastIndex,
          timed: timed && i === lastIndex,
        });
      });
    });
  }
  return places;
}

/** Characters that only join or modify the emoji before them: the joiner, the presentation selector, skin tones, a keycap's ring, a regional flag's tags. */
function isEmojiGlue(code: number): boolean {
  return code === 0x200d || code === 0xfe0f || code === 0x20e3 || (code >= 0x1f3fb && code <= 0x1f3ff) || (code >= 0xe0020 && code <= 0xe007f);
}

/** One half of a flag. */
const isFlagHalf = (code: number): boolean => code >= 0x1f1e6 && code <= 0x1f1ff;

/** A digit, '#' or '*' is an emoji only as a keycap, with the ring after it. */
const KEYCAP_BASE = /^[#*0-9]$/;

/** The emoji blocks, as ranges rather than a Unicode property escape: an engine that does not know a property fails when the file loads. */
function isEmojiBase(code: number): boolean {
  return (
    (code >= 0x1f300 && code <= 0x1faff) || // Pictographs, faces, hands, transport, the later additions.
    (code >= 0x2600 && code <= 0x27bf) || // The sun, the heart, the stars, dingbats.
    (code >= 0x2b00 && code <= 0x2bff) || // The star and the large squares.
    (code >= 0x1f000 && code <= 0x1f2ff) || // Tiles, cards, the enclosed signs.
    code === 0x203c ||
    code === 0x2049 ||
    code === 0x00a9 ||
    code === 0x00ae ||
    code === 0x2122 ||
    (code >= 0x2190 && code <= 0x21ff) || // Arrows.
    (code >= 0x2300 && code <= 0x23ff) || // The watch, the hourglass, the media keys.
    (code >= 0x25a0 && code <= 0x25ff) || // The small squares and triangles.
    (code >= 0x2900 && code <= 0x297f) ||
    (code >= 0x3030 && code <= 0x303d) ||
    code === 0x3297 ||
    code === 0x3299
  );
}

/** Whether a message is only one to three emoji, which a chat shows large without a bubble. */
export function isEmojiOnly(body: string | null | undefined): boolean {
  if (!body) return false;
  const text = body.trim();
  if (text.length === 0 || text.length > 40) return false;
  const chars = Array.from(text);
  let count = 0;
  // Whether the last character joined two emoji into one (a family, a couple).
  let joined = false;
  let flagOpen = false;
  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]!;
    const code = char.codePointAt(0)!;
    if (/\s/.test(char)) {
      joined = false;
      flagOpen = false;
      continue;
    }
    if (isEmojiGlue(code)) {
      if (count === 0) return false;
      joined = code === 0x200d;
      continue;
    }
    if (isFlagHalf(code)) {
      // Two halves are one flag.
      if (flagOpen) flagOpen = false;
      else {
        flagOpen = true;
        count += 1;
      }
      joined = false;
      continue;
    }
    const keycap = KEYCAP_BASE.test(char) && (chars[i + 1] === '⃣' || (chars[i + 1] === '️' && chars[i + 2] === '⃣'));
    if (!keycap && !isEmojiBase(code)) return false;
    if (!joined) count += 1;
    joined = false;
    flagOpen = false;
  }
  return count >= 1 && count <= 3;
}
