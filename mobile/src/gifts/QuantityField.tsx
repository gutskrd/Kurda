import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { typedGiftQuantity } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, typography } from '../theme/tokens';

/**
 * How many of the gift each recipient gets: a step down, a number to type and a step up in one pill, each step named
 * for what it does since "−" and "+" read aloud say nothing. The field takes digits alone from a number pad, selects
 * what it holds when tapped so a new number replaces it, and turns anything over the most into the most (`over`);
 * empty or nought is no number yet, which holds the send, and becomes one when the field is left. A step is said.
 */
export function QuantityField({
  value,
  max,
  onChange,
}: {
  /** null while what is typed is empty or nought */
  value: number | null;
  max: number;
  onChange: (next: number | null, over: boolean) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  // What the field holds while it is typed in, shown only while it still says the count.
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const typed = draft === null ? undefined : typedGiftQuantity(draft, max).value;
  const text = draft !== null && typed === value ? draft : value === null ? '' : formatNumber(value, locale);
  const step = (by: 1 | -1): void => {
    const next = (value ?? 0) + by;
    haptic('select');
    setDraft(null);
    onChange(next, false);
    AccessibilityInfo.announceForAccessibility?.(t('gift.quantity.count', { count: formatNumber(next, locale) }));
  };
  return (
    <View style={[styles.stepper, { backgroundColor: colors.controlTrack }]} testID="gift-quantity">
      <StepButton glyph="−" label={t('gift.quantity.fewer')} disabled={value === null || value <= 1} onPress={() => step(-1)} />
      <TextInput
        value={text}
        onChangeText={(next) => {
          const read = typedGiftQuantity(next, max);
          setDraft(read.capped ? null : read.digits);
          onChange(read.value, read.capped);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setDraft(null);
          if (value === null) onChange(1, false);
        }}
        keyboardType="number-pad"
        inputMode="numeric"
        returnKeyType="done"
        selectTextOnFocus
        accessibilityLabel={t('gift.quantity.label')}
        aria-invalid={value === null}
        style={[
          styles.count,
          {
            color: colors.textPrimary,
            backgroundColor: colors.background,
            // the field's edge says where typing goes, and that an empty one still wants a number
            borderColor: focused ? colors.primary : value === null ? colors.textSecondary : colors.clayBorder,
          },
        ]}
        testID="gift-quantity-input"
      />
      <StepButton glyph="+" label={t('gift.quantity.more')} disabled={value !== null && value >= max} onPress={() => step(1)} />
    </View>
  );
}

function StepButton({ glyph, label, disabled, onPress }: { glyph: string; label: string; disabled: boolean; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      // Aria-* as well as the state object: react-native-web reads only these.
      accessibilityState={{ disabled }}
      aria-disabled={disabled}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.stepButton, { opacity: disabled ? 0.45 : pressed ? pressedDim : 1 }]}
    >
      <Text style={[styles.stepGlyph, { color: colors.textPrimary }]}>{glyph}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: 'row', alignItems: 'center', paddingVertical: 2, borderRadius: radii.pill },
  stepButton: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  stepGlyph: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // Wide enough for three figures and a fingertip, so the pill keeps its size from one to the most a send can hold.
  count: {
    width: 64,
    minHeight: MIN_TOUCH_TARGET,
    paddingVertical: 0,
    paddingHorizontal: 0,
    borderWidth: 1,
    borderRadius: radii.sm,
    textAlign: 'center',
    fontSize: typography.sizes.text,
    fontWeight: typography.weights.semibold,
    fontVariant: ['tabular-nums'],
  },
});
