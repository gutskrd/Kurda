import { StyleSheet } from 'react-native';
import { layout, spacing, typography } from '../theme/tokens';

/** The gift picker's shared styles: the padding of its steps, its lines of small print, its foot and its prices. */
export const pickerStyles = StyleSheet.create({
  body: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.sm },
  note: { fontSize: typography.sizes.text, lineHeight: 21 },
  center: { textAlign: 'center' },
  footer: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.sm },
  priceRow: { alignItems: 'center', gap: 4 },
  price: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
});
