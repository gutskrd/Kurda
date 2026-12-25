import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { characterSvg, type CharacterId } from '@kurda/shared';
import { useDirection } from '../reports/direction';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';

/** How wide a keeper's face is beside their words. */
const FACE = 48;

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

/**
 * Whoever keeps a place below the garden, their face beside what they say, as on the website (web/src/garden/Keeper.tsx):
 * Xezo the shed, Hamo the shop, Hevalo the goals.
 */
export function Keeper({ who, children }: { who: CharacterId; children: React.ReactNode }): React.JSX.Element {
  const dir = useDirection();
  return (
    <View style={[styles.keeper, { flexDirection: dir.row }]} testID={`garden-keeper-${who}`}>
      <KeeperFace who={who} />
      <View style={styles.says}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  keeper: { alignItems: 'center', gap: spacing.ms },
  face: { width: FACE, height: FACE, borderRadius: FACE / 2, overflow: 'hidden' },
  says: { flex: 1, gap: spacing.xs },
});
