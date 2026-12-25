import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useI18n } from '../../i18n/I18nContext';
import { formatCompact } from '../../i18n/format';
import { ActionMenu } from '../../theme/ActionMenu';
import type { SheetAction } from '../../theme/actionSheet';
import { Icon, type IconName } from '../../theme/Icon';
import { Pressable, ReachGroup } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { pressedDim } from '../../theme/motion';
import { fitted, radii, spacing, typography } from '../../theme/tokens';
import { MineMark } from '../PostFaces';
import type { PostDeed } from '../usePostDeeds';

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
/** The reader's own reaction against the glyph it takes the place of. */
const MINE = 1.3;
/** How large it is, for one that flies there. */
export const mineSize = (short: boolean): number => Math.round((short ? GLYPH_SHORT : GLYPH) * MINE);
/** The count under a glyph, a share of the text size. */
const COUNT = 0.76;

export function PageRail({
  deeds,
  menu,
  ink,
  short,
  onReact,
}: {
  deeds: readonly PostDeed[];
  menu: readonly SheetAction[] | null;
  ink: string;
  /** The page is too low for full-size buttons. */
  short: boolean;
  /** Where the middle of the reaction's button is from the rail's top, for one that flies to it. */
  onReact?: (y: number) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const height = short ? BUTTON_SHORT : BUTTON;
  const glyph = short ? GLYPH_SHORT : GLYPH;
  return (
    <View style={styles.rail} testID="page-rail">
      <ReachGroup rowGap={0}>
        {deeds.map(({ key, ...deed }) => (
          <View key={key} onLayout={key === 'react' && onReact ? (e) => onReact(e.nativeEvent.layout.y + height / 2) : undefined}>
            <RailButton {...deed} height={height} size={glyph} ink={ink} mineAt={mineSize(short)} testID={`page-${key}`} />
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
  mine,
  mineAt = 0,
  onPress,
  height,
  size,
  ink,
  testID,
}: Omit<PostDeed, 'key'> & {
  icon: IconName;
  /** how large the reader's own reaction is */
  mineAt?: number;
  height: number;
  /** the glyph's */
  size: number;
  ink: string;
  testID?: string;
}): React.JSX.Element {
  const { locale } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!mine }}
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.button, { height }, pressed && styles.pressed]}
    >
      {mine ? <MineMark mine={mine} size={mineAt} ink={ink} /> : <Icon name={icon} size={size} color={ink} />}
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
