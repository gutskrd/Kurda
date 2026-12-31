import { Fragment, useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HOME_SCOPES, type HomeScope } from '@kurda/shared';
import { MIN_TOUCH_TARGET, reachSlop } from '../../a11y/a11y';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import { timing } from '../../theme/animate';
import { Icon, type IconName } from '../../theme/Icon';
import { duration, pressedDim } from '../../theme/motion';
import { usePressOrigin } from '../../theme/origin';
import { PressAtOnce, Pressable, ReachGroup } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { usePageWidth } from '../../theme/pageWidth';
import { WordRuler } from '../../theme/WordRuler';
import { fitted, radii, spacing, typography } from '../../theme/tokens';
import { useAnimated } from '../../theme/useAnimated';

/**
 * What stands over Home's pages: a new post at the start, whose posts in the middle, and search at the end. A tap on
 * the chosen side opens what to see of it. It is see-through, in the ink of the page under it, or solid over a grid; it
 * goes on the way on and comes back on the way back.
 */

/** The header's height under the status bar. */
export const HOME_HEADER = 52;
/** Up to this page width the three words are a little smaller and stand closer together. */
const CLOSE_UNDER = 379;
/** And up to this one they have no room beside them for the mark that says the chosen one opens, so it stands under it. */
const TIGHT_UNDER = 340;
/** The room at each side of a name. */
const AROUND_WORD = spacing.sm + 2;
/** The names' size on a wide page and on the two narrower ones, as a share of the text size. */
const WORD = 0.94;
const SMALL_WORD = 0.88;
const TIGHT_WORD = 0.82;
/** The smallest the names are drawn, as a share of their size, where a language's are long or the letters large. */
const LEAST_WORD = 0.8;
/** The sides a second tap on opens what to see of; Community goes back to its top. */
const OPENING: readonly HomeScope[] = ['following', 'all'];
/** The mark after the chosen side's name that it opens, and how far after it stands. */
const OPENS = 14;
const OPENS_AFTER = 3;
/** What the names after the chosen one give way, so the mark is as far from the next name as the names are from each other. */
const OPENS_ROOM = 15;
/** The mark is drawn past the control's own edge: a finger on it counts too. */
const OPENS_REACH = reachSlop(null, null, { edge: spacing.sm, axis: 'x' });

