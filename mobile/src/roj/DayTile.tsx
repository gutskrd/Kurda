import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ROJ_H, ROJ_W, type RojItem } from '@kurda/shared';
import { Avatar } from '../profile/Avatar';
import { Picture } from '../theme/Picture';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';
import { DayRing } from './RojFace';
import { RojStill } from './RojPicture';

/**
 * One person in the row at the top of Home, as a small card. Whoever shared their day shows it: the picture itself with
 * their face in its corner, in a green frame while there is something new and without one once it is seen. Whoever did not
 * is their face alone on a quiet card.
 */

export const TILE_W = 84;
export const TILE_H = 112;
/** The frame's line and the air inside it. */
const LINE = 2.5;
const AIR = 2.5;
const EDGE = LINE + AIR;
const INNER = TILE_W - EDGE * 2;
/** The face over a day, and the one that stands alone. */
const FACE = 26;
const ALONE = 54;
/** A day is taller than its card: the card looks at a little above its middle. */
const LIFT = Math.round(((INNER / ROJ_W) * ROJ_H - (TILE_H - EDGE * 2)) * 0.45);

export const DayTile = memo(function DayTile({
  photoUrl,
  day = null,
  sending = null,
  owner,
  here = false,
}: {
  photoUrl?: string | null;
  /** What the card shows of their day, and whether any of it is new to the reader. */
  day?: { item: RojItem; fresh: boolean } | null;
  /** A day of the reader's own on its way up: its photo, and how much of it is there. */
  sending?: { uri: string | null; part: number } | null;
  /** Whose garden a card shows. */
  owner?: string;
  /** they are in the app now */
  here?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const shown = day !== null || !!sending?.uri;
  return (
    <View style={[styles.tile, day?.fresh ? { borderColor: colors.accent } : styles.unframed]} testID={day ? (day.fresh ? 'day-new' : 'day-seen') : undefined}>
      <View style={[styles.inside, { backgroundColor: colors.controlTrack }]}>
        {sending?.uri ? <Picture uri={sending.uri} style={StyleSheet.absoluteFill} /> : null}
        {day && !sending ? (
          <View style={styles.still}>
            {/* A word's card is left for whoever opens it. */}
            <RojStill item={{ ...day.item, layers: { ...day.item.layers, word: null } }} width={INNER} owner={owner} one />
          </View>
        ) : null}
        {shown ? null : <Avatar name="" size={ALONE} photoUrl={photoUrl} />}
        {sending ? (
          <View style={[StyleSheet.absoluteFill, styles.going]}>
            <DayRing face={ALONE - 16} ring={{ fresh: true, part: sending.part }} />
          </View>
        ) : null}
      </View>
      {shown ? (
        <View style={[styles.face, { borderColor: colors.background, backgroundColor: colors.background }]}>
          <Avatar name="" size={FACE} photoUrl={photoUrl} />
        </View>
      ) : null}
      {here ? <View testID="here-now" style={[styles.here, shown ? styles.hereDay : styles.hereAlone, { backgroundColor: colors.accent, borderColor: shown ? colors.background : colors.controlTrack }]} /> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  tile: { width: TILE_W, height: TILE_H, borderRadius: radii.lg, borderWidth: LINE, padding: AIR },
  unframed: { borderColor: 'transparent' },
  inside: { flex: 1, borderRadius: radii.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  still: { position: 'absolute', left: 0, top: -LIFT },
  going: { alignItems: 'center', justifyContent: 'center' },
  face: { position: 'absolute', left: EDGE, bottom: EDGE, borderWidth: 2, borderRadius: radii.pill },
  here: { position: 'absolute', width: 14, height: 14, borderRadius: radii.pill, borderWidth: 2 },
  hereDay: { left: EDGE + FACE - 8, bottom: EDGE },
  hereAlone: { right: (TILE_W - ALONE) / 2 - LINE, bottom: (TILE_H - ALONE) / 2 - LINE },
});
