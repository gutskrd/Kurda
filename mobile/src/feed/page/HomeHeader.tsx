import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { HomeScope } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import { timing } from '../../theme/animate';
import { Icon, type IconName } from '../../theme/Icon';
import { duration, pressedDim } from '../../theme/motion';
import { PressAtOnce, Pressable, ReachGroup } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { radii, spacing, typography } from '../../theme/tokens';

/**
 * What stands over Home's pages: a new post at the start, whose posts in the middle, and choosing what to see and search
 * at the end. It is see-through, in the ink of the page under it; it goes as the pages are swiped on and comes back on
 * a swipe back.
 */

/** The header's height under the status bar. */
export const HOME_HEADER = 52;

export function HomeHeader({
  shown,
  ink,
  scopes,
  narrowed,
  onNew,
  onFilter,
  onSearch,
}: {
  shown: boolean;
  ink: string;
  /** Whose posts: left out where the wall is closed. */
  scopes: { value: HomeScope; first: string; onChange: (next: HomeScope) => void } | null;
  /** What else than everything is chosen, said in place of whose posts, with the way back to everything. */
  narrowed: { label: string; clearLabel: string; onClear: () => void } | null;
  onNew: () => void;
  onFilter: (() => void) | null;
  onSearch: (() => void) | null;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const at = useRef(new Animated.Value(shown ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      at.setValue(shown ? 1 : 0);
      return undefined;
    }
    const run = timing(at, shown ? 1 : 0, duration.base);
    run.start();
    return () => run.stop();
  }, [shown, reduce, at]);
  const button = (icon: IconName, label: string, onPress: () => void, testID: string): React.JSX.Element => (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID={testID} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Icon name={icon} size={26} color={ink} />
    </Pressable>
  );
  return (
    <PressAtOnce>
      <Animated.View
        style={[styles.head, { paddingTop: insets.top, flexDirection: dir.row, opacity: at, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [-spacing.md, 0] }) }] }]}
        pointerEvents={shown ? 'box-none' : 'none'}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
        testID="home-header"
      >
        <ReachGroup gap={0}>
          <View style={[styles.side, { flexDirection: dir.row }]}>{button('plus', t('post.open'), onNew, 'home-plus')}</View>
          {narrowed ? (
            <View style={styles.middle}>
              <Pressable
                onPress={narrowed.onClear}
                accessibilityRole="button"
                accessibilityLabel={`${narrowed.label}. ${narrowed.clearLabel}`}
                testID="home-narrowed"
                style={({ pressed }) => [styles.narrowed, { flexDirection: dir.row }, pressed && styles.pressed]}
              >
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.scopeText, styles.shrink, { color: ink }]}>
                  {narrowed.label}
                </Text>
                <Icon name="close" size={18} color={ink} />
              </Pressable>
            </View>
          ) : (
            <View style={[styles.middle, { flexDirection: dir.row }]} accessibilityRole="tablist" accessibilityLabel={t('page.whose')}>
              {scopes
                ? (['all', 'friends'] as const).map((scope) => {
                    const on = scopes.value === scope;
                    return (
                      <Pressable
                        key={scope}
                        onPress={() => scopes.onChange(scope)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                        testID={`home-scope-${scope}`}
                        style={({ pressed }) => [styles.scope, pressed && styles.pressed]}
                      >
                        <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.scopeText, { color: ink }, !on && styles.quiet]}>
                          {scope === 'all' ? scopes.first : t('page.friends')}
                        </Text>
                        <View style={[styles.mark, { backgroundColor: ink, opacity: on ? 1 : 0 }]} />
                      </Pressable>
                    );
                  })
                : null}
            </View>
          )}
          <View style={[styles.side, styles.end, { flexDirection: dir.row }]}>
            {onFilter ? button(narrowed ? 'filter-fill' : 'filter', t('feed.sortFilter.button'), onFilter, 'home-filter') : null}
            {onSearch ? button('search', t('nav.search'), onSearch, 'top-search') : null}
          </View>
        </ReachGroup>
      </Animated.View>
    </PressAtOnce>
  );
}

const styles = StyleSheet.create({
  head: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.xs },
  // Both ends take the same room, so whose posts stay in the middle of the screen.
  side: { width: MIN_TOUCH_TARGET * 2, height: HOME_HEADER, alignItems: 'center' },
  end: { justifyContent: 'flex-end' },
  middle: { flex: 1, height: HOME_HEADER, alignItems: 'center', justifyContent: 'center' },
  button: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: pressedDim },
  scope: { flexShrink: 1, height: HOME_HEADER, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.sm + 2 },
  narrowed: { maxWidth: '100%', minHeight: MIN_TOUCH_TARGET, alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm },
  shrink: { flexShrink: 1 },
  scopeText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  quiet: { opacity: 0.72, fontWeight: typography.weights.semibold },
  mark: { position: 'absolute', bottom: 9, width: 22, height: 3, borderRadius: radii.pill },
});
