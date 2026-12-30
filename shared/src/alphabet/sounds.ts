import { ALPHABET_CLIPS, LETTER_CLIPS } from '../alphabet-audio.js';
import type { SoraniLetter } from './letters.js';

/**
 * Where each sound on the alphabet page plays from: the recording made in the admin panel under its key (GET
 * /alphabet/audio lists them). A sound nobody has recorded answers null and gets no play button.
 */

const KEYS = new Set(LETTER_CLIPS.map((clip) => clip.key));

/** The key a letter's sound is filed under: its clip's, its recording's and its speaker's. */
export const latinSoundKey = (id: string): string => `kmr:sound:${id}`;
export const latinWordKey = (id: string): string => `kmr:word:${id}`;
export const pairWordKey = (word: string): string => `pair:${word}`;
export const soraniWordKey = (letter: SoraniLetter): string => `ckb:word:${letter.id}`;

/** A Soranî letter's sound: its own where only Soranî has one, else its Kurmancî partner's — the same sound. */
export function soraniSoundKey(letter: SoraniLetter): string | null {
  const own = `ckb:sound:${letter.id}`;
  if (KEYS.has(own)) return own;
  return letter.latin ? latinSoundKey(letter.latin) : null;
}

export interface AlphabetSounds {
  /** where the sound filed under `key` plays from; null when it has none */
  url: (key: string | null) => string | null;
  latinSound: (id: string) => string | null;
  latinWord: (id: string) => string | null;
  pairWord: (word: string) => string | null;
  soraniSound: (letter: SoraniLetter) => string | null;
  soraniWord: (letter: SoraniLetter) => string | null;
}

/** The sounds from the recordings there are (`alphabetRecordings`). */
export function alphabetSounds(recorded: Readonly<Record<string, string>> = {}): AlphabetSounds {
  const url = (key: string | null): string | null => (key && Object.hasOwn(recorded, key) ? recorded[key]! : null);
  return {
    url,
    latinSound: (id) => url(latinSoundKey(id)),
    latinWord: (id) => url(latinWordKey(id)),
    pairWord: (word) => url(pairWordKey(word)),
    soraniSound: (letter) => url(soraniSoundKey(letter)),
    soraniWord: (letter) => url(soraniWordKey(letter)),
  };
}

/** The recordings in a GET /alphabet/audio answer worth playing: https URLs under keys the pages know. */
export function alphabetRecordings(clips: unknown): Record<string, string> {
  if (!clips || typeof clips !== 'object') return {};
  return Object.fromEntries(
    Object.entries(clips).filter(
      (e): e is [string, string] => KEYS.has(e[0]) && typeof e[1] === 'string' && e[1].startsWith('https://'),
    ),
  );
}

const SAID = new Map(ALPHABET_CLIPS.map((clip) => [clip.key, clip.say]));

/** What the recording under `key` says as read into the microphone ("ba" for b, a word for a word), for the mouth to follow without a timeline. */
export function alphabetClipText(key: string): string | null {
  return SAID.get(key) ?? null;
}
