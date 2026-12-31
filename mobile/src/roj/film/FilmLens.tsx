import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { CameraView, useMicrophonePermissions } from 'expo-camera';
import Svg, { Circle } from 'react-native-svg';
import { ROJ_VIDEO_MAX_SECONDS } from '@kurda/shared';
import type { LensSide } from '../../../modules/hevalo-lens';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { LensTouch } from '../../camera/LensTouch';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { useAwakeWhile } from '../../recording/awake';
import { hushVoices } from '../../recording/oneVoice';
import { springTo } from '../../theme/animate';
import { ON_MEDIA } from '../../theme/MediaGlass';
import { heldDim } from '../../theme/MotionParts';
import { Pressable } from '../../theme/Pressable';
import { radii } from '../../theme/tokens';
import { useSteady } from '../../theme/useSteady';
import { useAnimated } from '../../theme/useAnimated';
import type { Film } from './films';

/**
 * The camera for a video: a tap begins it and another ends it, and it ends by itself once the ring round the button is
 * full. It is recorded small enough to go up in seconds. Without the microphone it is a video without a sound.
 */

const QUALITY = '720p';
/** Plenty for a phone's screen at that size; fifteen seconds come to about four megabytes. */
const BITS = 2_200_000;
/** Anything shorter was a slip of the finger, and some phones keep nothing of it: the end waits until then. */
const LEAST_MS = 1000;
/** Two fingers bring it nearer up to this; the phone counts the same way from 0 to 1. */
const NEAREST = 8;

const zoomOf = (near: number): number => Math.min(0.5, Math.log2(near) / 8);

export interface FilmLens {
  side: LensSide;
  recording: boolean;
  /** It shows, and the microphone was asked about. */
  ready: boolean;
  /** Begins, or ends what was begun. */
  press: () => void;
  view: React.RefObject<CameraView | null>;
  near: number;
  setNear: (near: number) => void;
  sound: boolean;
  onReady: () => void;
}

export function useFilmLens({ live, side, onFilm }: { live: boolean; side: LensSide; onFilm: (film: Film) => void }): FilmLens {
  const [microphone, askMicrophone] = useMicrophonePermissions();
  const asked = useRef(false);
  useEffect(() => {
    if (!live || !microphone || microphone.granted || !microphone.canAskAgain || asked.current) return;
    asked.current = true;
    void askMicrophone();
  }, [live, microphone, askMicrophone]);
  const answered = microphone !== null && (microphone.granted || !microphone.canAskAgain || microphone.status === 'denied');

  const view = useRef<CameraView | null>(null);
  /** The side that shows: each is a camera of its own, and starts anew. */
  const [shows, setShows] = useState<LensSide | null>(null);
  const [near, setNear] = useState(1);
  const [recording, setRecording] = useState(false);
  const since = useRef(0);
  const until = useRef(0);
  const ending = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Which recording counts: one whose page was left does not. */
  const turn = useRef(0);
  const ready = live && answered && shows === side;

  const end = useSteady(() => {
    if (ending.current) return;
    const stop = (): void => {
      until.current = Date.now();
      view.current?.stopRecording();
    };
    ending.current = setTimeout(stop, Math.max(0, LEAST_MS - (Date.now() - since.current)));
  });
  const finished = useSteady((film: Film) => onFilm(film));

  const begin = async (): Promise<void> => {
    const mine = ++turn.current;
    hushVoices();
    haptic('tap');
    since.current = Date.now();
    until.current = 0;
    setRecording(true);
    let uri: string | undefined;
    try {
      uri = (await view.current?.recordAsync({ maxDuration: ROJ_VIDEO_MAX_SECONDS, codec: 'avc1' }))?.uri;
    } catch {
      uri = undefined;
    }
    if (ending.current) clearTimeout(ending.current);
    ending.current = null;
    if (mine !== turn.current) return;
    setRecording(false);
    const ms = Math.min(ROJ_VIDEO_MAX_SECONDS * 1000, (until.current || Date.now()) - since.current);
    if (uri && ms >= LEAST_MS / 2) {
      haptic('tap');
      finished({ uri, ms });
    } else haptic('error');
  };

  // Left while it records, whichever way: nothing of it is kept.
  useEffect(() => {
    if (!live) return undefined;
    const camera = view;
    return () => {
      if (since.current === 0) return;
      turn.current += 1;
      camera.current?.stopRecording();
      setRecording(false);
    };
  }, [live]);
  useAwakeWhile(recording);

  return {
    side,
    recording,
    ready,
    press: () => {
      if (recording) end();
      else if (ready) void begin();
    },
    view,
    near,
    setNear,
    sound: microphone?.granted === true,
    onReady: () => setShows(side),
  };
}

