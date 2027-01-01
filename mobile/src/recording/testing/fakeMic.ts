import { useEffect, useState } from 'react';
import { resetAudioSession } from '../audioSession';

/**
 * Fakes for expo-audio's recorder and player and for expo-file-system, for tests of speaking exercises and voices.
 *
 * The permission answer is set by the test (`mic.answer`, or `mic.failToAsk`), audio modes are recorded in order
 * (`mic.modes`), and takes run on the test's clock (`mic.recorder.run(ms)`). As on iOS, a take's clock resets to
 * zero when it stops, so reading the duration after stopping is caught. Each take gets its own file in
 * `mic.files` until deleted.
 *
 * Wire with `vi.mock('expo-audio', () => import('…/recording/testing/fakeMic'))`, and the same for
 * 'expo-file-system/legacy'.
 */

interface Permission {
  granted: boolean;
  canAskAgain: boolean;
  status: 'granted' | 'denied';
  expires: 'never';
}

export const GRANTED: Permission = { granted: true, canAskAgain: true, status: 'granted', expires: 'never' };
export const DENIED: Permission = { granted: false, canAskAgain: false, status: 'denied', expires: 'never' };

export class FakeRecorder {
  uri: string | null = null;
  private on = false;
  private ms = 0;
  /** How loud the phone finds the moment, in decibels; undefined on one that measures none. */
  metering: number | undefined = undefined;
  private readonly listeners = new Set<() => void>();

  async prepareToRecordAsync(options?: unknown): Promise<void> {
    if (mic.failToPrepare) throw new Error('the microphone is in use');
    mic.prepared.push(options);
    mic.takes += 1;
    this.uri = `file:///cache/Audio/take-${mic.takes}.m4a`;
    mic.files.set(this.uri, mic.nextSize);
    mic.calls.push('prepare');
  }

  record(): void {
    this.on = true;
    this.ms = 0;
    mic.calls.push('record');
    this.emit();
  }

  async stop(): Promise<void> {
    this.on = false;
    this.ms = 0;
    mic.calls.push('stop');
    this.emit();
  }

  getStatus(): { canRecord: boolean; isRecording: boolean; durationMillis: number; mediaServicesDidReset: boolean; url: string | null; metering?: number } {
    return { canRecord: true, isRecording: this.on, durationMillis: this.ms, mediaServicesDidReset: false, url: this.uri, metering: this.metering };
  }

  /** The take goes on for `ms` more, as loud as `db`. */
  run(ms: number, db?: number): void {
    this.metering = db;
    this.ms += ms;
    this.emit();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }
}

export const mic = {
  /** What a request for the microphone is answered with. */
  answer: GRANTED,
  /** What asking again later finds (Settings visited in the meantime); `answer` when unset. */
  later: null as Permission | Promise<Permission> | null,
  /** Every audio mode set, in order. */
  modes: [] as Array<Record<string, unknown>>,
  /** What the recorder was asked, in order: ask, prepare, record, stop. */
  calls: [] as string[],
  /** The options each take was readied with. */
  prepared: [] as unknown[],
  /** The take files on the device, and their size in bytes. */
  files: new Map<string, number>(),
  deleted: [] as string[],
  takes: 0,
  /** How big the next take's file turns out. */
  nextSize: 24_000,
  failToPrepare: false,
  /** The request for the microphone itself goes wrong: no answer, an error. */
  failToAsk: false,
  /** The recorder the component under test made. */
  recorder: null as FakeRecorder | null,
  /** The players it made, in order. */
  players: [] as FakePlayer[],
  reset(): void {
    mic.answer = GRANTED;
    mic.later = null;
    mic.modes = [];
    // The app's one audio session tells this fake, as it tells expo-audio on a phone.
    resetAudioSession((mode) => setAudioModeAsync({ ...mode }));
    mic.calls = [];
    mic.prepared = [];
    mic.files = new Map();
    mic.deleted = [];
    mic.takes = 0;
    mic.nextSize = 24_000;
    mic.failToPrepare = false;
    mic.failToAsk = false;
    mic.recorder = null;
    mic.players = [];
  },
};

