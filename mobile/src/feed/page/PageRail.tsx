import { useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useI18n } from '../../i18n/I18nContext';
import { formatCompact } from '../../i18n/format';
import { Icon, type IconName } from '../../theme/Icon';
import { Pressable, ReachGroup } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { pressedDim } from '../../theme/motion';
import { fitted, radii, spacing, typography } from '../../theme/tokens';
import type { Spot } from '../../theme/wheelShape';
import { MineMark } from '../PostFaces';
import type { PostDeed } from '../usePostDeeds';

/**
 * What is done with a post most, one under the other at the side of its page where a thumb rests: reacting, commenting and
 * sharing, as large glyphs in the page's ink with their counts under them. "⋯" is last and opens the post's round menu
 * (PostWheel.tsx), where those three stand with everything else.
 */

/** How wide the rail is, and one button's height; the words of a page keep clear of it. */
export const RAIL = 60;
const BUTTON = 56;
/** The size of a glyph that stands by itself as a button: here, and in the post's sheet (PostSheet.tsx). */
export const GLYPH = 30;
/** The reader's own reaction against the glyph it takes the place of. */
const MINE = 1.3;
/** How large it is, for one that flies there. */
export const MINE_SIZE = Math.round(GLYPH * MINE);
/** The count under a glyph, a share of the text size. */
const COUNT = 0.76;

export function PageRail({
  deeds,
  menu,
  ink,
  onReact,
}: {
  /** Those of `besidePost`. */
  deeds: readonly PostDeed[];
  /** Opens the round menu where its button is, in the window. */
  menu: (at: Spot) => void;
  ink: string;
  /** Where the middle of the reaction's button is from the rail's top, for one that flies to it. */
  onReact?: (y: number) => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const more = useRef<View>(null);
  return (
    <View style={styles.rail} testID="page-rail">
      <ReachGroup rowGap={0}>
        {deeds.map(({ key, ...deed }) => (
          <View key={key} onLayout={key === 'react' && onReact ? (e) => onReact(e.nativeEvent.layout.y + BUTTON / 2) : undefined}>
            <RailButton {...deed} ink={ink} testID={`page-${key}`} />
          </View>
        ))}
        <View ref={more} collapsable={false}>
          <RailButton
            icon="more"
            label={t('post.menu')}
            onPress={() => more.current?.measureInWindow((x, y, width, height) => menu({ x: x + width / 2, y: y + height / 2 }))}
            ink={ink}
            testID="page-menu"
          />
        </View>
      </ReachGroup>
    </View>
  );
}

const BESIDE: readonly PostDeed['key'][] = ['react', 'comment', 'share'];
export const besidePost = (deeds: readonly PostDeed[]): PostDeed[] => deeds.filter(({ key }) => BESIDE.includes(key));

/** How high the rail is with these and "⋯", before it is drawn. */
export const railHeight = (deeds: readonly PostDeed[]): number => (deeds.length + 1) * BUTTON;

const COUNT_LINE = 15;

function RailButton({
  icon,
  label,
  count,
  mine,
  onPress,
  ink,
  testID,
}: Omit<PostDeed, 'key'> & {
  icon: IconName;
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
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {mine ? <MineMark mine={mine} size={MINE_SIZE} ink={ink} /> : <Icon name={icon} size={GLYPH} color={ink} />}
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
  button: { minWidth: MIN_TOUCH_TARGET, height: BUTTON, alignItems: 'center', justifyContent: 'center', borderRadius: radii.lg, gap: spacing.xs / 2 },
  pressed: { opacity: pressedDim },
  count: { fontSize: fitted(typography.sizes.text, COUNT), lineHeight: COUNT_LINE, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
});
