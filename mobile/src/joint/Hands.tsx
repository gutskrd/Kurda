import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { JOINT_LIVE_MS, type JointPerson } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import type { SheetAt } from '../draw/DrawSheet';
import { PRINT_WHITE } from '../letters/PaperPrint';
import { Avatar } from '../profile/Avatar';
import { shownName } from '../social/format';
import { useHandOf, type Together } from './together';

/**
 * Each friend's face on the page where their hand is, as a pin whose point is at the very spot. It glides from one place
 * heard of to the next, stays at the stage's edge while they work on a part of the page that is not in sight, fades when
 * their hand rests, and soon leaves what was drawn there in full sight.
 */

const FACE = 28;
const RIM = 2.5;
const PIN = FACE + 2 * RIM;
/** How far a pin stays from the stage's edge. */
const EDGE = 4;
/** How well a hand that has done nothing for so long is still seen. */
const FADES: readonly (readonly [ms: number, seen: number])[] = [[4_000, 0.5], [9_000, 0]];

export function Hands({ here, people, page, at }: { here: Together; people: readonly JointPerson[]; page: string; at: SheetAt }): React.JSX.Element {
  return (
    <View {...decorative()} pointerEvents="none" style={StyleSheet.absoluteFill}>
      {people.map((person) => (
        <HandOf key={person.id} here={here} person={person} page={page} at={at} />
      ))}
    </View>
  );
}

function HandOf({ here, person, page, at }: { here: Together; person: JointPerson; page: string; at: SheetAt }): React.JSX.Element | null {
  const hand = useHandOf(here, person.id);
  const spot = hand?.page === page ? hand.at : null;
  return spot ? <Pin person={person} spot={spot} since={hand!.since} at={at} /> : null;
}

function Pin({ person, spot: [toX, toY], since, at }: { person: JointPerson; spot: readonly [number, number]; since: number; at: SheetAt }): React.JSX.Element {
  const reduce = useReducedMotion();
  const x = useSharedValue(toX);
  const y = useSharedValue(toY);
  const seen = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current || reduce) {
      first.current = false;
      x.set(toX);
      y.set(toY);
      return;
    }
    const glide = { duration: JOINT_LIVE_MS * 1.25, easing: Easing.linear };
    x.set(withTiming(toX, glide));
    y.set(withTiming(toY, glide));
  }, [toX, toY, reduce, x, y]);
  useEffect(() => {
    const fade = (to: number): void => seen.set(withTiming(to, { duration: reduce ? 0 : 400 }));
    fade(1);
    const later = FADES.map(([ms, to]) => setTimeout(() => fade(to), ms));
    return () => later.forEach(clearTimeout);
  }, [since, reduce, seen]);

  const { scale, view, stage } = at;
  const stands = useAnimatedStyle(() => {
    const { zoom, x: left, y: top } = view.get();
    const [px, py] = [left + x.get() * scale * zoom, top + y.get() * scale * zoom];
    // The pin stands up and to the right of the spot, or to the other side where there is no room.
    const [before, under] = [px + PIN + EDGE > stage.width, py - PIN - EDGE < 0];
    const [ax, ay] = [before ? px - PIN : px, under ? py : py - PIN];
    return {
      opacity: seen.get(),
      transform: [{ translateX: Math.max(EDGE, Math.min(stage.width - PIN - EDGE, ax)) }, { translateY: Math.max(EDGE, Math.min(stage.height - PIN - EDGE, ay)) }],
      borderBottomLeftRadius: !before && !under ? 3 : PIN,
      borderBottomRightRadius: before && !under ? 3 : PIN,
      borderTopLeftRadius: !before && under ? 3 : PIN,
      borderTopRightRadius: before && under ? 3 : PIN,
    };
  });
  return (
    <Moving.View style={[styles.pin, stands]} testID={`joint-hand-${person.username}`}>
      <Avatar name={shownName(person)} size={FACE} photoUrl={person.avatarUrl} />
    </Moving.View>
  );
}

const styles = StyleSheet.create({
  pin: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: PIN,
    height: PIN,
    padding: RIM,
    backgroundColor: PRINT_WHITE,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
});
