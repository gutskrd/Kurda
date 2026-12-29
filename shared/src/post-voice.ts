/**
 * A voice on a post: its writer reading it out, or saying what they would rather say than write. It is recorded in the
 * app, up to five minutes, with a row of bars as loud as it was, which the phone measures while it records, so nobody has
 * to load a recording to see it.
 */

/** The longest recording on a post, a comment or in a chat, in seconds: a story or a song, told whole. */
export const VOICE_MAX_SECONDS = 300;

/** How many bars a recording is drawn with. */
export const VOICE_BARS = 40;

/**
 * A person listens to this many of somebody's recordings before the next ones go straight up: no check hears what is said
 * in Kurdish well enough to be trusted with it.
 */
export const VOICES_HEARD_FIRST = 3;

/** A recording as a post or a comment carries it to its readers. */
export interface PostVoice {
  /** where to play it; null while a person has yet to listen to it, which only its writer is told */
  url: string | null;
  /** how long it runs */
  ms: number;
  /** its bars, a digit each from quiet to loud; empty for one recorded before they were measured */
  bars: string;
}

/** One of the recordings on a post several people made, each by one of them. */
export interface MakerVoice extends PostVoice {
  by: string;
}

/** Bars somebody sent, or null when they are not. */
export function cleanVoiceBars(value: unknown): string | null {
  return typeof value === 'string' && /^\d+$/.test(value) && value.length === VOICE_BARS ? value : null;
}

/** A recording on a draft: its file on the phone until it is sent, its key after. */
export interface VoiceDraft {
  localUri: string | null;
  mediaKey: string | null;
  ms: number;
  bars: string;
}

/** A draft's recording as the device kept it, or null for none that can still be sent. */
export function readVoiceDraft(raw: unknown): VoiceDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const { localUri, mediaKey, ms, bars } = raw as Record<string, unknown>;
  const uri = typeof localUri === 'string' && localUri ? localUri : null;
  const key = typeof mediaKey === 'string' && mediaKey ? mediaKey : null;
  if (!uri && !key) return null;
  return { localUri: uri, mediaKey: key, ms: typeof ms === 'number' && ms > 0 ? ms : 0, bars: cleanVoiceBars(bars) ?? '' };
}

/** Quieter than this, in the recorder's decibels, is silence; a voice near the phone comes close to 0. */
const SILENT_DB = -45;

/** How far quieter stretches are drawn below loud ones; 1 would draw them as they were measured. */
const APART = 1.6;

/** How loud one measured moment is, from 0 for silence to 1. */
export const voiceLoudness = (db: number): number => (Number.isFinite(db) ? Math.min(1, Math.max(0, 1 - db / SILENT_DB)) : 0);

/**
 * A take's bars from the levels measured along it, in decibels below the loudest a phone records. Each bar is how
 * loud its stretch was on the whole, and the loudest of them is drawn whole, so somebody who speaks softly is seen as
 * well. The quieter ones are drawn lower still, so that words and the pauses between them stand apart in a long take.
 */
export function voiceBars(levels: readonly number[]): string {
  if (levels.length === 0) return '0'.repeat(VOICE_BARS);
  const loud = levels.map(voiceLoudness);
  const bars = Array.from({ length: VOICE_BARS }, (_, i) => {
    const from = Math.floor((i * loud.length) / VOICE_BARS);
    const to = Math.max(from + 1, Math.floor(((i + 1) * loud.length) / VOICE_BARS));
    const stretch = loud.slice(from, to);
    return stretch.reduce((sum, l) => sum + l, 0) / stretch.length;
  });
  const top = Math.max(...bars);
  return bars.map((b) => (top > 0 ? Math.round((b / top) ** APART * 9) : 0)).join('');
}
