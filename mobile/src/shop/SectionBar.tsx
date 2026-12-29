import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { ShopSection } from '@kurda/shared';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { Icon, type IconName } from '../theme/Icon';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { pressedDim } from '../theme/motion';
import { radii, spacing, typography } from '../theme/tokens';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { KIND_LABEL } from './format';

/**
 * A shop's sections as folder tabs across the top of its panel, a glyph each, sharing the width. The chosen tab wears
 * the panel's own fill and joins it, its glyph filled as the tab bar's is; the others sit on the quieter track behind.
 * A tab holding something new wears the app's unread dot, said in words to a screen reader. The section's name is the
 * tab's own name, and SectionHead says it again under the tabs with what the section holds, so no glyph is guessed.
 */

/** A tab's glyph at rest and chosen: one picture, outlined and filled. */
export interface TabGlyph {
  rest: IconName;
  chosen: IconName;
}

/** What each of the Shop's sections is called. */
export const SECTION_LABEL: Record<ShopSection, TranslationKey> = {
  offers: 'shop.section.offers',
  ...KIND_LABEL,
  birdGarden: 'shop.section.birdGarden',
};

/** What each of the Shop's sections holds, in a line under its name: where a kind shows once worn, or what it is for. */
export const SECTION_ABOUT: Record<ShopSection, TranslationKey> = {
  offers: 'shop.about.offers',
  background: 'shop.about.background',
  icon: 'shop.about.icon',
  frame: 'shop.about.frame',
  tag: 'shop.about.tag',
  sticker: 'shop.about.sticker',
  other: 'shop.about.other',
  birdGarden: 'shop.about.birdGarden',
};

/** The Shop's tab glyphs, the same as the website's. */
export const SECTION_GLYPH: Record<ShopSection, TabGlyph> = {
  offers: { rest: 'package', chosen: 'package-fill' },
  background: { rest: 'image', chosen: 'image-fill' },
  icon: { rest: 'star', chosen: 'star-fill' },
  frame: { rest: 'frame-corners', chosen: 'frame-corners-fill' },
  tag: { rest: 'tag', chosen: 'tag-fill' },
  sticker: { rest: 'gift', chosen: 'gift-fill' },
  other: { rest: 'tiles', chosen: 'tiles-fill' },
  birdGarden: { rest: 'plant', chosen: 'plant-fill' },
};

export function SectionBar<T extends string>({
  name,
  sections,
  value,
  fresh,
  surface,
  labelOf,
  glyphOf,
  onChange,
  style,
  testID,
}: {
  /** What a screen reader calls the row. */
  name: string;
  sections: readonly T[];
  value: T;
  /** The sections holding something this phone has not shown before, if the shop keeps count. */
  fresh?: ReadonlySet<T>;
  /** The fill of the panel under the tabs, which the chosen tab wears to join it. */
  surface: string;
  labelOf: (section: T) => string;
  glyphOf: (section: T) => TabGlyph;
  onChange: (section: T) => void;
  /** The track's place: its margins and corners. */
  style?: StyleProp<ViewStyle>;
  /** The row's id; each tab's is this and its section's. */
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const mirrored = dir.row === 'row-reverse';
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={name}
      testID={testID}
      style={[styles.track, { flexDirection: dir.row, backgroundColor: colors.controlTrack }, style]}
    >
      {sections.map((section) => {
        const on = section === value;
        const label = labelOf(section);
        const isNew = fresh?.has(section) ?? false;
        const glyph = glyphOf(section);
        return (
          <Pressable
            key={section}
            onPress={() => {
              if (!on) haptic('select');
              onChange(section);
            }}
            // The tabs meet edge to edge, so each answers over its own width and no further.
            reach="none"
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            // React-native-web reads only the aria-* form.
            aria-selected={on}
            accessibilityLabel={isNew ? t('shop.section.new', { section: label }) : label}
            testID={`${testID}-${section}`}
            style={({ pressed }) => [styles.tab, { backgroundColor: on ? surface : 'transparent', opacity: pressed && !on ? pressedDim : 1 }]}
          >
            <View>
              <Icon name={on ? glyph.chosen : glyph.rest} size={GLYPH} color={on ? colors.textPrimary : colors.textSecondary} />
              {isNew ? (
                <View
                  style={[styles.dot, mirrored ? styles.dotLeft : styles.dotRight, { backgroundColor: colors.notice, borderColor: on ? surface : colors.background }]}
                  pointerEvents="none"
                  testID={`${testID}-${section}-dot`}
                />
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Under the tabs: the chosen section's name at title size and one line on what it holds, where it holds something. */
export function SectionHead({ title, about, testID }: { title: string; about?: string; testID?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={styles.head} testID={testID}>
      <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
        {title}
      </Text>
      {about ? <Text style={[styles.about, dir.text, { color: colors.textSecondary }]}>{about}</Text> : null}
    </View>
  );
}

/** The tabs while the shop loads: the track with a faint glyph in each place. */
export function SectionBarSkeleton({ count = 6, style }: { count?: number; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.track, { flexDirection: 'row', backgroundColor: colors.controlTrack }, style]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.tab}>
          <Skeleton width={GLYPH} height={GLYPH} radius={radii.sm} />
        </View>
      ))}
    </View>
  );
}

/** The tab bar's glyph size, so the shops' tabs read as the same set. */
const GLYPH = 24;
/** A tab is a fingertip wide at least: eight of them fill a 360-point phone, less the track's inset. */
const TAB_HEIGHT = 48;

const styles = StyleSheet.create({
  track: { paddingTop: spacing.xs, paddingHorizontal: spacing.xs },
  // Rounded on top only, so the chosen tab runs on into the panel under it.
  tab: {
    flex: 1,
    height: TAB_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: radii.md,
    borderTopRightRadius: radii.md,
  },
  // The app's unread dot, as the tab bar draws it, on the glyph's top corner where the reading goes on.
  dot: { position: 'absolute', top: -3, width: 10, height: 10, borderRadius: radii.pill, borderWidth: 1.5 },
  dotRight: { right: -5 },
  dotLeft: { left: -5 },
  head: { gap: spacing.xs },
  title: { ...display(typography.sizes.title) },
  about: { fontSize: typography.sizes.text, lineHeight: 22 },
});