// expo-audio

export const RecordingPresets = { HIGH_QUALITY: { extension: '.m4a' } };

export async function requestRecordingPermissionsAsync(): Promise<Permission> {
  mic.calls.push('ask');
  if (mic.failToAsk) throw new Error('the microphone could not be asked for');
  return mic.answer;
}

export async function getRecordingPermissionsAsync(): Promise<Permission> {
  return mic.later ?? mic.answer;
}

export async function setAudioModeAsync(mode: Record<string, unknown>): Promise<void> {
  mic.modes.push(mode);
}

export function useAudioRecorder(): FakeRecorder {
  const [recorder] = useState(() => new FakeRecorder());
  mic.recorder = recorder;
  return recorder;
}

/** The recorder's state, read whenever it changes (the real hook polls for it). */
export function useAudioRecorderState(recorder: FakeRecorder): ReturnType<FakeRecorder['getStatus']> {
  const [, redraw] = useState(0);
  useEffect(() => recorder.subscribe(() => redraw((n) => n + 1)), [recorder]);
  return recorder.getStatus();
}

/** A player: what it was asked is kept, and a test moves it along (`goTo`, `finish`). */
export class FakePlayer {
  source: string | null = null;
  status = { playing: false, isLoaded: false, currentTime: 0, duration: 0, didJustFinish: false };
  readonly asked: string[] = [];
  private readonly listeners = new Set<() => void>();

  replace(source: { uri: string }): void {
    this.source = source.uri;
    this.asked.push(`load ${source.uri}`);
    this.tell({ isLoaded: true, currentTime: 0 });
  }
  play(): void {
    this.asked.push('play');
    this.tell({ playing: true, didJustFinish: false });
  }
  pause(): void {
    this.asked.push('pause');
    this.tell({ playing: false });
  }
  setPlaybackRate(rate: number): void {
    this.asked.push(`rate ${rate}`);
  }
  shouldCorrectPitch = false;
  volume = 1;
  get isLoaded(): boolean {
    return this.status.isLoaded;
  }
  get currentTime(): number {
    return this.status.currentTime;
  }
  async seekTo(seconds: number): Promise<void> {
    this.asked.push(`seek ${seconds}`);
    this.tell({ currentTime: seconds });
  }
  goTo(currentTime: number): void {
    this.tell({ currentTime });
  }
  finish(): void {
    this.tell({ playing: false, didJustFinish: true });
  }
  tell(change: Partial<FakePlayer['status']>): void {
    this.status = { ...this.status, ...change };
    for (const l of [...this.listeners]) l();
  }
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  /** Of what the real one says, only how it stands. */
  addListener(_: string, listener: (status: FakePlayer['status']) => void): { remove: () => void } {
    return { remove: this.subscribe(() => listener(this.status)) };
  }
  release(): void {
    this.asked.push('release');
  }
}

export function createAudioPlayer(): FakePlayer {
  const player = new FakePlayer();
  mic.players.push(player);
  return player;
}

export function useAudioPlayer(): FakePlayer {
  const [player] = useState(() => new FakePlayer());
  useEffect(() => {
    mic.players.push(player);
  }, [player]);
  return player;
}

export function useAudioPlayerStatus(player: FakePlayer): FakePlayer['status'] {
  const [, redraw] = useState(0);
  useEffect(() => player.subscribe(() => redraw((n) => n + 1)), [player]);
  return player.status;
}

// expo-file-system/legacy

/** Nowhere to keep a copy, so a take stays where it was written. */
export const documentDirectory = null;

export async function getInfoAsync(uri: string): Promise<{ exists: true; size: number } | { exists: false }> {
  const size = mic.files.get(uri);
  return size === undefined ? { exists: false } : { exists: true, size };
}

export async function deleteAsync(uri: string): Promise<void> {
  mic.files.delete(uri);
  mic.deleted.push(uri);
}
