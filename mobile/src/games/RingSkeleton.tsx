import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { stampShapeFor, stampSvg } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';
import { useStampSize } from './GameStamp';
import { StampRing, type RingItem } from './StampRing';

/**
 * The games' ring while their list is on its way: the same drum, stamps and row of covers as the real one
 * (StampRing.tsx), each stamp blank paper with a grey cover and two grey lines, so nothing moves when the games
 * arrive. It is a picture only: it takes no touches, and a screen reader hears that the games are loading.
 */

/** As many blank stamps as a usual list, so the drum has the real one's curve and neighbours. */
const BLANKS = 6;
const ITEMS: RingItem[] = Array.from({ length: BLANKS }, (_, i) => ({ key: `blank-${i}`, name: '' }));
/** The skeletons' own wait (theme/Skeleton.tsx), so a list that comes at once shows no paper either. */
const REVEAL_AFTER_MS = 120;
const still = (): void => undefined;

export function RingSkeleton({
  width,
  stageWidth,
  rtl,
  onShown,
  children,
}: {
  width: number;
  stageWidth: number;
  rtl: boolean;
  /** Told once the skeleton has been seen, so the ring that replaces it can arrive gently. */
  onShown?: () => void;
  /** Placeholders for what stands under the ring, as on the real one. */
  children?: ReactNode;
}): React.JSX.Element {
  const { t } = useI18n();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => {
      setShown(true);
      onShown?.();
    }, REVEAL_AFTER_MS);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told once, when it first shows
  }, []);
  return (
    <View accessible accessibilityLabel={t('common.loading')} testID="game-ring-loading" style={{ opacity: shown ? 1 : 0 }}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <StampRing
          items={ITEMS}
          front={0}
          onFront={still}
          width={width}
          stageWidth={stageWidth}
          rtl={rtl}
          label=""
          face={() => <BlankStamp width={width} />}
          back={() => null}
          thumb={() => <Skeleton width={28} height={28} radius={radii.sm} />}
          tint={() => 'transparent'}
          moving={false}
        >
          {children}
        </StampRing>
      </View>
    </View>
  );
}

/** A stamp with nothing printed yet: its perforated paper in the skeletons' grey, a cover and two lines a step above. */
function BlankStamp({ width }: { width: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { height, pad, art } = useStampSize(width, true);
  const paper = useMemo(
    () => stampSvg({ width, height, paper: colors.controlTrack, glow: 'none', strength: 0, ...stampShapeFor(width) }),
    [width, height, colors.controlTrack],
  );
  return (
    <View style={{ width, height }}>
      <SvgXml xml={paper} width={width} height={height} style={StyleSheet.absoluteFill} />
      <View style={[styles.face, { paddingTop: pad, paddingHorizontal: pad }]}>
        <Skeleton width={art} height={art} radius={Math.round(art * 0.22)} raised />
        <View style={styles.words}>
          <Skeleton width={Math.round(width * 0.5)} height={18} raised />
          <Skeleton width={Math.round(width * 0.32)} height={12} raised />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  face: { flex: 1, alignItems: 'center' },
  // Where the name and its meaning stand on a printed stamp (GameStamp.tsx).
  words: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 10, paddingBottom: 6 },
});
