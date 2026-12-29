import { memo, useRef } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import type { RojMemory } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { HeldRect } from '../theme/HeldMenu';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { StillRound } from './StillRound';

/**
 * A memory in its circle: its first picture inside a thin quiet ring, as a day already seen has. The one that makes a new
 * memory is a plain circle with a plus.
 */

const LINE = 1.5;
const AIR = 3;

export const MemoryRound = memo(function MemoryRound({
  cover,
  size,
  owner,
}: {
  cover: RojMemory['cover'] | 'new';
  size: number;
  /** Whose memory it is, for a garden on its cover; without one the reader's own. */
  owner?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const inner = size - (LINE + AIR) * 2;
  const pictured = cover !== 'new' && cover !== null;
  return (
    <View style={[styles.ring, { width: size, height: size }, pictured ? { borderColor: colors.lockedMark } : styles.bare]} {...decorative()}>
      {pictured ? (
        <StillRound item={cover} size={inner} owner={owner} />
      ) : (
        <View style={[styles.empty, { width: inner, height: inner, backgroundColor: colors.controlTrack }]}>
          <Icon name={cover === 'new' ? 'plus' : 'image'} size={Math.round(size * 0.38)} color={cover === 'new' ? colors.textPrimary : colors.textSecondary} />
        </View>
      )}
    </View>
  );
});

/** A memory to tap: its circle with the name under it. Held, it says where its circle stands (`onHold`). */
export function RoundButton({
  label,
  name = label,
  cover,
  owner,
  ticked = false,
  size,
  onPress,
  onHold,
  testID,
}: {
  label: string;
  /** What stands under the circle, where the label is too long for it. */
  name?: string;
  cover: RojMemory['cover'] | 'new';
  owner?: string;
  /** What is being kept is in it already. */
  ticked?: boolean;
  size: number;
  onPress: () => void;
  onHold?: (circle: HeldRect) => void;
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const circle = useRef<View>(null);
  const hold = (): void =>
    circle.current?.measureInWindow((x, y, width, height) => {
      haptic('select');
      // Measured as it gives under the finger, it is lifted out at its own size.
      onHold?.({ x: x + (width - size) / 2, y: y + (height - size) / 2, width: size, height: size });
    });
  return (
    <PressableScale
      onPress={onPress}
      onLongPress={onHold ? hold : undefined}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={ticked ? { selected: true } : undefined}
      {...(onHold
        ? {
            accessibilityActions: [{ name: 'activate' }, { name: 'change', label: t('memories.change') }],
            onAccessibilityAction: (e: AccessibilityActionEvent) => (e.nativeEvent.actionName === 'change' ? hold() : onPress()),
          }
        : null)}
      testID={testID}
      style={[styles.button, { width: size + spacing.sm }]}
    >
      <View ref={circle} collapsable={false}>
        <MemoryRound cover={cover} size={size} owner={owner} />
        {ticked ? (
          <View style={[styles.tick, { backgroundColor: colors.accent, borderColor: colors.background }]} {...decorative()}>
            <Icon name="check" size={14} color={colors.textOnAccent} weight="bold" />
          </View>
        ) : null}
      </View>
      <Text style={[styles.name, { color: colors.textPrimary, maxWidth: size + spacing.sm }]} maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={2}>
        {name}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  ring: { borderWidth: LINE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  bare: { borderColor: 'transparent' },
  empty: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', gap: spacing.xs },
  tick: { position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: typography.sizes.text, textAlign: 'center' },
});
