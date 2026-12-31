import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type AccessibilityRole } from 'react-native';
import { Text, AnimatedText } from '../theme/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable } from '../theme/Pressable';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { timing } from '../theme/animate';
import { PressableScale } from '../theme/MotionParts';
import { duration } from '../theme/motion';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useFontScale, useLargeText } from '../a11y/useFontScale';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useDirection } from '../reports/direction';
import { CountDisc } from '../theme/CountDisc';
import { GradientBackground } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { KeyboardScrollView } from '../theme/KeyboardScrollView';
import { useTheme } from '../theme/ThemeProvider';
import { ToggleRow } from '../theme/Toggle';
import { cardLift } from '../theme/floating';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { usePageWidth } from '../theme/pageWidth';
import { lineWidth, widestWord, wordsCap } from '../theme/wordWidth';
import { AskWhenBack } from '../net/backOnline';

/**
 * Settings and the app's other lists of rows. Each row shows an icon, a name, the current value and a chevron when a
 * page is behind it. A section is a rounded card on the page under a plain name, as the app's other pages lay out
 * their cards, so a list page and a card page look like one app. Sections stay short, and values are shown on the
 * row. The Settings home adds two pieces of its own: quick tiles, and categories drawn on the page itself.
 */

/** A group of rows on a card under a plain name. */
export function SettingsSection({
  title,
  footer,
  first = false,
  children,
}: {
  title?: string;
  /** A sentence under the rows: what the setting above it does, said once. */
  footer?: string;
  first?: boolean;
  children: ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={first ? null : styles.apart}>
      {title ? (
        <Text style={[styles.header, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
          {title}
        </Text>
      ) : (
        <View style={styles.headless} />
      )}
      <View style={[styles.group, { backgroundColor: colors.glassFill, shadowColor: colors.softShadow }]}>{children}</View>
      {footer ? <SettingsNote>{footer}</SettingsNote> : null}
    </View>
  );
}

/** The room between two sections, on its own, for a section that may or may not be there above the next. */
export function SettingsBand(): React.JSX.Element {
  return <View style={styles.apart} />;
}

/** A sentence of explanation under a list, in the list's own gutter. */
export function SettingsNote({ children }: { children: ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{children}</Text>;
}

interface RowLook {
  icon?: IconName;
  title: string;
  subtitle?: string;
  /** The current value, before the chevron. */
  value?: string;
  /** Cannot be undone (deleting the account): red, the one red on the screen. */
  destructive?: boolean;
  /** Needs action (notifications blocked, a limited account): icon, value and subtitle in the ink, kept for what needs acting on. */
  attention?: boolean;
}

/**
 * The width a row's name keeps beside its value: its longest word, estimated from its letters since text cannot
 * be measured before layout. The value takes what is left and ends in an ellipsis, so the name is never broken
 * inside a word. The name takes at most three fifths of the row, so the value always keeps some.
 */
export function titleRoom(title: string, fontScale: number, rowWidth: number): number {
  return Math.min(Math.ceil(widestWord([title], fontScale)), Math.floor(rowWidth * 0.6));
}

/** A row's inset inside its card, and the room between its icon, words and end: a little under the page's gutter, so names keep their line. */
const ROW_INSET = spacing.ms;

/** What else shares a row with its name and value: the icon, the chevron and the gaps between them. */
const ROW_REST = 24 + 18 + ROW_INSET * 3;
/** The widest thing a row ends in, a switch; and a chevron alone. */
const END_ROOM = 52;
const CHEVRON_ROOM = 18;

/**
 * Whether a row's value fits whole on one line beside its name. When it does not (long names and values in Soranî or
 * German on a small phone), the value goes under the name, whole, rather than being cut short.
 */
export function valueBeside(title: string, value: string, fontScale: number, rowWidth: number): boolean {
  const room = rowWidth - titleRoom(title, fontScale, rowWidth) - ROW_REST;
  return Math.ceil(lineWidth(value, fontScale)) <= room;
}

/** The inside of a row: icon, name and what is under it, then whatever ends the row. */
function RowBody({ icon, title, subtitle, value, destructive, attention, end, endRoom = END_ROOM }: RowLook & { end?: ReactNode; endRoom?: number }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  // The phone's own size: a row's words are never capped, so a smaller guess would break them.
  const fontScale = useFontScale({ max: Infinity });
  const width = usePageWidth();
  const ink = destructive ? colors.destructive : colors.textPrimary;
  const note = attention ? colors.primary : colors.textSecondary;
  const rowWidth = Math.min(width, layout.column) - layout.gutter * 2 - ROW_INSET * 2;
  const words = subtitle ? `${title} ${subtitle}` : title;
  const beside = value ? valueBeside(words, value, fontScale, rowWidth) : false;
  // A line whose longest word is wider than the row lets it (long German words in the largest letters) grows only as far as it stays whole.
  const room = rowWidth - (icon ? 24 + ROW_INSET : 0) - (end ? endRoom + ROW_INSET : 0);
  const cap = (text: string): number | undefined => wordsCap([text], room, fontScale);
  return (
    <View style={[styles.row, { flexDirection: dir.row }]}>
      {icon ? <Icon name={icon} size={24} color={attention ? colors.primary : ink} /> : null}
      <View style={[styles.words, beside ? { minWidth: titleRoom(words, fontScale, rowWidth) } : null]}>
        <Text style={[styles.title, dir.text, { color: ink }]} maxFontSizeMultiplier={cap(title)}>
          {title}
        </Text>
        {value && !beside ? (
          <Text style={[styles.subtitle, dir.text, { color: note }]} maxFontSizeMultiplier={cap(value)}>
            {value}
          </Text>
        ) : null}
        {subtitle ? (
          <Text style={[styles.subtitle, dir.text, { color: note }]} maxFontSizeMultiplier={cap(subtitle)}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value && beside ? (
        <Text style={[styles.value, { color: note }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {end}
    </View>
  );
}

/**
 * One row. With `onPress` it is a button, with a chevron when it opens a page (`opens`, the default). A `badge`
 * counts what waits behind it (requests to answer), in the ink, and is read out in words.
 */
export function SettingsRow({
  onPress,
  opens = true,
  trailing,
  badge,
  accessibilityHint,
  testID,
  ...look
}: RowLook & {
  onPress?: () => void;
  /** A page behind it, so a chevron at its end. */
  opens?: boolean;
  trailing?: ReactNode;
  /** How many wait behind it, and that number in words for a screen reader. */
  badge?: { count: number; label: string };
  accessibilityHint?: string;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const chevron = onPress && opens ? <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip ?? undefined} /> : null;
  const count = badge ? <CountDisc count={badge.count} /> : null;
  const end = trailing ?? (count ? (
    <>
      {count}
      {chevron}
    </>
  ) : (
    chevron
  ));
  if (!onPress) {
    return (
      <View testID={testID}>
        <RowBody {...look} end={end} />
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[look.title, look.value, badge?.label].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      testID={testID}
      style={({ pressed }) => pressed && { backgroundColor: colors.controlTrack }}
    >
      <RowBody {...look} end={end} endRoom={trailing || count ? undefined : CHEVRON_ROOM} />
    </Pressable>
  );
}

/** A switch row: the whole row toggles it. The app's `ToggleRow`, laid out like other rows and as tall (56). */
export function SettingsSwitch({
  icon,
  title,
  subtitle,
  value,
  onValueChange,
  disabled = false,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (on: boolean) => void;
  disabled?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <ToggleRow
      label={title}
      hint={subtitle}
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      style={({ pressed }) => pressed && { backgroundColor: colors.controlTrack }}
    >
      {(toggle) => <RowBody icon={icon} title={title} subtitle={subtitle} end={toggle} />}
    </ToggleRow>
  );
}

/** One of a few: each choice a row with its meaning under its name, and a check on the chosen one. */
export function SettingsChoice<T extends string>({
  label,
  options,
  value,
  labelOf,
  hintOf,
  isDisabled,
  onChange,
}: {
  /** What is being chosen, for a screen reader. */
  label: string;
  options: readonly T[];
  /** Nothing chosen yet (still loading) when null. */
  value: T | null;
  labelOf: (option: T) => string;
  hintOf?: (option: T) => string | undefined;
  isDisabled?: (option: T) => boolean;
  onChange: (option: T) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => {
        const chosen = option === value;
        const disabled = isDisabled?.(option) === true;
        return (
          <Pressable
            key={option}
            onPress={() => {
              if (chosen) return;
              haptic('select');
              onChange(option);
            }}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={labelOf(option)}
            accessibilityHint={hintOf?.(option)}
            accessibilityState={{ checked: chosen, disabled }}
            style={({ pressed }) => [pressed && { backgroundColor: colors.controlTrack }, disabled && styles.disabled]}
          >
            <RowBody
              title={labelOf(option)}
              subtitle={hintOf?.(option)}
              // The choice that is on is ticked in the ink everything chosen wears.
              end={<View style={styles.check}>{chosen ? <Icon name="check" size={22} color={colors.primary} /> : null}</View>}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * A kind of setting on the Settings home: its icon, its name, what is inside it in grey, and a chevron. Drawn on the
 * page itself rather than a card, a little taller than a row, so the list reads as a table of contents.
 */
export function SettingsCategory({
  icon,
  title,
  subtitle,
  attention = false,
  destructive = false,
  opens = true,
  onPress,
  testID,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  /** Something inside needs acting on (a limited account): the icon and subtitle in the ink kept for that. */
  attention?: boolean;
  destructive?: boolean;
  /** A page behind it, so a chevron. */
  opens?: boolean;
  onPress: () => void;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const large = useLargeText();
  const ink = destructive ? colors.destructive : colors.textPrimary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      testID={testID}
      style={({ pressed }) => [styles.category, { flexDirection: dir.row }, pressed && { backgroundColor: colors.controlTrack }]}
    >
      <Icon name={icon} size={24} color={attention ? colors.primary : ink} />
      <View style={styles.words}>
        <Text style={[styles.categoryTitle, dir.text, { color: ink }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, dir.text, { color: attention ? colors.primary : colors.textSecondary }]} numberOfLines={large ? undefined : 2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {opens ? <Icon name="chevron-right" size={18} grows color={colors.textSecondary} style={dir.flip ?? undefined} /> : null}
    </Pressable>
  );
}

/**
 * One of the two quick settings at the top of the home: an icon over its name and value, on a tile a step up from the
 * page. A tap changes the value in place; the new value fades in over the old.
 */
export function QuickTile({
  icon,
  name,
  value,
  onPress,
  role = 'button',
  checked,
  testID,
}: {
  icon: IconName;
  name: string;
  value: string;
  onPress: () => void;
  role?: AccessibilityRole;
  /** For a tile that is a switch. */
  checked?: boolean;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(value);
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (value === shown) return;
    if (reduce) {
      setShown(value);
      return;
    }
    const out = timing(fade, 0, duration.quick);
    let over = false;
    out.start(({ finished }) => {
      over = true;
      if (!finished) return;
      setShown(value);
      timing(fade, 1, duration.base).start();
    });
    // Stopping the value stops whatever runs on it, so only a fade-out still under way is stopped, never the fade-in.
    return () => {
      if (!over) out.stop();
    };
  }, [value, shown, reduce, fade]);
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={`${name}, ${value}`}
      accessibilityState={checked === undefined ? undefined : { checked }}
      aria-checked={checked}
      testID={testID}
      style={[styles.tile, { backgroundColor: colors.glassFill, shadowColor: colors.softShadow }]}
    >
      <Icon name={icon} size={26} color={colors.textPrimary} />
      <Text style={[styles.tileName, { color: colors.textPrimary }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading}>
        {name}
      </Text>
      <AnimatedText style={[styles.tileValue, { color: colors.textSecondary, opacity: fade }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading}>
        {shown}
      </AnimatedText>
    </PressableScale>
  );
}

/**
 * A page of settings behind a row: its name in the header, the way back, any action of its own opposite, and its list.
 * `overlay` is drawn over the whole page, header included (a moment of success).
 */
export function SettingsPage({
  title,
  onExit,
  right,
  overlay,
  children,
}: {
  title: string;
  onExit: () => void;
  right?: ReactNode;
  overlay?: ReactNode;
  children: ReactNode;
}): React.JSX.Element {
  // The end of the list clears the home indicator or a phone's own button bar, whichever is taller, by a step.
  const bottom = Math.max(spacing.xxl, useSafeAreaInsets().bottom + spacing.lg);
  return (
    <GradientBackground>
      {/* Never the corner's search: Settings has its own, and a second would lead away mid-change. */}
      <ScreenHeader title={title} onBack={onExit} right={right} browse={false} />
      <KeyboardScrollView contentContainerStyle={{ paddingBottom: bottom }} showsVerticalScrollIndicator={false}>
        {children}
      </KeyboardScrollView>
      {overlay}
    </GradientBackground>
  );
}

/** A page's data could not be read: the reason and Try again, rather than a page left empty or a switch greyed out. */
export function SettingsNotRead({ failed, retry }: { failed: string; retry: () => void }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <>
      <AskWhenBack ask={retry} />
      <SettingsSection first>
        <SettingsNote>{failed}</SettingsNote>
        <SettingsRow icon="history" title={t('common.retry')} opens={false} onPress={retry} />
      </SettingsSection>
    </>
  );
}

/** The words for "on" and "off" a row shows as its value. */
export function useOnOff(): (on: boolean) => string {
  const { t } = useI18n();
  return (on) => t(on ? 'settings.on' : 'settings.off');
}

const styles = StyleSheet.create({
  apart: { marginTop: spacing.md },
  // A card as the app's others are: a little lift off the page, clipped so a pressed row stays inside its corners.
  group: {
    marginHorizontal: layout.gutter,
    borderRadius: radii.lg,
    overflow: 'hidden',
    ...cardLift,
  },
  header: {
    fontSize: typography.sizes.text,
    fontWeight: typography.weights.semibold,
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  headless: { height: spacing.sm },
  row: {
    alignItems: 'center',
    gap: ROW_INSET,
    minHeight: Math.max(MIN_TOUCH_TARGET, 56),
    paddingHorizontal: ROW_INSET,
    paddingVertical: spacing.sm + 2,
  },
  words: { flex: 1, gap: 2 },
  title: { fontSize: typography.sizes.text },
  subtitle: { fontSize: typography.sizes.text, lineHeight: 21 },
  // The value takes whatever the name leaves, since the name already keeps its longest word (`titleRoom`).
  value: { fontSize: typography.sizes.text, flexShrink: 1 },
  check: { width: 22, alignItems: 'center' },
  note: { fontSize: typography.sizes.text, lineHeight: 21, paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
  disabled: { opacity: 0.45 },
  // Inset by a step so the held fill keeps clear of the screen's edges, the words still on the gutter.
  category: {
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 68,
    marginHorizontal: spacing.sm,
    paddingHorizontal: layout.gutter - spacing.sm,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
  },
  categoryTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  tile: {
    flex: 1,
    minHeight: 108,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    ...cardLift,
  },
  tileName: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginTop: spacing.xs },
  tileValue: { fontSize: typography.sizes.text },
});
