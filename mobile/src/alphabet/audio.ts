import {
  alphabetClipText,
  alphabetRecordings,
  alphabetSounds,
  type AlphabetAudioResponse,
  type AlphabetSounds,
  type RecordingVoice,
} from '@kurda/shared';
import { knownVoice } from '../characters/voice';

/**
 * The alphabet's sounds: the recordings made in the admin console, with their speakers, as GET /alphabet/audio lists
 * them. The phone plays people only: a sound nobody has recorded has no button.
 */

/** A recording's speaker and its words, for the mouth to follow when no timeline came with it. */
export interface Spoken {
  voice: RecordingVoice;
  text: string | null;
}

export interface AlphabetAudio {
  sounds: AlphabetSounds;
  /** The speaker of the recording at `src`; null for a recording without one. */
  voiceOf: (src: string | null) => Spoken | null;
}

/** The screen's sounds from GET /alphabet/audio: only recordings worth playing, and only speakers this app can draw. */
export function alphabetAudio(answer: Partial<AlphabetAudioResponse> | null | undefined): AlphabetAudio {
  const recorded = alphabetRecordings(answer?.clips);
  const voices = new Map<string, Spoken>();
  for (const [key, url] of Object.entries(recorded)) {
    const voice = knownVoice(answer?.voices?.[key]);
    if (voice) voices.set(url, { voice, text: alphabetClipText(key) });
  }
  return {
    sounds: alphabetSounds(recorded, null),
    voiceOf: (src) => (src ? (voices.get(src) ?? null) : null),
  };
}
