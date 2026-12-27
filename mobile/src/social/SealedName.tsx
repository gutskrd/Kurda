import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { PremiumSeal } from '../profile/cosmetic-parts';
import { useDirection } from '../reports/direction';
import { spacing } from '../theme/tokens';

/**
 * A person's name as their posts and comments carry it, with the Hevalo+ seal right after it for a member. The line cuts
 * a long name (which must be able to shrink) and never the seal; anyone else's name is laid out as if this weren't here.
 */
export function SealedName({ member, size = 16, style, children }: { member?: boolean; size?: number; style?: StyleProp<ViewStyle>; children: ReactNode }): React.JSX.Element {
  const dir = useDirection();
  if (!member) return <>{children}</>;
  return (
    <View style={[styles.line, { flexDirection: dir.row }, style]}>
      {children}
      <PremiumSeal size={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexShrink: 1, alignItems: 'center', gap: spacing.xs },
});
