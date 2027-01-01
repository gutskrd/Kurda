import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { STAMP_NIGHT_GLOW, STAMP_NIGHT_REACH, STAMP_SHELF_GLOW, stampBox, type StampLook } from '@kurda/shared';
import stampPaper from '../../assets/stamps/stamp-paper.webp';
import stampLight from '../../assets/stamps/stamp-light.webp';
import stampHalo from '../../assets/stamps/stamp-halo.webp';
import smallPaper from '../../assets/stamps/small-paper.webp';
import smallLight from '../../assets/stamps/small-light.webp';
import smallHalo from '../../assets/stamps/small-halo.webp';

/** The pictures of a kind of stamp (mobile/scripts/generate-stamps.ts), and how strong its light is in them by day. */
const KINDS = {
  stamp: { paper: stampPaper, light: stampLight, halo: stampHalo, strength: 1 },
  small: { paper: smallPaper, light: smallLight, halo: smallHalo, strength: STAMP_SHELF_GLOW },
} satisfies Record<string, { paper: ImageSourcePropType; light: ImageSourcePropType; halo: ImageSourcePropType; strength: number }>;

/** How much of the light in the picture a stamp shows: all of it where the picture was made for its kind. */
const shown = ({ strength, reach }: Pick<StampLook, 'reach' | 'strength'>, made: number): number => Math.min(1, strength / (reach === STAMP_NIGHT_REACH ? made * STAMP_NIGHT_GLOW : made));

/**
 * A stamp's blank perforated paper, and the light round it where it has one, reaching past the stamp on every side. The
 * same pictures serve every stamp in its own colours, so a ring of them keeps one and paints none.
 */
export function StampPaper({
  kind = 'stamp',
  width,
  height,
  paper,
  light,
}: {
  kind?: keyof typeof KINDS;
  width: number;
  height: number;
  paper: string;
  light?: Pick<StampLook, 'glow' | 'reach' | 'strength'>;
}): React.JSX.Element {
  const pictures = KINDS[kind];
  const box = light ? stampBox(width, height, light.strength, light.reach) : null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" testID="stamp-paper">
      {light && box ? (
        <Image
          source={light.reach === STAMP_NIGHT_REACH ? pictures.halo : pictures.light}
          style={[styles.picture, { left: -box.inset, top: -box.inset, width: box.width, height: box.height, tintColor: light.glow, opacity: shown(light, pictures.strength) }]}
          resizeMode="stretch"
          fadeDuration={0}
        />
      ) : null}
      <Image source={pictures.paper} style={[styles.picture, { left: 0, top: 0, width, height, tintColor: paper }]} resizeMode="stretch" fadeDuration={0} />
    </View>
  );
}

const styles = StyleSheet.create({ picture: { position: 'absolute' } });
