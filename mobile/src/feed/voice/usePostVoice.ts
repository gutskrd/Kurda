import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import type { PostVoice } from '@kurda/shared';
import { useScreenAwake } from '../../a11y/useMotionAlive';
import { useScreenReaderAnswer } from '../../a11y/useScreenReader';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { useListening } from '../../recording/audioSession';
import { useAwakeWhile } from '../../recording/awake';
import { leaveTurn, takeTurn } from '../../recording/oneVoice';
import { showNotice } from '../../theme/notice';
import { useSteady } from '../../theme/useSteady';
import { heardOut, leaveVoice, onVoiceLeft, setHeardOut, takeVoice } from './carriedVoice';
import { setPostSound, usePostSound } from './postSound';

/**
 * The voice of a post, heard as its page comes to stand on the screen and gone as it is left: turned away, covered by
 * another screen, or with the app. One is heard at a time in the whole app. It is played once, not over and over, and
 * goes on where the same post is met next (carriedVoice.ts). Under a screen reader nothing starts by itself.
 */

/** A page has to stand for a moment first, so pages flicked past stay silent. */
export const STANDS_MS = 220;
/** A voice that is left sinks away over this long, since one cut off clicks. */
export const SINKS_MS = 140;
/** One that has not begun this long after it was asked for cannot be reached. */
const REACHED_MS = 10_000;
/** There and yet not sounding for this long, the phone is keeping it quiet. */
const HELD_BACK_MS = 1500;
/** How often the phone says where it is. What moves on the screen runs by itself in between. */
const TICK_MS = 250;

export interface HeardVoice {
  /** Asked for and not stopped since. */
  on: boolean;
  /** Heard at this moment. */
  sounding: boolean;
  /** Turned off here or on another post. */
  off: boolean;
  /** Where it is, and how long it runs. */
  second: number;
  seconds: number;
  press: () => void;
}

/** Where the voice stands. */
export interface VoicePlace {
  /** Its page is the one on screen. */
  front?: boolean;
  /** Its page is that one or beside it. */
  near?: boolean;
  /** It starts as its page comes to stand, unless turned off. */
  byItself?: boolean;
}

export function usePostVoice(voice: PostVoice, { front = true, near = front, byItself = false }: VoicePlace): HeardVoice {
  const { url } = voice;
  const { t } = useI18n();
  const awake = useScreenAwake() && front;
  const reader = useScreenReaderAnswer();
  const sound = usePostSound();
  const player = useAudioPlayer(null, { updateInterval: TICK_MS });
  const status = useAudioPlayerStatus(player);
  const [asked, setAsked] = useState<{ from: number; byHand: boolean } | null>(null);
  const on = asked !== null;
  const { playing, isLoaded, didJustFinish } = status;
  useListening(on && (asked.byHand || sound === 'on'));
  useAwakeWhile(on);
  const loaded = useRef<string | null>(null);
  const sinking = useRef<ReturnType<typeof setInterval> | null>(null);
  // The second it goes on from.
  const rests = useRef(0);
  const seconds = voice.ms > 0 ? voice.ms / 1000 : status.duration || 0;
  const second = on && !playing ? asked.from : status.currentTime;

  const load = useCallback(() => {
    if (!url || loaded.current === url) return;
    loaded.current = url;
    player.replace({ uri: url });
  }, [player, url]);
  const silence = useCallback(() => {
    setAsked(null);
    surface(sinking);
    try {
      player.pause();
    } catch {
      // Let go of with its screen.
    }
  }, [player]);
  const start = useSteady((from: number, byHand: boolean) => {
    if (!url) return;
    takeTurn(silence);
    surface(sinking);
    player.volume = 1;
    load();
    if (Math.abs(player.currentTime - from) > 0.3) void player.seekTo(from);
    player.play();
    setAsked({ from, byHand });
  });
  const stop = useSteady(() => {
    if (!on) return;
    rests.current = second;
    // Nothing runs once the app itself has gone, so there it stops at once.
    if (AppState.currentState !== 'active' || !playing) return silence();
    setAsked(null);
    sink(player, sinking);
  });

  const press = useSteady(() => {
    haptic('select');
    if (on) {
      if (byItself) setPostSound('off');
      stop();
      return;
    }
    if (byItself) setPostSound('on');
    start(rests.current, true);
  });

  // Left while it was heard, by its screen and not by its page.
  const leave = useEffectEvent(() => {
    if (url && on && front && AppState.currentState !== 'background') leaveVoice(url, second);
  });
  const takeUp = useEffectEvent(() => {
    const from = url && !on ? takeVoice(url) : null;
    if (from !== null) start(from, sound === 'on');
  });
  useEffect(() => {
    if (!awake) {
      leave();
      stop();
      return undefined;
    }
    takeUp();
    return onVoiceLeft(() => takeUp());
  }, [awake, stop]);
  useEffect(
    () => () => {
      leave();
      leaveTurn(silence);
      surface(sinking);
    },
    [silence],
  );
  // A page turned away begins anew when it is turned back to.
  useEffect(() => {
    if (front) return;
    rests.current = 0;
    if (heardOut() === url) setHeardOut(null);
  }, [front, url]);

  // The pages beside the one shown have theirs ready, so it is there with the page.
  const willing = byItself && url !== null && sound !== 'off' && reader === false;
  useEffect(() => {
    if (willing && near) load();
  }, [willing, near, load]);
  const begin = useEffectEvent(() => {
    if (!on && heardOut() !== url) start(rests.current, false);
  });
  useEffect(() => {
    if (!willing || !awake) return undefined;
    const timer = setTimeout(() => begin(), STANDS_MS);
    return () => clearTimeout(timer);
  }, [willing, awake, url]);

  // Some phones forget a place asked for before the sound was there.
  const settle = useEffectEvent(() => {
    if (asked && status.currentTime < asked.from - 1) void player.seekTo(asked.from);
  });
  useEffect(() => {
    if (isLoaded) settle();
  }, [isLoaded]);
  const finish = useEffectEvent(() => {
    rests.current = 0;
    setHeardOut(url);
    silence();
    void player.seekTo(0);
  });
  useEffect(() => {
    if (didJustFinish) finish();
  }, [didJustFinish]);
  const giveUp = useEffectEvent(() => {
    silence();
    if (isLoaded) return;
    loaded.current = null;
    if (asked?.byHand) showNotice(t('games.hear.cantPlay'));
  });
  useEffect(() => {
    if (!on || playing) return undefined;
    const timer = setTimeout(() => giveUp(), isLoaded ? HELD_BACK_MS : REACHED_MS);
    return () => clearTimeout(timer);
  }, [on, playing, isLoaded]);

  return { on, sounding: on && playing, off: byItself && sound === 'off', second, seconds, press };
}

type Sinking = { current: ReturnType<typeof setInterval> | null };

/** Lowers a voice over a moment, then pauses it. */
function sink(player: AudioPlayer, sinking: Sinking): void {
  surface(sinking);
  const from = Date.now();
  sinking.current = setInterval(() => {
    const left = 1 - (Date.now() - from) / SINKS_MS;
    try {
      if (left > 0) {
        player.volume = left;
        return;
      }
      player.pause();
      player.volume = 1;
    } catch {
      // Let go of with its screen.
    }
    surface(sinking);
  }, 20);
}

/** No longer sinking. */
function surface(sinking: Sinking): void {
  if (sinking.current) clearInterval(sinking.current);
  sinking.current = null;
}
