/**
 * The pigeon that brings a postcard: it stands on the hill with the card in its bill and nods a few times to be seen, and
 * once the card has been put away it flies off over the hill into the clouds. Under Reduce Motion and in a calm garden it only fades.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { GARDEN_MAIL_FLYING, GARDEN_MAIL_LAID, type GardenBox, type GardenLight } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { ANIMAL_MOVES, moveOf } from './animalMoves';
import { useGardenStill } from './calm';
import { Lit, UNSEEN } from './Lit';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

const NOD = ANIMAL_MOVES.hoopoe;
/** The nods after it is first seen, and the wait before each. */
const NODS = { times: 3, first: 900, every: 2600 } as const;
/** The way off: how long, the wing beats on it, and how far it goes in heights of the picture. */
const AWAY = { ms: 2300, beats: 14, left: 8, up: 15, small: 0.6 } as const;
const FADE_MS = 220;

const STEPS = Array.from({ length: 13 }, (_, i) => i / 12);
/** It lifts slowly and leaves quickly: the flight as one timing, sampled along its curve. */
const gone = (p: number): number => p ** 1.6;
/** One beat after the other: a frame shows for half a beat, then the other. */
const BEAT = Array.from({ length: AWAY.beats * 2 }, (_, i) => i / (AWAY.beats * 2));
const beatRange = [...BEAT.flatMap((at, i) => (i === 0 ? [0] : [at - 0.0001, at])), 1];
const beatOf = (frame: 0 | 1): number[] => [...BEAT.flatMap((_, i) => (i === 0 ? [i % 2 === frame ? 1 : 0] : [(i - 1) % 2 === frame ? 1 : 0, i % 2 === frame ? 1 : 0])), (BEAT.length - 1) % 2 === frame ? 1 : 0];

export interface PlacedBox {
  position: 'absolute';
  left: number;
  top: number;
  width: number;
  height: number;
}

export function MailPigeon({ here, placed, light, lively }: { here: boolean; placed: (box: GardenBox) => PlacedBox; light: GardenLight | null; lively: boolean }): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const calm = useGardenStill();
  const still = reduce || calm;
  const [stands, setStands] = useState(here);
  const seen = useRef(new Animated.Value(here ? 1 : 0)).current;
  const nod = useRef(new Animated.Value(0)).current;
  const away = useRef(new Animated.Value(0)).current;
  // Seen on the first frame it is due, so it is never drawn a beat late.
  if (here && !stands) setStands(true);

  useEffect(() => {
    if (here) {
      away.setValue(0);
      Animated.timing(seen, { toValue: 1, duration: FADE_MS, useNativeDriver: true }).start();
      return;
    }
    if (!stands) return;
    const leave = still
      ? Animated.timing(seen, { toValue: 0, duration: FADE_MS, useNativeDriver: true })
      : Animated.timing(away, { toValue: 1, duration: AWAY.ms, easing: Easing.linear, useNativeDriver: true });
    leave.start(({ finished }) => {
      if (!finished) return;
      setStands(false);
      seen.setValue(0);
    });
    return () => leave.stop();
  }, [here, stands, still, seen, away]);

  useEffect(() => {
    if (!here || !lively || still) return;
    const run = Animated.sequence(
      Array.from({ length: NODS.times }, (_, i) =>
        Animated.sequence([
          Animated.delay(i === 0 ? NODS.first : NODS.every),
          Animated.timing(nod, { toValue: 0, duration: 0, useNativeDriver: true }),
          Animated.timing(nod, { toValue: 1, duration: NOD.ms, easing: Easing.linear, useNativeDriver: true }),
        ]),
      ),
    );
    run.start();
    return () => {
      run.stop();
      nod.setValue(0);
    };
  }, [here, lively, still, nod]);

  if (!stands) return null;
  if (here || still) {
    const box = placed(GARDEN_MAIL_LAID.box);
    return (
      <Animated.View {...UNSEEN} style={[box, { opacity: seen, transformOrigin: [box.width / 2, box.height, 0], transform: moveOf(NOD, nod, box.height) }]} testID="garden-mail">
        <Lit source={GARDEN_PICTURE_FILES[GARDEN_MAIL_LAID.picture]} style={{ ...box, left: 0, top: 0 }} light={light} />
      </Animated.View>
    );
  }
  const tall = placed(GARDEN_MAIL_LAID.box).height;
  const along = (to: number): Animated.AnimatedInterpolation<number> => away.interpolate({ inputRange: STEPS, outputRange: STEPS.map((p) => gone(p) * to) });
  const transform = [{ translateX: along(-AWAY.left * tall) }, { translateY: along(-AWAY.up * tall) }, { scale: away.interpolate({ inputRange: [0, 1], outputRange: [1, AWAY.small] }) }];
  const fading = away.interpolate({ inputRange: [0, 0.88, 1], outputRange: [1, 1, 0] });
  return (
    <View {...UNSEEN} testID="garden-mail-away">
      {GARDEN_MAIL_FLYING.map(({ picture, box }, i) => {
        const at = placed(box);
        return (
          <Animated.View key={picture} style={[at, { transform, opacity: Animated.multiply(fading, away.interpolate({ inputRange: beatRange, outputRange: beatOf(i as 0 | 1) })) }]}>
            <Lit source={GARDEN_PICTURE_FILES[picture]} style={{ ...at, left: 0, top: 0 }} light={light} />
          </Animated.View>
        );
      })}
    </View>
  );
}