/** What it sees, filling its place. */
export function FilmPicture({ lens, torch, onTurn, onBroken }: { lens: FilmLens; torch: boolean; onTurn: () => void; onBroken: () => void }): React.JSX.Element {
  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <CameraView
          key={lens.side}
          ref={lens.view}
          style={StyleSheet.absoluteFill}
          mode="video"
          facing={lens.side}
          mirror
          mute={!lens.sound}
          enableTorch={torch && lens.side === 'back'}
          videoQuality={QUALITY}
          videoBitrate={BITS}
          zoom={zoomOf(lens.near)}
          onCameraReady={lens.onReady}
          onMountError={onBroken}
        />
        {lens.ready ? null : <View style={[StyleSheet.absoluteFill, styles.night]} />}
      </View>
      <LensTouch
        near={lens.near}
        onNear={(factor) => lens.setNear(Math.min(NEAREST, Math.max(1, factor)))}
        onPoint={() => undefined}
        onTwice={lens.recording ? undefined : onTurn}
        testID="roj-film-touch"
      />
    </>
  );
}

const BUTTON = 78;
const RIM = 5;
const DISC = 60;
const LINE = Math.PI * (BUTTON - RIM);
const RED = '#E5383B';
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The button: a red disc that becomes a square while it records, and the seconds filling the ring round it. */
export function FilmButton({ lens, testID }: { lens: FilmLens; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const { recording, ready } = lens;
  const filled = useAnimated(0);
  const pressed = useAnimated(0);
  useEffect(() => {
    if (!recording) {
      filled.setValue(0);
      return undefined;
    }
    AccessibilityInfo.announceForAccessibility?.(t('roj.film.recording'));
    const run = Animated.timing(filled, { toValue: 1, duration: ROJ_VIDEO_MAX_SECONDS * 1000, easing: Easing.linear, useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [recording, filled, t]);
  useEffect(() => {
    if (reduce) pressed.setValue(recording ? 1 : 0);
    else springTo(pressed, recording ? 1 : 0, 'chrome').start();
  }, [recording, reduce, pressed]);
  return (
    <Pressable
      onPress={lens.press}
      haptic={false}
      disabled={!ready && !recording}
      accessibilityRole="button"
      accessibilityLabel={t(recording ? 'roj.film.stop' : 'roj.film.start')}
      accessibilityState={{ disabled: !ready && !recording }}
      testID={testID}
      style={({ pressed: held }) => [styles.button, !ready && !recording && styles.waiting, held && heldDim]}
    >
      <Svg width={BUTTON} height={BUTTON} style={StyleSheet.absoluteFill}>
        <Circle cx={BUTTON / 2} cy={BUTTON / 2} r={(BUTTON - RIM) / 2} stroke={recording ? ON_MEDIA.rim : ON_MEDIA.ink} strokeWidth={RIM} fill="none" />
        {recording ? (
          <AnimatedCircle
            cx={BUTTON / 2}
            cy={BUTTON / 2}
            r={(BUTTON - RIM) / 2}
            stroke={ON_MEDIA.ink}
            strokeWidth={RIM}
            strokeLinecap="round"
            strokeDasharray={[LINE, LINE]}
            strokeDashoffset={filled.interpolate({ inputRange: [0, 1], outputRange: [LINE, 0] })}
            fill="none"
            transform={`rotate(-90 ${BUTTON / 2} ${BUTTON / 2})`}
          />
        ) : null}
      </Svg>
      <Animated.View style={[styles.disc, { opacity: pressed.interpolate({ inputRange: [0, 1], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
      <Animated.View style={[styles.square, { transform: [{ scale: pressed.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) }], opacity: pressed }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  night: { backgroundColor: '#17242B' },
  button: { width: BUTTON, height: BUTTON, alignItems: 'center', justifyContent: 'center' },
  waiting: { opacity: 0.5 },
  disc: { width: DISC, height: DISC, borderRadius: radii.pill, backgroundColor: RED },
  square: { position: 'absolute', width: 30, height: 30, borderRadius: radii.sm, backgroundColor: RED },
});
