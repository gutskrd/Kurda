import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import type { PlaybackClock } from '../characters/voice';
import { PLAYER, useListening } from '../recording/audioSession';
import { dropRecording, recordingAt } from '../recording/kept';
import { leaveTurn, takeTurn } from '../recording/oneVoice';

/**
 * Minimal audio playback for listening exercises, model recordings and dictionary pronunciations. Uses the DOM
 * `Audio` element where present (Expo web), which supports `playbackRate` for the 0.75× button; on a phone,
 * expo-audio's player, loaded only there since the module cannot load outside a native build. Without either,
 * `supported` is false and the caller falls back to "can't listen now". A failure surfaces via `error`, which the
 * exercise turns into a skip rather than a wrong answer. `clock` is the player, for a speaking character to follow.
 * A recording takes the app's one turn to speak (recording/oneVoice.ts), so it stops for the next one and for a take.
 */
interface WebAudioEl {
  playbackRate: number;
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  readonly ended: boolean;
  play: () => Promise<void>;
  pause: () => void;
  addEventListener: (type: string, cb: () => void) => void;
  removeEventListener: (type: string, cb: () => void) => void;
}
type AudioCtor = new (src: string) => WebAudioEl;

function audioCtor(): AudioCtor | null {
  const g = globalThis as { Audio?: AudioCtor };
  return typeof g.Audio === 'function' ? g.Audio : null;
}

/** The recordings sounding now on any screen, so a character's reaction line never starts over one (characters/reactions.ts). */
const sounding = new Set<object>();
const starts = new Set<() => void>();
const quiets = new Set<() => void>();

export function recordingSounding(): boolean {
  return sounding.size > 0;
}

/** Hears a recording start on any screen; a reaction line gives way to it. */
export function onRecordingSound(listener: () => void): () => void {
  starts.add(listener);
  return () => starts.delete(listener);
}

/** Hears every screen's recordings fall silent; a verdict's reaction line waits for it. */
export function onRecordingQuiet(listener: () => void): () => void {
  quiets.add(listener);
  return () => quiets.delete(listener);
}

function hush(player: object): void {
  if (sounding.delete(player) && sounding.size === 0) for (const l of quiets) l();
}

/** Whether this host can play recordings at all, before one is loaded. */
export function canPlayAudio(): boolean {
  return audioCtor() !== null || Platform.OS !== 'web';
}

export interface AudioControls {
  supported: boolean;
  error: boolean;
  /** The recording is playing now. */
  playing: boolean;
  /** The loaded recording's player; null until one is loaded. */
  clock: PlaybackClock | null;
  /** The URL `clock` has loaded; null until one is. */
  source: string | null;
  play: (rate?: number) => void;
  /** Loads the recording again, after `error`. */
  reload: () => void;
}

interface Loaded {
  clock: PlaybackClock;
  play: (rate: number) => void;
  stop: () => void;
  release: () => void;
}

interface Events {
  playing: (playing: boolean) => void;
  error: () => void;
}

function elementPlayback(Ctor: AudioCtor, url: string, on: Events): Loaded {
  const el = new Ctor(url);
  const failed = () => on.error();
  const started = () => on.playing(true);
  const stopped = () => on.playing(false);
  el.addEventListener('error', failed);
  el.addEventListener('play', started);
  el.addEventListener('pause', stopped);
  el.addEventListener('ended', stopped);
  return {
    clock: {
      get currentTime() {
        return el.currentTime;
      },
      get duration() {
        return el.duration;
      },
      get playing() {
        return !el.paused && !el.ended;
      },
    },
    play: (rate) => {
      el.playbackRate = rate;
      el.currentTime = 0;
      void el.play().catch(failed);
    },
    stop: () => el.pause(),
    release: () => {
      el.removeEventListener('error', failed);
      el.removeEventListener('play', started);
      el.removeEventListener('pause', stopped);
      el.removeEventListener('ended', stopped);
      el.pause();
    },
  };
}

async function phonePlayback(url: string, on: Events): Promise<Loaded> {
  const [{ createAudioPlayer }, uri] = await Promise.all([import('expo-audio'), recordingAt(url)]);
  const player = createAudioPlayer({ uri }, PLAYER);
  const sub = player.addListener('playbackStatusUpdate', (status) => {
    on.playing(status.playing);
    if (!status.error) return;
    if (uri !== url) void dropRecording(url);
    on.error();
  });
  return {
    clock: player,
    play: (rate) => {
      player.setPlaybackRate(rate);
      void player.seekTo(0);
      player.play();
    },
    stop: () => player.pause(),
    release: () => {
      sub.remove();
      player.remove();
    },
  };
}

export function useAudio(url: string | undefined): AudioControls {
  // A recording someone came to hear plays with the ring switch on silent.
  useListening();
  const Ctor = audioCtor();
  const phone = !Ctor && Platform.OS !== 'web';
  const supported = (Ctor !== null || phone) && !!url;
  const loadedRef = useRef<Loaded | null>(null);
  // Asked for before it had arrived: how fast, for the moment it does.
  const awaited = useRef<number | null>(null);
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState<{ url: string; clock: PlaybackClock } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!url || (!Ctor && !phone)) return;
    let live = true;
    let loaded: Loaded | null = null;
    const mine = {};
    const on: Events = {
      playing: (now) => {
        if (now && live && !sounding.has(mine)) {
          sounding.add(mine);
          for (const l of starts) l();
        } else if (!now) hush(mine);
        if (live) setPlaying(now);
      },
      error: () => {
        if (live) setError(true);
      },
    };
    const take = (next: Loaded): void => {
      if (!live) {
        next.release();
        return;
      }
      loaded = next;
      loadedRef.current = next;
      setCurrent({ url, clock: next.clock });
      if (awaited.current !== null) next.play(awaited.current);
      awaited.current = null;
    };
    setError(false);
    if (Ctor) take(elementPlayback(Ctor, url, on));
    else void phonePlayback(url, on).then(take, on.error);
    return () => {
      live = false;
      hush(mine);
      loaded?.release();
      loadedRef.current = null;
      awaited.current = null;
      setPlaying(false);
      setCurrent(null);
    };
  }, [Ctor, phone, url, attempt]);

  const stop = useCallback(() => {
    awaited.current = null;
    loadedRef.current?.stop();
  }, []);
  const play = useCallback(
    (rate = 1) => {
      takeTurn(stop);
      if (loadedRef.current) loadedRef.current.play(rate);
      else awaited.current = rate;
    },
    [stop],
  );
  useEffect(() => () => leaveTurn(stop), [stop]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);

  return { supported, error, playing, clock: current?.clock ?? null, source: current?.url ?? null, play, reload };
}
