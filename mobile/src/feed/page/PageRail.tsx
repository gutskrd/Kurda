import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useI18n } from '../../i18n/I18nContext';
import { formatCompact, formatNumber } from '../../i18n/format';
import { ActionMenu } from '../../theme/ActionMenu';
import type { SheetAction } from '../../theme/actionSheet';
import { Icon, type IconName } from '../../theme/Icon';
import { HeartBurst } from '../../theme/MotionParts';
import { Pressable, ReachGroup } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { pressedDim } from '../../theme/motion';
import { fitted, radii, spacing, typography } from '../../theme/tokens';
import type { PostDeed } from '../FeedCard';

/**
 * What can be done with a post, one under the other at the side of its page where a thumb rests: large glyphs in the
 * page's ink, each with its count under it, and "⋯" last.
 */

/** How wide the rail is, and one button's height; the words of a page keep clear of it. */
export const RAIL = 60;
const BUTTON = 56;
/** On a short phone the buttons move closer together, never under a fingertip. */
const BUTTON_SHORT = 48;
const GLYPH = 30;
/** Smaller there, so each count stays nearer its own glyph than the next one. */
const GLYPH_SHORT = 26;
/** The count under a glyph, a share of the text size. */
const COUNT = 0.76;

export function PageRail({
  deeds,
  menu,
  ink,
  short,
  onHeart,
}: {
  deeds: readonly PostDeed[];
  menu: readonly SheetAction[] | null;
  ink: string;
  /** The page is too low for full-size buttons. */
  short: boolean;
  /** Where the heart's middle is from the rail's top, for a like that flies to it. */
  onHeart?: (y: number) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const height = short ? BUTTON_SHORT : BUTTON;
  const glyph = short ? GLYPH_SHORT : GLYPH;
  return (
    <View style={styles.rail} testID="page-rail">
      <ReachGroup rowGap={0}>
        {deeds.map(({ key, ...deed }) => (
          <View key={key} onLayout={key === 'like' && onHeart ? (e) => onHeart(e.nativeEvent.layout.y + (height - COUNT_LINE) / 2) : undefined}>
            <RailButton {...deed} height={height} size={glyph} ink={ink} counted={key === 'comment'} testID={`page-${key}`} />
          </View>
        ))}
        {menu ? (
          <ActionMenu actions={menu} cancel={t('common.cancel')}>
            {(open) => <RailButton icon="more" label={t('post.menu')} onPress={open} height={height} size={glyph} ink={ink} testID="page-menu" />}
          </ActionMenu>
        ) : null}
      </ReachGroup>
    </View>
  );
}

/** How high the rail is with this many buttons, "⋯" among them, before it is drawn. */
export const railHeight = (buttons: number, short: boolean): number => buttons * (short ? BUTTON_SHORT : BUTTON);

const COUNT_LINE = 15;

function RailButton({
  icon,
  label,
  count,
  counted = false,
  on = false,
  tint,
  burst,
  onPress,
  height,
  size,
  ink,
  testID,
}: Omit<PostDeed, 'key' | 'edge'> & {
  icon: IconName;
  /** The label already says how many. */
  counted?: boolean;
  height: number;
  /** the glyph's */
  size: number;
  ink: string;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const glyph = <Icon name={icon} size={size} color={tint ?? ink} />;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count && !counted ? `${label} (${formatNumber(count, locale)})` : label}
      testID={testID}
      style={({ pressed }) => [styles.button, { height }, pressed && styles.pressed]}
    >
      {burst !== undefined ? (
        <HeartBurst fired={burst} color={colors.like} size={size}>
          {glyph}
        </HeartBurst>
      ) : (
        glyph
      )}
      {count ? (
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.count, { color: ink }]}>
          {formatCompact(count, locale)}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rail: { width: RAIL, alignItems: 'stretch' },
  button: { minWidth: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', borderRadius: radii.lg, gap: spacing.xs / 2 },
  pressed: { opacity: pressedDim },
  count: { fontSize: fitted(typography.sizes.text, COUNT), lineHeight: COUNT_LINE, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
