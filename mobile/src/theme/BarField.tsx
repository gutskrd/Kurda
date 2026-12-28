import { useContext, useState, type ReactNode, type Ref } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { ARABIC, ArabicScript, Text, TextInput } from './Text';
import { WordRuler } from './WordRuler';
import { BAR_FIELD } from './KeyboardFollow';
import { useTheme } from './ThemeProvider';
import { spacing, typography } from './tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useFontScale } from '../a11y/useFontScale';
import { useDirection } from '../reports/direction';

/**
 * The field of a bar at a page's foot, where a message or a comment is written: one line that grows upward. What it says
 * while empty stays on that line however large the reader's letters are, and the buttons beside it stand level with it.
 */

/** A line and the padding over and under it: 44 together, as every field is. */
const LINE = 22;
const PAD = 11;
/** How tall it grows at the usual size of letters, and how many lines it shows at least at a larger one. */
const TALLEST = 120;
const LEAST_LINES = 3;
/** What the space at the two sides of the words takes from its width, and a point for how a field rounds. */
const SIDES = spacing.md + spacing.sm + 1;
/** How small what the empty field says may get before it is cut: a part of its own size, and of the usual size of letters. */
const SMALLEST = 0.7;
const SMALLEST_USUAL = 0.9;

/** The height of the field on one line at the reader's size of letters, and the tallest it grows. */
function useBarLine(): { one: number; tallest: number; scale: number } {
  const scale = useFontScale({ max: Infinity });
  const line = LINE * (useContext(ArabicScript) ? ARABIC.leading : 1) * scale;
  return { scale, one: Math.max(MIN_TOUCH_TARGET, line + PAD * 2), tallest: Math.max(TALLEST, line * LEAST_LINES + PAD * 2) };
}

/** Buttons beside the field, level with its last line. */
export function BarSlot({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const { one } = useBarLine();
  const dir = useDirection();
  return <View style={[styles.slot, { minHeight: one, flexDirection: dir.row }, style]}>{children}</View>;
}

export function BarField({
  hint,
  ref,
  ...field
}: Omit<TextInputProps, 'style' | 'placeholder' | 'placeholderTextColor' | 'multiline' | 'nativeID'> & {
  /** What the empty field says. */
  hint: string;
  value: string;
  /** The text field itself, to bring the keyboard up. */
  ref?: Ref<TextInput>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { one, tallest, scale } = useBarLine();
  const [room, setRoom] = useState(0);
  const [measured, setMeasured] = useState<{ hint: string; width: number } | null>(null);
  const empty = field.value === '';
  // A field breaks a long hint into lines and grows with them, so one too wide for a line is written over the field instead.
  const over = empty && room > 0 && measured?.hint === hint && measured.width > room;
  const sides = dir.rtl ? styles.fromRight : styles.fromLeft;
  return (
    <View style={styles.box} onLayout={(e) => setRoom(e.nativeEvent.layout.width - SIDES)}>
      <TextInput
        accessibilityLabel={hint}
        {...field}
        ref={ref}
        style={[styles.words, sides, { maxHeight: tallest }, dir.free, { color: colors.textPrimary }]}
        placeholder={over ? undefined : hint}
        placeholderTextColor={colors.textSecondary}
        multiline
        // A browser draws an empty multi-line field two lines tall; a phone draws one, and is left to it.
        {...(Platform.OS === 'web' ? { rows: 1 } : null)}
        nativeID={BAR_FIELD}
      />
      {empty ? <WordRuler words={[hint]} style={styles.hint} onWidths={([width = 0]) => setMeasured({ hint, width })} /> : null}
      {over ? (
        <View style={[styles.over, sides, { height: one }]} pointerEvents="none" aria-hidden>
          <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={Math.min(SMALLEST, SMALLEST_USUAL / scale)}>
            {hint}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { alignItems: 'center' },
  box: { flex: 1 },
  // The words start clear of the pill's round end; the other side ends at the buttons.
  fromLeft: { paddingLeft: spacing.md, paddingRight: spacing.sm },
  fromRight: { paddingRight: spacing.md, paddingLeft: spacing.sm },
  words: { minHeight: MIN_TOUCH_TARGET, paddingTop: PAD, paddingBottom: PAD, fontSize: typography.sizes.text, lineHeight: LINE, textAlignVertical: 'center' },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0, justifyContent: 'center' },
  hint: { fontSize: typography.sizes.text, lineHeight: LINE },
});
