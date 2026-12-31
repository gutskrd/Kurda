import type { TextStyle, ViewStyle } from 'react-native';
import { useFontScale } from '../a11y/useFontScale';
import { useDirection } from '../reports/direction';
import { usePageWidth } from '../theme/pageWidth';
import { layout, spacing } from '../theme/tokens';
import { lettersWidth } from '../theme/wordWidth';

/** The letters a field shows at once, enough for most Kurdish words. */
const FIELD_LETTERS = 8;
/** A button's own room round its words. */
const BUTTON_PAD = spacing.lg * 2;

/**
 * Whether a field still holds a word beside the longest of these buttons. Every button that takes the place is given,
 * so the row does not change its shape while somebody writes.
 */
export function entryBeside(buttons: readonly string[], fontScale: number, rowWidth: number): boolean {
  const button = lettersWidth(Math.max(0, ...buttons.map((label) => [...label].length)), fontScale) + BUTTON_PAD;
  return lettersWidth(FIELD_LETTERS, fontScale) + spacing.md * 2 + spacing.sm + button <= rowWidth;
}

/** A game's word field with its button beside it, or under it where the button's words would squeeze the field (a long language, large letters). */
export function useEntryRow(buttons: readonly string[]): { row: ViewStyle; field: TextStyle } {
  // The phone's own size: a button's words are never capped.
  const fontScale = useFontScale({ max: Infinity });
  const width = usePageWidth();
  const dir = useDirection();
  if (!entryBeside(buttons, fontScale, width - layout.gutter * 2)) return { row: { gap: spacing.sm }, field: {} };
  // minWidth: a text field will not shrink below its own idea of a width, and would push the button off the screen.
  return { row: { flexDirection: dir.row, alignItems: 'center', gap: spacing.sm }, field: { flex: 1, minWidth: 0 } };
}
