import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useClipPlayer } from '../alphabet/useClipPlayer';
import { useSteady } from '../theme/useSteady';
import type { Voice } from './pieces';

const NOTHING: readonly string[] = [];

/** The book's one player: a line, or the lines of a conversation one after another. Null where this phone plays none. */
export function useBookVoice(): Voice | null {
  const player = useClipPlayer();
  const [asked, setAsked] = useState(NOTHING);
  const [at, setAt] = useState(0);
  const src = asked[at] ?? null;
  const on = player.isPlaying(src);
  const { supported, play: start, stop: end } = player;
  const began = useRef(false);

  const play = useCallback(
    (...srcs: string[]) => {
      began.current = false;
      setAsked(srcs);
      setAt(0);
      start(srcs[0]!);
    },
    [start],
  );
  const stop = useCallback(() => {
    began.current = false;
    setAsked(NOTHING);
    end();
  }, [end]);
  const goOn = useSteady(() => {
    const next = asked[at + 1];
    if (!next) return;
    setAt(at + 1);
    start(next);
  });
  // A line that has been heard to its end leads to the next.
  useEffect(() => {
    if (on) began.current = true;
    else if (began.current) {
      began.current = false;
      goOn();
    }
  }, [on, goOn]);

  return useMemo(() => (supported ? { play, stop, sounding: on ? src : null, asked } : null), [supported, play, stop, on, src, asked]);
}
