import { useCallback, useEffect, useRef, useState } from 'react';
import { createAudioPlayer, type AudioPlayer, type AudioStatus } from 'expo-audio';
import { PLAYER } from './audioSession';

/** What a player says of itself, each time something changes and every moment while it plays. */
const STATUS = 'playbackStatusUpdate';

export interface LatePlayer {
  /** Null until something is heard for the first time. */
  player: AudioPlayer | null;
  /** The player, made now if nothing was heard before. */
  ready: () => AudioPlayer;
  /** Pauses it, if it was ever made. */
  pause: () => void;
}

/**
 * A player for the voices of a page, made as the first of them is played and let go of with the page. Making one holds the
 * whole page up while the phone readies its sound, and most voices on a page are never played. It says where it is every
 * `everyMs`.
 */
export function useLatePlayer(everyMs: number): LatePlayer {
  const made = useRef<AudioPlayer | null>(null);
  const [player, setPlayer] = useState<AudioPlayer | null>(null);
  const ready = useCallback((): AudioPlayer => {
    const now = made.current ?? createAudioPlayer(null, { ...PLAYER, updateInterval: everyMs });
    made.current = now;
    setPlayer(now);
    return now;
  }, [everyMs]);
  const pause = useCallback((): void => {
    const now = made.current;
    if (!now) return;
    try {
      now.pause();
    } catch {
      // Let go of with its page.
    }
  }, []);
  useEffect(
    () => () => {
      made.current?.release();
      made.current = null;
    },
    [],
  );
  return { player, ready, pause };
}

/** Tells `onStatus`, one function for as long as its component lives, what the player says. */
export function useStatusOf(player: AudioPlayer | null, onStatus: (status: AudioStatus) => void): void {
  useEffect(() => {
    if (!player) return undefined;
    const told = player.addListener(STATUS, onStatus);
    return () => told.remove();
  }, [player, onStatus]);
}
