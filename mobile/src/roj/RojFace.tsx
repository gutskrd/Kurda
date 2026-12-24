import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SUN_RAYS, raysUp, sunRing, type RojItem } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { Avatar } from '../profile/Avatar';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Someone's face as the sun: whoever shared their day wears the Kurdish sun's twenty-one rays round their picture, lit
 * while there is something new in it and grey once it is seen, and the rays set one by one as the day runs out. A small
 * dot says who is here now, the same as in the chats.
 */

/** The room the rays stand in, past the face on every side, and the air between them. */
export const RAY_ROOM = 9;
const AIR = 2.5;

/** The side of the square a face with its rays takes. */
export const facesSide = (face: number): number => face + RAY_ROOM * 2;

/** How many rays are up, and whether they are lit. */
export interface Ring {
  rays: number;
  fresh: boolean;
}

/** How a day's ring stands: how many rays are up, by its newest Roj, and whether any of it is new. */
export function ringOf(items: readonly RojItem[], now: number = Date.now()): Ring | null {
  const newest = items.at(-1);
  return newest ? { rays: raysUp(newest.createdAt, newest.expiresAt, now), fresh: items.some((i) => !i.seen) } : null;
}

/** The rays in a square `side` across, round a face `face` across with a little air between. */
export function Rays({ side, face, ring }: { side: number; face: number; ring: Ring }): React.JSX.Element {
  const { colors } = useTheme();
  const paths = sunRing(side, face + AIR * 2, Math.max(1, Math.min(SUN_RAYS, ring.rays)));
  return (
    <Svg width={side} height={side} pointerEvents="none" {...decorative()}>
      {paths.set ? <Path d={paths.set} fill={colors.locked} /> : null}
      <Path d={paths.up} fill={ring.fresh ? colors.sun : colors.lockedMark} testID="rays-up" />
    </Svg>
  );
}

export const RojFace = memo(function RojFace({
  name,
  photoUrl,
  size,
  ring,
  here = false,
}: {
  /** For screen readers; empty where the button round it already says whose it is. */
  name: string;
  photoUrl?: string | null;
  size: number;
  /** null for someone who shared nothing today */
  ring: Ring | null;
  /** they are in the app now */
  here?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const side = facesSide(size);
  const dot = Math.max(12, Math.round(size * 0.24));
  return (
    <View style={[styles.box, { width: side, height: side }]}>
      {ring ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Rays side={side} face={size} ring={ring} />
        </View>
      ) : null}
      <Avatar name={name} size={size} photoUrl={photoUrl} />
      {here ? (
        <View
          testID="here-now"
          style={[styles.here, { width: dot, height: dot, borderRadius: dot / 2, right: RAY_ROOM, bottom: RAY_ROOM, backgroundColor: colors.accent, borderColor: colors.background }]}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  here: { position: 'absolute', borderWidth: 2 },
});
