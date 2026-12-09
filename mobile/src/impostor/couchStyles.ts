import { StyleSheet } from 'react-native';
import { radii, spacing, typography } from '../theme/tokens';
import { TABLE } from './table';

/** The couch game's shared styles: its scrolling page, its small print, and the card a word is printed on. */
export const couchStyles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  blurb: { fontSize: typography.sizes.text, textAlign: 'center', lineHeight: 23 },
  form: { gap: spacing.md },
  note: { fontSize: typography.sizes.text, lineHeight: 21 },
  center: { textAlign: 'center' },
  // The card lifts off the screen with a shadow round its own shape.
  cardShadow: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 320,
    borderRadius: radii.xl,
    shadowColor: TABLE.nightDeep,
    shadowOpacity: 0.34,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  cardLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.8, textTransform: 'uppercase' },
  cardWord: { fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  cardMeaning: { fontSize: typography.sizes.text, textAlign: 'center' },
});
