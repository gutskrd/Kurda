import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { RojItem } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { Avatar } from '../profile/Avatar';
import { useTheme } from '../theme/ThemeProvider';

/**
 * Someone's face while they share their day: one clean line round it, green while there is something new to see and grey
 * once it is seen. A small dot says who is here now, the same as in the chats.
 */

export interface Ring {
  /** something in it is new to the reader */
  fresh: boolean;
  /** how much of the line is drawn, 0 to 1, while a day is on its way up; the whole of it otherwise */
  part?: number;
}

/** How a day's ring stands, or none without a day. */
export const ringOf = (items: readonly RojItem[]): Ring | null => (items.length > 0 ? { fresh: items.some((i) => !i.seen) } : null);

/** The line's width for a face `face` across, which is also the air between them. */
const line = (face: number): number => Math.min(3, Math.max(2, face * 0.045));
/** How far the ring reaches past the face on every side. */
export const ringRoom = (face: number): number => Math.ceil(line(face) * 2);

/** The ring round a face `face` across, in a square that reaches `ringRoom` past it. */
export function DayRing({ face, ring }: { face: number; ring: Ring }): React.JSX.Element {
  const { colors } = useTheme();
  const side = face + ringRoom(face) * 2;
  // Seen, the line steps back.
  const width = ring.fresh ? line(face) : 1.5;
  const r = side / 2 - line(face) / 2;
  const round = 2 * Math.PI * r;
  const part = ring.part === undefined ? 1 : Math.max(0.03, Math.min(1, ring.part));
  const at = { cx: side / 2, cy: side / 2, r, fill: 'none', strokeWidth: width };
  return (
    <Svg width={side} height={side} pointerEvents="none" {...decorative()}>
      {/* The page's own colour under it, so the line stands clear of the face on a painted page and a photo too. */}
      <Circle cx={side / 2} cy={side / 2} r={r} fill={colors.background} />
      {part < 1 ? <Circle {...at} stroke={colors.locked} /> : null}
      <Circle
        {...at}
        stroke={ring.fresh ? colors.accent : colors.lockedMark}
        {...(part < 1 ? { strokeDasharray: [round * part, round], strokeLinecap: 'round' as const, transform: `rotate(-90 ${side / 2} ${side / 2})` } : null)}
        testID="day-ring"
      />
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
  const room = ringRoom(size);
  const side = size + room * 2;
  const dot = Math.max(12, Math.round(size * 0.24));
  return (
    <View style={[styles.box, { width: side, height: side }]}>
      {ring ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" testID={ring.fresh ? 'day-new' : 'day-seen'}>
          <DayRing face={size} ring={ring} />
        </View>
      ) : null}
      <Avatar name={name} size={size} photoUrl={photoUrl} />
      {here ? (
        <View testID="here-now" style={[styles.here, { width: dot, height: dot, borderRadius: dot / 2, right: room, bottom: room, backgroundColor: colors.accent, borderColor: colors.background }]} />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
  here: { position: 'absolute', borderWidth: 2 },
});
