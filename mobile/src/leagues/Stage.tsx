import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { REACH_OPEN, reachSlop } from '../a11y/a11y';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { ActionMenu } from '../theme/ActionMenu';
import type { SheetAction } from '../theme/actionSheet';
import { Segmented } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { DarkScheme, PaletteScope, useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { STAGE, STAGE_DAY, STAGE_NIGHT } from './stagePalette';
import type { BoardScope, XpSpan } from './useBoard';

/**
 * The green stage the rankings open on: the time counted, whose table it is and how long it still runs, and the podium at
 * its foot. By night the green runs out into the page; by day it ends where the podium stands.
 */

const PALETTES = { light: STAGE, dark: STAGE } as const;

/** Draws what stands on the green in the stage's own light colours. */
export function OnStage({ children }: { children: ReactNode }): React.JSX.Element {
  return <PaletteScope palettes={PALETTES}>{children}</PaletteScope>;
}

export function Stage({ children }: { children: ReactNode }): React.JSX.Element {
  const { scheme } = useTheme();
  const night = scheme === 'dark';
  return (
    <LinearGradient colors={night ? STAGE_NIGHT : STAGE_DAY} locations={night ? [0, 0.42, 0.94] : [0, 0.5, 1]} style={styles.stage}>
      {children}
    </LinearGradient>
  );
}

/** The same green filling the screen, for a moment that stands on its own: a badge earned, a week's end. */
export function FullStage({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }): React.JSX.Element {
  const night = useTheme().scheme === 'dark';
  return (
    <LinearGradient colors={night ? STAGE_NIGHT : STAGE_DAY} locations={night ? [0, 0.42, 0.94] : [0, 0.5, 1]} style={style}>
      <DarkScheme>
        <OnStage>{children}</OnStage>
      </DarkScheme>
    </LinearGradient>
  );
}

const SPANS: readonly { key: XpSpan; labelKey: TranslationKey }[] = [
  { key: 'week', labelKey: 'rankings.span.week' },
  { key: 'season', labelKey: 'rankings.span.season' },
  { key: 'all', labelKey: 'rankings.span.all' },
];

/** The time counted: one control in full view, since turning it is the first thing anyone does here. */
export function SpanSwitch({ value, onChange }: { value: XpSpan; onChange: (next: XpSpan) => void }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <Segmented<XpSpan>
      options={SPANS.map((s) => s.key)}
      value={value}
      onChange={onChange}
      labelOf={(key) => t(SPANS.find((s) => s.key === key)!.labelKey)}
      groupLabel={t('rankings.span')}
      wrap
    />
  );
}

/** A quiet fact on the stage, such as the days left: a picture and a few words in a pill. */
export function StagePill({ icon, children, testID }: { icon: IconName; children: string; testID?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.pill, { flexDirection: dir.row }]} testID={testID}>
      <Icon name={icon} size={20} color={colors.textPrimary} grows />
      <Text style={[styles.pillText, { color: colors.textPrimary }]}>{children}</Text>
    </View>
  );
}

/** Whose table is shown: the reader's own league, or one of the boards. */
export type Table = 'league' | BoardScope;

const TABLES: Record<Table, { labelKey: TranslationKey; icon: IconName; symbol: string }> = {
  league: { labelKey: 'rankings.scope.league', icon: 'trophy', symbol: 'trophy' },
  friends: { labelKey: 'nav.friends', icon: 'people', symbol: 'person.2' },
  global: { labelKey: 'rankings.scope.global', icon: 'globe', symbol: 'globe' },
  country: { labelKey: 'rankings.scope.country', icon: 'flag', symbol: 'flag' },
};

/** Whom the reader is compared with, as a pill that opens the choices in the phone's own menu. */
export function TablePicker({ value, options, onChange }: { value: Table; options: readonly Table[]; onChange: (next: Table) => void }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const label = t(TABLES[value].labelKey);
  const actions: SheetAction[] = options.map((key) => ({
    label: t(TABLES[key].labelKey),
    symbol: TABLES[key].symbol,
    checked: key === value,
    onPress: () => onChange(key),
  }));
  return (
    <ActionMenu title={t('rankings.compareWith')} actions={actions} cancel={t('common.cancel')} hitSlop={reachSlop(null, null, { edge: REACH_OPEN })}>
      {(open) => (
        <OnStage>
          <PressableScale
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={`${t('rankings.compareWith')}: ${label}`}
            reach="open"
            style={[styles.pill, styles.picker, { flexDirection: dir.row }]}
            testID="rankings-table"
          >
            <PickerFace icon={TABLES[value].icon} label={label} />
          </PressableScale>
        </OnStage>
      )}
    </ActionMenu>
  );
}

function PickerFace({ icon, label }: { icon: IconName; label: string }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <>
      <Icon name={icon} size={20} color={colors.textPrimary} grows />
      <Text style={[styles.pillText, { color: colors.textPrimary }]}>{label}</Text>
      <Icon name="chevron-down" size={14} weight="bold" color={colors.textPrimary} />
    </>
  );
}

/** The pills beside each other, or one over the other where words or letters run long. */
export function StagePills({ children }: { children: ReactNode }): React.JSX.Element {
  const dir = useDirection();
  return <View style={[styles.pills, { flexDirection: dir.row }]}>{children}</View>;
}

const styles = StyleSheet.create({
  stage: { paddingTop: spacing.xs, overflow: 'hidden' },
  pills: { flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter },
  pill: {
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.ms + 2,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(0,32,16,0.28)',
  },
  // The one that opens something is lighter than the one that only tells.
  picker: { backgroundColor: 'rgba(255,255,255,0.18)' },
  pillText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