export function HomeHeader({
  shown,
  ink,
  ground,
  scopes,
  narrowed,
  onNew,
  onSearch,
}: {
  shown: boolean;
  ink: string;
  /** Behind the header, where what it stands over scrolls by under it. */
  ground?: string;
  /** Whose posts: left out where the wall is closed. */
  scopes: { value: HomeScope; first: string; onChange: (next: HomeScope) => void } | null;
  /** What else than everything is chosen, said in place of whose posts: a tap changes it, the cross goes back to everything. */
  narrowed: { label: string; clearLabel: string; onOpen: () => void; onClear: () => void } | null;
  onNew: () => void;
  onSearch: (() => void) | null;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const page = usePageWidth();
  const close = page > 0 && page <= CLOSE_UNDER;
  const tight = page > 0 && page <= TIGHT_UNDER;
  // What the middle may take before its words are cut: everything but the round buttons.
  const room = page > 0 ? { maxWidth: page - spacing.xs * 2 - MIN_TOUCH_TARGET * 2 } : null;
  const share = tight ? TIGHT_WORD : close ? SMALL_WORD : WORD;
  const nameOf = (scope: HomeScope): string => (scope === 'all' ? (scopes?.first ?? '') : t(scope === 'community' ? 'page.community' : 'page.following'));
  const [needs, setNeeds] = useState(0);
  // The names shrink together, never one beside another's full size, with a point to spare each for a phone's rounding.
  const around = 2 * (tight ? spacing.xs : close ? spacing.sm : AROUND_WORD) + 1;
  const forWords = room ? room.maxWidth - HOME_SCOPES.length * around : 0;
  const fit = needs > 0 && forWords > 0 ? Math.max(LEAST_WORD, Math.min(1, forWords / needs)) : 1;
  const drawn = share * fit;
  const at = useAnimated(shown ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      at.setValue(shown ? 1 : 0);
      return undefined;
    }
    const run = timing(at, shown ? 1 : 0, duration.base);
    run.start();
    return () => run.stop();
  }, [shown, reduce, at]);
  const chosen = scopes ? HOME_SCOPES.indexOf(scopes.value) : 0;
  const side = useAnimated(chosen);
  useEffect(() => {
    if (reduce) {
      side.setValue(chosen);
      return undefined;
    }
    const run = timing(side, chosen, duration.base);
    run.start();
    return () => run.stop();
  }, [chosen, reduce, side]);
  /** How far a name stands from its place when each side is chosen: the names and the mark stay centred together. */
  const moved = (index: number): Animated.AnimatedInterpolation<number> =>
    side.interpolate({
      inputRange: HOME_SCOPES.map((_, i) => i),
      outputRange: HOME_SCOPES.map((scope, i) => (tight || !OPENING.includes(scope) ? 0 : ((i < index ? OPENS_ROOM : -OPENS_ROOM) / 2) * (dir.rtl ? -1 : 1))),
    });
  const button = (icon: IconName, label: string, onPress: () => void, testID: string, size = 26): React.JSX.Element => (
    <HeadButton icon={icon} label={label} onPress={onPress} testID={testID} size={size} ink={ink} />
  );
  return (
    <PressAtOnce>
      <Animated.View
        style={[styles.head, { paddingTop: insets.top, flexDirection: dir.row, backgroundColor: ground, opacity: at, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [-spacing.md, 0] }) }] }]}
        pointerEvents={shown ? 'box-none' : 'none'}
        accessibilityElementsHidden={!shown}
        importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
        testID="home-header"
      >
        <ReachGroup gap={0}>
          <View style={[styles.side, { flexDirection: dir.row }]}>{button('plus', t('post.open'), onNew, 'home-plus')}</View>
          {narrowed ? (
            <View style={[styles.middle, room, { flexDirection: dir.row }]}>
              <Pressable
                onPress={narrowed.onOpen}
                accessibilityRole="button"
                accessibilityLabel={t('feed.sortFilter.buttonOn', { what: narrowed.label })}
                testID="home-narrowed"
                style={({ pressed }) => [styles.narrowed, pressed && styles.pressed]}
              >
                <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.scopeText, { color: ink }]}>
                  {narrowed.label}
                </Text>
              </Pressable>
              {button('close', narrowed.clearLabel, narrowed.onClear, 'home-widen', 20)}
            </View>
          ) : (
            <View style={[styles.middle, room, { flexDirection: dir.row }]} accessibilityRole="tablist" accessibilityLabel={t('page.whose')}>
              {scopes ? (
                <WordRuler
                  words={HOME_SCOPES.map(nameOf)}
                  style={[styles.scopeText, { fontSize: fitted(typography.sizes.text, share) }]}
                  maxFontSizeMultiplier={1.2}
                  onWidths={(widths) => setNeeds(widths.reduce((sum, width) => sum + Math.ceil(width), 0))}
                />
              ) : null}
              {scopes
                ? HOME_SCOPES.map((scope, index) => {
                    const on = scopes.value === scope;
                    const opens = on && OPENING.includes(scope);
                    return (
                      <Fragment key={scope}>
                        {index === 0 ? null : <View style={styles.apart} />}
                        <Animated.View style={[styles.place, { transform: [{ translateX: moved(index) }] }]}>
                          <Pressable
                            onPress={() => scopes.onChange(scope)}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: on }}
                            accessibilityHint={opens ? t('feed.sortFilter.button') : undefined}
                            testID={`home-scope-${scope}`}
                            hitSlop={opens && !tight ? OPENS_REACH : undefined}
                            style={({ pressed }) => [styles.scope, close && styles.close, tight && styles.tight, pressed && styles.pressed]}
                          >
                            <View style={styles.word}>
                              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.scopeText, { fontSize: fitted(typography.sizes.text, drawn), color: ink }, !on && styles.quiet]}>
                                {nameOf(scope)}
                              </Text>
                              {opens && !tight ? (
                                <View style={[styles.opens, dir.rtl ? styles.opensLeft : styles.opensRight]}>
                                  <Icon name="chevron-down" size={OPENS} weight="bold" color={ink} />
                                </View>
                              ) : null}
                            </View>
                            {opens && tight ? (
                              <View style={styles.opensUnder}>
                                <Icon name="chevron-down" size={OPENS} weight="bold" color={ink} />
                              </View>
                            ) : null}
                            <View style={[styles.mark, { backgroundColor: ink, opacity: on && !(opens && tight) ? 1 : 0 }]} />
                          </Pressable>
                        </Animated.View>
                      </Fragment>
                    );
                  })
                : null}
            </View>
          )}
          <View style={[styles.side, styles.end, { flexDirection: dir.row }]}>
            {onSearch ? button('search', t('nav.search'), onSearch, 'top-search') : null}
          </View>
        </ReachGroup>
      </Animated.View>
    </PressAtOnce>
  );
}

function HeadButton({ icon, label, onPress, testID, size, ink }: { icon: IconName; label: string; onPress: () => void; testID: string; size: number; ink: string }): React.JSX.Element {
  // The menu the "+" opens comes out of it, on whichever side of the page it stands.
  const { ref: placeRef, note } = usePressOrigin();
  return (
    <Pressable
      ref={placeRef}
      onPress={onPress}
      onPressIn={note}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Icon name={icon} size={size} color={ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.xs },
  // Both ends take the same room, so whose posts stay in the middle of the screen.
  side: { flexGrow: 1, flexShrink: 0, flexBasis: MIN_TOUCH_TARGET, height: HOME_HEADER, alignItems: 'center' },
  end: { justifyContent: 'flex-end' },
  middle: { flexShrink: 1, height: HOME_HEADER, alignItems: 'center', justifyContent: 'center' },
  button: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: pressedDim },
  place: { flexShrink: 1 },
  scope: { height: HOME_HEADER, justifyContent: 'center', alignItems: 'center', paddingHorizontal: AROUND_WORD },
  close: { paddingHorizontal: spacing.sm },
  tight: { paddingHorizontal: spacing.xs },
  // Gives way wholly before a word does: a word that gives up a hair of its room is cut with an ellipsis.
  apart: { width: spacing.md, flexShrink: 1_000_000 },
  narrowed: { flexShrink: 1, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.xs },
  word: { maxWidth: '100%' },
  opens: { position: 'absolute', top: 0, bottom: 0, justifyContent: 'center' },
  opensLeft: { right: '100%', marginRight: OPENS_AFTER },
  opensRight: { left: '100%', marginLeft: OPENS_AFTER },
  opensUnder: { position: 'absolute', bottom: 2 },
  scopeText: { fontSize: fitted(typography.sizes.text, WORD), fontWeight: typography.weights.bold },
  quiet: { opacity: 0.72, fontWeight: typography.weights.semibold },
  mark: { position: 'absolute', bottom: 9, width: 22, height: 3, borderRadius: radii.pill },
});
