import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { VideoPlayer } from 'expo-video';
import { setPostSound, usePostSound } from '../../feed/voice/postSound';
import { haptic } from '../../feedback/haptics';
import { useFilmPref } from '../../feedback/filmPref';
import { useAuth } from '../../auth/AuthContext';
import { isKnownAdult } from '../../gifts/nudges';
import { useI18n } from '../../i18n/I18nContext';
import { MediaGlassButton, ON_MEDIA } from '../../theme/MediaGlass';
import { useSteady } from '../../theme/useSteady';
import { FilmView } from './FilmView';

/**
 * A video as a day plays it: over its first picture, by itself or after a tap on the button in its middle, with a wheel
 * only once it has kept somebody waiting. How much of it was watched is told once, as it is left.
 */
export interface Playable {
  /** Nothing yet, for the moment it takes to make one. */
  player: VideoPlayer | undefined;
  /** It plays: by itself, or somebody asked it to. */
  asked: boolean;
  onAsk: () => void;
  running: boolean;
  /** At its end it begins again. */
  loop?: boolean;
  /** It is out of sight, though still there to come back to. */
  away?: boolean;
  onGoing?: (going: boolean) => void;
  onEnd?: () => void;
  /** It cannot be played; its first picture stays, as a photo would. */
  onLost: () => void;
  onLeft?: (ms: number, ended: boolean) => void;
}

/** So long without moving is a wait worth showing. */
const SLOW_MS = 500;
/** Less than this more than was told is let go: a video put out of sight and then away would tell twice. */
const WORTH_MS = 300;

export function RojFilm({ player, asked, onAsk, running, loop, away = false, onGoing, onEnd, onLost, onLeft }: Playable): React.JSX.Element {
  const { t } = useI18n();
  const watched = useRef({ ms: 0, since: 0, ended: false, told: 0, toldEnded: false });
  const [going, setGoing] = useState(false);
  const [slow, setSlow] = useState(false);
  const late = running && !going;
  useEffect(() => {
    if (!late) {
      setSlow(false);
      return undefined;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [late]);

  const moves = (now: boolean): void => {
    const seen = watched.current;
    if (seen.since > 0) seen.ms += Date.now() - seen.since;
    seen.since = now ? Date.now() : 0;
    setGoing(now);
    onGoing?.(now);
  };
  const tell = useSteady(() => {
    const { ms, since, ended, told, toldEnded } = watched.current;
    const all = ms + (since > 0 ? Date.now() - since : 0);
    if (all === 0 || (told > 0 && all - told < WORTH_MS && ended === toldEnded)) return;
    Object.assign(watched.current, { told: all, toldEnded: ended });
    onLeft?.(all, ended);
  });
  useEffect(() => () => tell(), [tell]);
  useEffect(() => {
    if (away) tell();
  }, [away, tell]);

  return (
    <>
      {player ? (
        <FilmView
          player={player}
          running={running}
          loop={loop}
          onGoing={moves}
          onEnd={() => {
            watched.current.ended = true;
            onEnd?.();
          }}
          onFailed={onLost}
        />
      ) : null}
      {!asked ? (
        <View style={styles.middle} pointerEvents="box-none">
          <MediaGlassButton
            icon="audio-play"
            label={t('roj.film.play')}
            size={PLAY}
            iconSize={36}
            onPress={() => {
              haptic('tap');
              onAsk();
            }}
            testID="roj-film-play"
          />
        </View>
      ) : slow ? (
        <View style={styles.middle} pointerEvents="none">
          <ActivityIndicator color={ON_MEDIA.ink} />
        </View>
      ) : null}
    </>
  );
}

/** Whether videos start by themselves for the reader: under 18 never, and for everybody else unless they turned it off. */
export function useFilmsByThemselves(): boolean {
  const { user } = useAuth();
  const [on] = useFilmPref();
  return on && isKnownAdult(user);
}

/** The sound of videos, on or off for all of them and for the voices of posts, as one choice. */
export function FilmSound({ style, still = false }: { style: StyleProp<ViewStyle>; still?: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const off = usePostSound() === 'off';
  return (
    <View style={[styles.sound, style]}>
      <MediaGlassButton
        icon={off ? 'speaker-off' : 'speaker-high'}
        label={t(off ? 'roj.film.soundOn' : 'roj.film.soundOff')}
        size={44}
        onPress={() => {
          haptic('select');
          setPostSound(off ? 'on' : 'off');
        }}
        testID={still ? undefined : 'roj-film-sound'}
      />
    </View>
  );
}

const PLAY = 76;
const styles = StyleSheet.create({
  middle: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  sound: { position: 'absolute' },
});
