import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { PHOTO_EDGE, photoRatio, type PaperPhoto } from '@kurda/shared';
import type { SlideImage } from '../composer/PostPictures';
import { useI18n } from '../i18n/I18nContext';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { Picture } from '../theme/Picture';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';

/** A print's card is white whatever the theme. */
export const PRINT_WHITE = '#FFFFFF';

/** Under this many points wide its small copy is enough. */
const SMALL = 180;

/** The print's own box on a sheet drawn at `scale`, before it leans. */
export function printBox({ x, y, size }: Pick<PaperPhoto, 'x' | 'y' | 'size'>, image: Pick<SlideImage, 'width' | 'height'>, scale: number): { left: number; top: number; width: number; height: number; edge: number } {
  const width = size * scale;
  const edge = width * PHOTO_EDGE;
  const height = (width - 2 * edge) / photoRatio(image) + 2 * edge;
  return { left: x * scale - width / 2, top: y * scale - height / 2, width, height, edge };
}

/** A photo laid on a sheet as a print: white all round, leaning as it was laid, and under everything drawn there. */
export const PaperPrint = memo(function PaperPrint({
  photo,
  image,
  scale,
  place,
  waits = false,
  onPress,
}: {
  photo: PaperPhoto;
  /** Undefined while the reader has no copy of it. */
  image: SlideImage | undefined;
  scale: number;
  /** Which picture it is, said where nobody described it. */
  place: string;
  /** It is on its way or being checked, so there is nothing to see of it yet. */
  waits?: boolean;
  /** Where a tap shows it large. */
  onPress?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { edge, ...box } = printBox(photo, image ?? { width: null, height: null }, scale);
  const url = image && image.state !== 'removed' ? image.url : null;
  const label = url ? image?.alt?.trim() || place : `${place}: ${t(waits ? 'picture.held.chip' : 'picture.removedSlide')}`;
  const ground = { backgroundColor: colors.controlTrack };
  const photograph = url ? (
    <Picture uri={url} small={image?.small} tile={box.width < SMALL} fade accessible={false} style={styles.fill} />
  ) : (
    <Icon name={waits ? 'clock' : 'block'} size={Math.max(12, box.width * 0.16)} color={colors.textSecondary} />
  );
  return (
    <View style={[styles.print, box, { padding: edge, backgroundColor: PRINT_WHITE, transform: [{ rotate: `${photo.turn}deg` }] }]} testID="paper-print">
      {url && onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={t('pictures.openFull')}
          reach="none"
          style={({ pressed }) => [styles.photo, ground, pressed && heldDim]}
        >
          {photograph}
        </Pressable>
      ) : (
        <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.photo, ground]}>
          {photograph}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  print: { position: 'absolute', borderRadius: radii.xs / 2, shadowColor: '#000000', shadowOpacity: 0.16, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  photo: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fill: { width: '100%', height: '100%' },
});
