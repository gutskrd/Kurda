import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from './Icon';
import { pressedDim } from './motion';
import { Pressable } from './Pressable';
import type { SheetDetent } from './sheetMotion';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { layout, radii, spacing, typography } from './tokens';

/** What a sheet is given: the same on every platform, whoever draws it (theme/BottomSheet and its iPhone twin). */
export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  /** The sheet's heading, beside the ✕. */
  title?: string;
  /** No heading and no ✕, for a sheet whose content says it all: it is pulled down, or closed by a tap beside it. */
  plain?: boolean;
  /** A title in its own language (a story's): the language VoiceOver reads it in, and its starting side. */
  titleLanguage?: { accessibilityLanguage: string; style?: StyleProp<TextStyle> };
  /** A glyph before the title saying what kind of sheet this is (a flag for a report). */
  icon?: React.ComponentProps<typeof Icon>['name'];
  /** Something small at the title's end, before the ✕ (a shop's balances). */
  titleEnd?: ReactNode;
  /** For a sheet in steps: a ‹ in the icon's place, back to the previous step. */
  onBack?: () => void;
  /** False while something the sheet started is in flight (a delete); nothing closes it until that answers. */
  dismissible?: boolean;
  /** It rose because the page under it was pulled, and that finger may still be on its way down: it is answered by a tap, never pulled away. */
  pulledUp?: boolean;
  /** The heights it rests at, `['medium', 'large']` or screen fractions; without, it fits its content. */
  detents?: readonly SheetDetent[];
  /** What scrolls in it runs on to the screen's edge, under the home indicator, instead of ending above it; only for a sheet that is one `SheetScrollView`. */
  toEdge?: boolean;
  children: ReactNode;
  /** Padding and gaps inside the sheet, under the header. */
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
}

/** The ✕ and ‹ are small circles with nothing beside them, so each reaches past its edges (`reach="open"`): 9 a side, to 48. */
const ROUND = 30;

/** A sheet's top row: ‹ or a glyph, the title, something small at its end, and the ✕, shown with or without a title. */
export function SheetHeader({
  title,
  titleLanguage,
  icon,
  titleEnd,
  onBack,
  dismissible = true,
  onDismiss,
}: Pick<BottomSheetProps, 'title' | 'titleLanguage' | 'icon' | 'titleEnd' | 'onBack' | 'dismissible'> & { onDismiss: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.header, { flexDirection: dir.row }]}>
      {onBack ? (
        <Pressable
          onPress={onBack}
          style={({ pressed }) => [styles.round, { backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
          reach="open"
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
        >
          <Icon name="chevron-left" size={16} color={colors.textSecondary} style={dir.flip} grows />
        </Pressable>
      ) : icon ? (
        <Icon name={icon} size={18} color={colors.textSecondary} />
      ) : null}
      {title ? (
        <Text
          style={[styles.title, dir.text, { color: colors.textPrimary }, titleLanguage?.style]}
          accessibilityRole="header"
          accessibilityLanguage={titleLanguage?.accessibilityLanguage}
          // Some titles are a whole sentence, such as why a day did not go out.
          numberOfLines={4}
        >
          {title}
        </Text>
      ) : (
        // No title: the content has its own heading, and the ✕ stays on the closing side.
        <View style={styles.spacer} />
      )}
      {titleEnd}
      <Pressable
        onPress={onDismiss}
        disabled={!dismissible}
        style={({ pressed }) => [styles.round, { backgroundColor: colors.controlTrack, opacity: !dismissible ? 0.4 : pressed ? pressedDim : 1 }]}
        reach="open"
        accessibilityRole="button"
        accessibilityLabel={t('social.close')}
        accessibilityState={{ disabled: !dismissible }}
        aria-disabled={!dismissible}
      >
        <Icon name="close" size={16} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: layout.gutter,
    paddingBottom: spacing.sm,
    minHeight: MIN_TOUCH_TARGET,
  },
  title: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  spacer: { flex: 1 },
  round: { width: ROUND, height: ROUND, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
