import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { useSteady } from '../../theme/useSteady';

/**
 * The players behind a day's videos. The one looked at and the one after it are there, so the next begins at once; every
 * other is let go of, since a phone can hold only a few. A player begins silent and is given its sound by `Film`.
 */

/** A video as the camera left it. */
export interface Film {
  uri: string;
  ms: number;
}

/** Enough of the next one to begin with, and no more: it may never be looked at. */
const AHEAD_S = 4;

function begin(url: string): VideoPlayer {
  const player = createVideoPlayer({ uri: url });
  player.audioMixingMode = 'mixWithOthers';
  player.volume = 0;
  // A browser starts nothing with a sound before the first tap, and a silent one always.
  if (Platform.OS === 'web') player.muted = true;
  else player.bufferOptions = { preferredForwardBufferDuration: AHEAD_S, minBufferForPlayback: 0.5 };
  return player;
}

const NONE: ReadonlyMap<string, VideoPlayer> = new Map();

/** A player for each of `wanted`, by its id and kept while it stays among them, even if its address is signed anew meanwhile. */
export function useFilms(wanted: readonly { id: string; url: string | null | undefined }[]): ReadonlyMap<string, VideoPlayer> {
  const held = useRef(new Map<string, VideoPlayer>());
  const [films, setFilms] = useState(NONE);
  const there = wanted.filter((one) => one.url);
  const key = there.map((one) => one.id).join('\n');

  // Let go of only once nothing on the screen shows it any more. This stands before the choosing below: after it, it
  // would let go of players just made, which nothing shows yet, and a phone closes the app over one used after that.
  useEffect(() => {
    for (const [id, player] of held.current) {
      if (films.get(id) === player) continue;
      held.current.delete(id);
      player.release();
    }
  }, [films]);

  const choose = useSteady(() => {
    for (const { id, url } of there) if (url && !held.current.has(id)) held.current.set(id, begin(url));
    setFilms(there.length === 0 ? NONE : new Map(there.map(({ id }) => [id, held.current.get(id)!])));
  });
  useEffect(() => choose(), [key, choose]);

  useEffect(() => {
    const all = held.current;
    return () => {
      for (const player of all.values()) player.release();
      all.clear();
    };
  }, []);
  return films;
}
