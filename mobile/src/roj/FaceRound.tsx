import { StyleSheet, View } from 'react-native';
import { ROJ_NOW, type RojMark } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { ON_MEDIA } from '../theme/MediaGlass';
import { Picture } from '../theme/Picture';
import { Text } from '../theme/Text';

/**
 * A reaction as a round: someone's face with the emoji it stands for at its foot, or the emoji alone. It looks the same
 * where it is chosen, taken, sent and received, so the face you see is the face your friend gets. A face taken on the
 * spot carries a small camera in the emoji's place.
 */
export function FaceRound({
  mark,
  face,
  size,
  empty = false,
  ring = false,
  cross = false,
  ground = 'veil',
}: {
  mark: RojMark;
  /** The picture, or null for the emoji alone. */
  face: string | null;
  size: number;
  /** A dashed place for a face not made yet. */
  empty?: boolean;
  /** The chosen one of a row; a large face always has its ring. */
  ring?: boolean;
  /** The row is being changed, and a tap deletes this one. */
  cross?: boolean;
  /** What the emoji alone stands on: dark glass over a picture, or nothing on a page. */
  ground?: 'veil' | 'none';
}): React.JSX.Element {
  const dir = useDirection();
  const rtl = dir.row === 'row-reverse';
  const round = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={{ width: size, height: size }} {...decorative()}>
      {face ? (
        <Picture uri={face} style={[round, styles.face, size >= LARGE && styles.framed]} />
      ) : (
        <View style={[round, styles.alone, ground === 'veil' && styles.veil, empty && !ring && styles.empty]}>
          <Mark mark={mark} size={ground === 'none' ? size * 0.74 : size * 0.56} color={ON_MEDIA.ink} />
        </View>
      )}
      {ring && size < LARGE ? <View style={[styles.ring, { borderRadius: size / 2 + RING }]} /> : null}
      {face ? <FaceBadge mark={mark} size={size} /> : null}
      {cross ? (
        <View style={[styles.cross, crossPlace(size, rtl)]} testID="roj-face-cross">
          <Icon name="close" size={size * CROSS * 0.5} color={ON_MEDIA.ink} />
        </View>
      ) : null}
    </View>
  );
}

/** What a face stands for, at the foot of a round of this `size`: the emoji, or the camera of one taken on the spot. */
export function FaceBadge({ mark, size }: { mark: RojMark; size: number }): React.JSX.Element {
  const dir = useDirection();
  const end = dir.row === 'row-reverse' ? { left: -size * 0.03 } : { right: -size * 0.03 };
  const badge = Math.round(size * (size >= LARGE ? 0.34 : 0.44));
  const now = mark === ROJ_NOW;
  return (
    <View style={[styles.badge, end, { width: badge, height: badge, borderRadius: badge / 2 }, now && styles.camera]}>
      {now ? <Icon name="camera" size={badge * 0.66} color={INK} /> : <Mark mark={mark} size={badge * 0.9} color={ON_MEDIA.ink} />}
    </View>
  );
}

/** The sign itself: the emoji, or a camera for a face taken on the spot. */
function Mark({ mark, size, color }: { mark: RojMark; size: number; color: string }): React.JSX.Element {
  if (mark === ROJ_NOW) return <Icon name="camera" size={size * 0.86} color={color} />;
  return (
    <Text allowFontScaling={false} style={[styles.mark, { fontSize: size, lineHeight: size * 1.22 }]}>
      {mark}
    </Text>
  );
}

const INK = '#17242B';
const RED = '#FF3B3F';
/** The chosen one's ring, round the picture and not over it. */
const RING = 2;
/** The red round against the face it sits on. */
const CROSS = 0.46;
/** Its middle, against half the face: on the edge, a little nearer the side than the top. */
const CROSS_X = 0.68;
const CROSS_Y = 0.61;
function crossPlace(size: number, rtl: boolean): { width: number; height: number; borderRadius: number; top: number; left: number } {
  const side = size * CROSS;
  const middle = size / 2 - side / 2;
  return { width: side, height: side, borderRadius: side / 2, top: middle - (size / 2) * CROSS_Y, left: middle + (rtl ? -1 : 1) * (size / 2) * CROSS_X };
}
/** From this size a round is a picture to look at, no longer a button in a row. */
const LARGE = 100;

const styles = StyleSheet.create({
  face: { backgroundColor: INK },
  framed: { borderWidth: 4, borderColor: ON_MEDIA.ink },
  ring: { position: 'absolute', top: -RING, bottom: -RING, left: -RING, right: -RING, borderWidth: RING + 0.5, borderColor: ON_MEDIA.ink },
  alone: { alignItems: 'center', justifyContent: 'center' },
  veil: { backgroundColor: ON_MEDIA.veil },
  badge: { position: 'absolute', bottom: 0, alignItems: 'center', justifyContent: 'center' },
  empty: { borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.72)' },
  cross: { position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: RED },
  camera: { backgroundColor: ON_MEDIA.ink },
  mark: { textAlign: 'center' },
});
