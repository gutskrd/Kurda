import { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { characterSvg, visitorAlbumPictureOf, type CharacterId, type GardenVisitorKey } from '@kurda/shared';
import { useDirection } from '../reports/direction';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

/** How wide a keeper's face is beside their words, and an animal, seen whole, inside its round. */
const FACE = 48;
const ANIMAL = 38;

/** A keeper's face in its round, seen and never read; `rests` shuts its eyes and `glad` laughs them. */
export function KeeperFace({ who, rests = false, glad = false }: { who: CharacterId; rests?: boolean; glad?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const eyes = glad ? 'happy' : rests ? 'closed' : 'open';
  const xml = useMemo(() => characterSvg(who, { crop: 'head', width: FACE, idPrefix: `garden-keeper-${who}`, title: '', eyes }), [who, eyes]);
  return (
    <View style={[styles.face, { backgroundColor: colors.surfaceRaised }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={xml} width={FACE} height={FACE} />
    </View>
  );
}

/** An animal of the garden in the same round, where it speaks for itself. */
export function AnimalFace({ who }: { who: GardenVisitorKey }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.face, styles.round, { backgroundColor: colors.surfaceRaised }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={GARDEN_PICTURE_FILES[visitorAlbumPictureOf(who)]} style={styles.animal} resizeMode="contain" accessibilityIgnoresInvertColors />
    </View>
  );
}

/**
 * Whoever keeps a place below the garden, their face beside what they say, as on the website (web/src/garden/Keeper.tsx):
 * Xezo the shed, Hamo the shop, Hevalo the goals; or the `animal` that asks for something itself.
 */
export function Keeper({ who, animal, children }: { who: CharacterId; animal?: GardenVisitorKey; children: React.ReactNode }): React.JSX.Element {
  const dir = useDirection();
  return (
    <View style={[styles.keeper, { flexDirection: dir.row }]} testID={`garden-keeper-${animal ?? who}`}>
      {animal ? <AnimalFace who={animal} /> : <KeeperFace who={who} />}
      <View style={styles.says}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  keeper: { alignItems: 'center', gap: spacing.ms },
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, overflow: 'hidden' },
  round: { alignItems: 'center', justifyContent: 'center' },
  animal: { width: ANIMAL, height: ANIMAL },
  says: { flex: 1, gap: spacing.xs },
});
