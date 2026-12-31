import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { pressedDim } from '../theme/motion';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';

export interface RoadOption<T> {
  value: T;
  label: string;
  note?: string;
  /** Drawn before the words. */
  lead?: ReactNode;
}

/**
 * One choice on the road, as the website asks it (web road/RoadChoices.tsx): a rounded list of rows parted by
 * hairlines, the chosen one on a faint ground of the ink with a check, or, in the edit sheet, wrapping chips. Screen
 * readers hear a radio group named by `legend`. A new choice is felt; the one already chosen is not.
 */
export function RoadChoices<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  chips = false,
  testID,
}: {
  legend: string;
  options: readonly RoadOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  chips?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const choose = (v: T): void => {
    if (v !== value) haptic('select');
    onChange(v);
  };

  if (chips) {
    return (
      <View style={styles.chipsBlock} testID={testID}>
        <Text style={[styles.legend, dir.text, { color: colors.textPrimary }]}>{legend}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={legend} style={[styles.chips, { flexDirection: dir.row }]}>
          <ReachGroup gap={spacing.sm} rowGap={spacing.sm}>
            {options.map((o) => {
              const on = o.value === value;
              return (
                <Pressable
                  key={String(o.value)}
                  onPress={() => choose(o.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={o.label}
                  reach="open"
                  style={({ pressed }) => [
                    styles.chip,
                    { backgroundColor: on ? colors.chosenFill : colors.controlTrack, borderColor: on ? colors.chosenEdge : 'transparent', opacity: pressed ? pressedDim : 1 },
                  ]}
                  testID={testID ? `${testID}-${o.value}` : undefined}
                >
                  <Text style={[styles.chipText, { color: on ? colors.chosenInk : colors.textPrimary }]}>{o.label}</Text>
                </Pressable>
              );
            })}
          </ReachGroup>
        </View>
      </View>
    );
  }

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={legend} style={[styles.list, { backgroundColor: colors.surface }]} testID={testID}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => choose(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.note ? `${o.label}, ${o.note}` : o.label}
            style={({ pressed }) => [styles.row, { flexDirection: dir.row, backgroundColor: on ? colors.chosenFill : 'transparent', opacity: pressed ? pressedDim : 1 }]}
            testID={testID ? `${testID}-${o.value}` : undefined}
          >
            {i > 0 && <View style={[styles.hairline, { backgroundColor: colors.separator }]} />}
            {o.lead}
            <View style={styles.words}>
              <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{o.label}</Text>
              {o.note ? <Text style={[styles.note, dir.free, !dir.rtl && styles.noteStart, { color: colors.textSecondary }]}>{o.note}</Text> : null}
            </View>
            <View style={[styles.mark, on && { backgroundColor: colors.chosenInk }]}>
              {on && <Icon name="check" size={14} color={colors.background} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: radii.lg, overflow: 'hidden' },
  row: { minHeight: 56, alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.ms, paddingHorizontal: spacing.md },
  // Inset from both edges so it never touches the rounded corners.
  hairline: { position: 'absolute', top: 0, start: spacing.md, end: spacing.md, height: StyleSheet.hairlineWidth },
  words: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  note: { fontSize: typography.sizes.text },
  // a sample in another script keeps its own direction but starts under its label
  noteStart: { textAlign: 'left' },
  mark: { width: 24, height: 24, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  chipsBlock: { gap: spacing.sm },
  legend: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  chips: { flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.md - 2, borderRadius: radii.pill, borderWidth: 1 },
  chipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
});
