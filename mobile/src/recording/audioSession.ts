import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * The phone's one audio session, shared by every sound the app makes. Away from listening it follows the ring switch
 * and mixes with music ("ambient"), as the system's own sounds do, so a chime, a typewriter key or a character's aside
 * never sounds through silent mode. While a screen the learner listens on is open (a lesson, a word's recording, a
 * story, a voice note) it plays through the switch, as a teacher's voice should; a take switches it to recording.
 */

interface AudioMode {
  allowsRecording: boolean;
  playsInSilentMode: boolean;
  interruptionMode: 'mixWithOthers';
}

/** Everything is set every time: on iOS an omitted field goes back to its default. Mixing keeps music playing. */
const AMBIENT: AudioMode = { allowsRecording: false, playsInSilentMode: false, interruptionMode: 'mixWithOthers' };
const LISTENING: AudioMode = { allowsRecording: false, playsInSilentMode: true, interruptionMode: 'mixWithOthers' };
const RECORDING: AudioMode = { allowsRecording: true, playsInSilentMode: true, interruptionMode: 'mixWithOthers' };

/**
 * What every player is made with. Without it an iPhone switches the whole session off a moment after any one sound
 * pauses or ends, which cuts off a take just begun and the sound of a video.
 */
export const PLAYER = { keepAudioSessionActive: true } as const;

/** How long the session stays on listening after the last listening screen closes, so moving between two never flickers. */
export const LINGER_MS = 1500;

type SetMode = (mode: AudioMode) => Promise<void>;

let setter: SetMode | null | undefined;
function setMode(): SetMode | null {
  if (setter !== undefined) return setter;
  setter = null;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return setter;
  try {
    // Required rather than imported: the web bundle and tests must never evaluate the native module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    setter = (require('expo-audio') as { setAudioModeAsync: SetMode }).setAudioModeAsync;
  } catch {
    setter = null;
  }
  return setter;
}

let holds = 0;
let recording = false;
let applied: AudioMode | null = null;
let linger: ReturnType<typeof setTimeout> | null = null;
// Each change waits for the one before, so the last one asked for is the one the phone ends on.
let chain: Promise<void> = Promise.resolve();

function wanted(): AudioMode {
  if (recording) return RECORDING;
  // Still listening for a moment after the last listening screen closes.
  return holds > 0 || linger !== null ? LISTENING : AMBIENT;
}

function apply(): Promise<void> {
  const mode = wanted();
  if (mode === applied) return chain;
  applied = mode;
  const set = setMode();
  if (!set) return chain;
  chain = chain.then(() => set(mode)).catch(() => undefined);
  return chain;
}

/** Puts the session in its resting mode at launch. */
export function prepareAudioSession(): Promise<void> {
  return apply();
}

/** Says it once more, for after something else in the app has set the session its own way; resolves once the phone has it. */
export function sessionAgain(): Promise<void> {
  applied = null;
  return apply();
}

/** Keeps the session on listening until the returned release is called (once; later calls do nothing). */
export function holdListening(): () => void {
  holds += 1;
  if (linger) clearTimeout(linger);
  linger = null;
  void apply();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds > 0) return;
    if (linger) clearTimeout(linger);
    linger = setTimeout(() => {
      linger = null;
      void apply();
    }, LINGER_MS);
  };
}

/** Holds the session on listening for as long as the calling screen is mounted, or while something on it plays (`on`). */
export function useListening(on = true): void {
  useEffect(() => (on ? holdListening() : undefined), [on]);
}

/** Switches the session to recording for a take, or back to what it was; resolves once the phone has switched. */
export function recordingSession(on: boolean): Promise<void> {
  recording = on;
  return apply();
}

/** The current resting or held mode, for tests. */
export function audioSessionState(): 'ambient' | 'listening' | 'recording' {
  const mode = wanted();
  return mode === RECORDING ? 'recording' : mode === LISTENING ? 'listening' : 'ambient';
}

/** Forgets every hold, for tests, with what the phone is told in place of the native module. */
export function resetAudioSession(set?: SetMode): void {
  if (set) setter = set;
  holds = 0;
  recording = false;
  applied = null;
  if (linger) clearTimeout(linger);
  linger = null;
  chain = Promise.resolve();
}
