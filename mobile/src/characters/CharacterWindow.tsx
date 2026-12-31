import { useEffect, useMemo } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { WINDOW_PLACE, WINDOW_POP, WINDOW_VIEW, windowArt, type RecordingVoice, type SpeakerId } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo } from '../theme/animate';
import { useTheme } from '../theme/ThemeProvider';
import { useDrawnReaction } from './reactions';
import { SpeakingCharacter, type CharacterReaction } from './SpeakingCharacter';
import type { PlaybackClock } from './voice';
import { shareOrigin } from '../theme/turnPoint';
import { useAnimated } from '../theme/useAnimated';

/** How far past the window's top and sides a hop or ear twitch may carry him before he is clipped, as a share of its height. */
const ROOM = 0.3;

/** What is being said at the window, read like a player: the clock, whether it runs, and a name for the line. */
export interface WindowSpeech {
  player: PlaybackClock | null;
  playing: boolean;
  source: string | null;
  /** The recording's own mouth movements, when it has them. */
  voice?: RecordingVoice | null;
}

export interface CharacterWindowProps {
  speaker: SpeakerId;
  /** How tall the window is drawn, in points; its width follows. */
  size: number;
  reaction?: CharacterReaction | null;
  flip?: boolean;
  /** They come in at the window as it appears; false, they are there already. */
  pop?: boolean;
  /** The line being said, and its clock; null, they are quiet. */
  speech?: WindowSpeech | null;
  text?: string | null;
  /** They say a recording here, so a screen reader hears who; otherwise the window is decoration. */
  named?: boolean;
  /** A tap on them, usually to say it again. */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Whoever speaks at a village-room window (shared `windowArt`), with sky and mountains behind. Hevalo puts his head in
 * over the sill; Hamo and Xezo stand outside, seen through the opening. As the window appears they rise in on a spring,
 * growing slightly as they near and the shadow arriving with them, all on one value; under Reduce Motion they are just
 * there. They blink, glance, and cheer or tilt their head at a `reaction`.
 *
 * Given `speech` they lip-sync to its clock, from the recording's own movements or from the line's `text`; the lines
 * they say to an answer (characters/reactions.ts) take over while those play. `flip` mirrors them and the window.
 */
export function CharacterWindow({
  speaker,
  size,
  reaction = null,
  flip = false,
  pop = true,
  speech = null,
  text = null,
  named = false,
  onPress,
  style,
}: CharacterWindowProps): React.JSX.Element {
  const { scheme } = useTheme();
  const reduce = useReducedMotion();
  const said = useDrawnReaction(speaker);
  const art = useMemo(() => windowArt({ dark: scheme === 'dark' }), [scheme]);
  const width = (size * WINDOW_VIEW.w) / WINDOW_VIEW.h;
  const drop = WINDOW_PLACE.drop * size;
  const rise = useAnimated(pop && !reduce ? drop : 0);

  useEffect(() => {
    // Asked for less motion — an answer that may arrive a moment after he appears — he is simply there.
    if (!pop || reduce) {
      rise.stopAnimation();
      rise.setValue(0);
      return;
    }
    const up = springTo(rise, 0, 'bouncy', WINDOW_POP.delayMs);
    up.start();
    return () => up.stop();
    // Once, as he appears; a new size moves nothing.
  }, [pop, reduce, rise]);

  // Farther off as he waits under the sill, and his shadow not on it yet.
  const { grow, shade } = useMemo(
    () => ({
      grow: rise.interpolate({ inputRange: [0, drop], outputRange: [1, WINDOW_PLACE.far] }),
      shade: rise.interpolate({ inputRange: [0, drop], outputRange: [1, 0], extrapolate: 'clamp' }),
    }),
    [rise, drop],
  );

  const person = speaker === 'hevalo' ? null : WINDOW_PLACE.people[speaker];
  const { figure, through } = person ?? WINDOW_PLACE;
  const room = size * ROOM;
  // He is clipped at the sill only, so an ear or antler may reach past the window into the room; a person by the opening.
  const { opening } = WINDOW_PLACE;
  const seen = person
    ? { left: opening.left * width, top: opening.top * size, width: opening.width * width, height: opening.height * size }
    : { left: -room, top: -room, width: width + room * 2, height: WINDOW_PLACE.sill * size + room };
  const arch = person ? seen.width / 2 : 0;
  const start = flip ? 1 - figure.left - figure.width : figure.left;
  const reacting = said && !speech?.playing ? said : null;
  const mirrored = flip ? styles.flip : null;
  return (
    <View style={[{ width, height: size }, style]} pointerEvents={onPress ? 'box-none' : 'none'} aria-hidden={!named} testID={person ? 'character-window' : 'hevalo-window'}>
      <View style={[StyleSheet.absoluteFill, mirrored]} pointerEvents="none">
        <SvgXml xml={art.back} width={width} height={size} />
      </View>
      <View style={[styles.cut, seen, { borderTopLeftRadius: arch, borderTopRightRadius: arch }]} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.place,
            {
              left: start * width - seen.left,
              top: figure.top * size - seen.top,
              transformOrigin: shareOrigin(flip ? 1 - through.x : through.x, through.y),
              transform: [{ translateY: rise }, { scale: grow }],
            },
          ]}
          testID="window-figure"
        >
          <SpeakingCharacter
            speaker={speaker}
            player={(reacting ?? speech)?.player ?? null}
            playing={(reacting ?? speech)?.playing ?? false}
            source={(reacting ?? speech)?.source ?? null}
            voice={reacting ? (reacting.clip.voice ?? null) : (speech?.voice ?? null)}
            text={reacting ? reacting.text : text}
            crop={person ? 'half' : 'head'}
            size={figure.width * width}
            flip={flip}
            reaction={reaction}
            onPress={onPress}
          />
        </Animated.View>
      </View>
      <View style={[StyleSheet.absoluteFill, mirrored]} pointerEvents="none">
        <SvgXml xml={art.front} width={width} height={size} />
      </View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, mirrored, { opacity: shade }]} testID="window-shadow">
        <SvgXml xml={art.shadow} width={width} height={size} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  flip: { transform: [{ scaleX: -1 }] },
  cut: { position: 'absolute', overflow: 'hidden' },
  place: { position: 'absolute' },
});
