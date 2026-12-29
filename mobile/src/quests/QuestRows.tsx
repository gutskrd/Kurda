import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { holdsAmount, justDone, type ChestHolds, type QuestRow } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { PotionArt } from '../hearts/art';
import { haptic } from '../feedback/haptics';
import { formatCompact, formatNumber, outOf } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { springTo, timing, useCountUp } from '../theme/animate';
import { ConfettiBurst } from '../theme/CelebrationParts';
import { duration } from '../theme/motion';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { ChestArt } from './ChestArt';
import { QUEST_WORDS } from './model';

/** When the first bar starts to fill, and how far behind it each one after starts. */
const FILL_AT_MS = 350;
const FILL_STAGGER_MS = 260;
const FILL_MS = 700;
/** How high a finished quest's row lifts, and how much it grows. */
const LIFT = 3;
const LIFT_SCALE = 1.02;
const CHEST = 46;

/**
 * Today's quests, one row each: what it asks, a thick progress bar with the count on it, and its chest at the
 * bar's end.
 *
 * With `play`, each bar moves in turn from where the session found it to where it left it, the count climbing; a
 * quest just finished lifts, gains a gold edge and throws sparks from its chest. With `arrive`, bars fill from
 * empty in turn as the list opens (first view today). Under Reduce Motion bars are static. A finished quest has
 * the gold edge; an openable chest knocks now and then with light at its seam (ChestArt's `shine`); an opened chest shows open.
 * A chest not yet opened says what it holds over its end of the bar.
 */
export function QuestRows({ rows, play = false, arrive = false }: { rows: readonly QuestRow[]; play?: boolean; arrive?: boolean }): React.JSX.Element {
  // Whether the list is arriving is fixed at mount, so a bar mid-fill is not reset by a changed prop.
  const arriving = useRef(arrive).current;
  // The bars that move take their turns; the rest wait for nothing.
  let turn = 0;
  return (
    <View style={styles.list}>
      {rows.map((row) => {
        const moves = play ? row.to > row.from : arriving && row.to > 0;
        const delay = moves ? FILL_AT_MS + turn++ * FILL_STAGGER_MS : 0;
        return <Row key={row.id} row={row} play={play && moves} arrive={arriving && moves} delayMs={delay} />;
      })}
    </View>
  );
}

/** Items joined as a list without a joining word, or with commas where the engine has no list format. */
function unitList(items: readonly string[], locale: string): string {
  try {
    const formats = Intl as unknown as { ListFormat?: new (locale: string, options: { type: 'unit' }) => { format(items: readonly string[]): string } };
    if (formats.ListFormat) return new formats.ListFormat(locale, { type: 'unit' }).format(items);
  } catch {
    // An older engine has no list format; the commas below are enough.
  }
  return items.join(', ');
}

/** What a chest holds as a sentence for the row's label: gems, Zêr for a member, a potion in the better chests. */
function useHoldsSaid(): (holds: ChestHolds) => string {
  const { t, locale } = useI18n();
  const number = (n: number) => formatNumber(n, locale);
  const spoken = ([low, high]: readonly [number, number]) => (low === high ? number(low) : t('quests.holds.range', { low: number(low), high: number(high) }));
  return (holds) =>
    t('quests.holds.say', {
      items: unitList(
        [
          t('quests.holds.gems', { amount: spoken(holds.gems) }),
          ...(holds.zer ? [t('quests.holds.zer', { amount: spoken(holds.zer) })] : []),
          ...(holds.potion ? [t('quests.holds.potion')] : []),
        ],
        locale,
      ),
    });
}

/** What a chest holds, drawn small: each amount a range, or for anyone not known to be an adult the one amount they get. */
function HoldsLine({ holds }: { holds: ChestHolds }): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const dir = useDirection();
  const number = (n: number) => formatNumber(n, locale);
  const amount = (pair: readonly [number, number], picture: 'gem' | 'coin') => (
    <View style={[styles.hold, { flexDirection: dir.row }]}>
      <Icon name={picture} size={16} />
      <Text style={[styles.holdText, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3}>
        {holdsAmount(pair, number)}
      </Text>
    </View>
  );
  return (
    <View style={[styles.holds, { flexDirection: dir.row }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="quest-holds">
      {amount(holds.gems, 'gem')}
      {holds.zer ? amount(holds.zer, 'coin') : null}
      {holds.potion ? <PotionArt size={22} testID="quest-holds-potion" /> : null}
    </View>
  );
}

function Row({ row, play, arrive, delayMs }: { row: QuestRow; play: boolean; arrive: boolean; delayMs: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const holdsSaid = useHoldsSaid();
  const moving = (play || arrive) && !reduce;
  // Where the bar starts: before the session, at nothing as the list opens, or where it stands.
  const from = !moving ? row.to : play ? row.from : 0;
  const share = (n: number) => Math.min(1, n / Math.max(1, row.target));
  const fill = useRef(new Animated.Value(share(from))).current;
  const lift = useRef(new Animated.Value(justDone(row) && play && !reduce ? 0 : 1)).current;
  const sparks = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  const count = useCountUp(row.to, { from, delayMs, ms: FILL_MS });
  const finished = row.to >= row.target;
  // Finished by the session just done: the lift, the sparks and the knock are for that moment alone.
  const fresh = justDone(row) && play && !reduce;

  // Once for these numbers; the rest is read as it stands then.
  const fillTo = useEffectEvent(() => {
    if (!moving) {
      fill.setValue(share(row.to));
      lift.setValue(1);
      // Under Reduce Motion a quest the session just finished is still felt, at once.
      if (reduce && play && justDone(row)) haptic('tap');
      return;
    }
    const steps: Animated.CompositeAnimation[] = [timing(fill, share(row.to), FILL_MS, { delay: delayMs })];
    if (fresh) {
      steps.push(Animated.parallel([springTo(lift, 1, 'bouncy'), timing(sparks, 1, duration.celebrate)]));
    }
    const run = Animated.sequence(steps);
    // Felt as the bar arrives at the end, once.
    const felt = fresh ? setTimeout(() => haptic('tap'), delayMs + FILL_MS) : null;
    run.start();
    return () => {
      run.stop();
      if (felt) clearTimeout(felt);
    };
  });
  useEffect(() => fillTo(), [moving, row.from, row.to, row.target, delayMs]);

  // The fill slides in from the reading side, as every bar's fill does.
  const translateX = fill.interpolate({ inputRange: [0, 1], outputRange: [dir.rtl ? width : -width, 0] });
  const raised = {
    transform: [
      { translateY: finished ? lift.interpolate({ inputRange: [0, 1], outputRange: [0, -LIFT] }) : 0 },
      { scale: finished ? lift.interpolate({ inputRange: [0, 1], outputRange: [1, LIFT_SCALE] }) : 1 },
    ],
  };
  const words = t(QUEST_WORDS[row.kind], { count: formatNumber(row.target, locale) });
  const progress = t('quests.progress', { done: formatNumber(row.to, locale), target: formatNumber(row.target, locale) });
  const state = row.claimable ? `, ${t('quests.ready')}` : row.claimed ? `, ${t('quests.opened')}` : '';
  const holds = row.holds && !row.claimed ? row.holds : null;
  /*
   * The count is drawn twice, grey on the track and dark on the gold fill (held still as the fill slides), so
   * each part reads on what lies under it.
   */
  const held = fill.interpolate({ inputRange: [0, 1], outputRange: [dir.rtl ? -width : width, 0] });
  // Short once large (1.2K / 1.5K), so the count fits on the bar; the row's label says it whole.
  const counted = outOf(formatCompact(count, locale), formatCompact(row.target, locale));

  return (
    <Animated.View
      style={[styles.row, { backgroundColor: colors.surface }, raised]}
      accessible
      accessibilityLabel={`${words}: ${progress}${state}${holds ? `. ${holdsSaid(holds)}` : ''}`}
      testID={`quest-${row.id}`}
    >
      {finished ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.glow, { borderColor: colors.gold, shadowColor: colors.gold, opacity: lift }]}
        />
      ) : null}
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Text style={[styles.words, dir.text, { color: finished ? colors.goldText : colors.textPrimary }]}>{words}</Text>
        {holds ? <HoldsLine holds={holds} /> : null}
      </View>
      <View style={[styles.barLine, { flexDirection: dir.row }]}>
        <View style={[styles.track, { backgroundColor: colors.meterTrack }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          <Text style={[styles.count, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3}>
            {counted}
          </Text>
          <Animated.View style={[styles.fill, { backgroundColor: colors.gold, opacity: width > 0 ? 1 : 0, transform: [{ translateX }] }]}>
            <Animated.View style={[styles.onFill, { width, transform: [{ translateX: held }] }]}>
              <Text style={[styles.count, { color: colors.textOnGold }]} maxFontSizeMultiplier={1.3}>
                {counted}
              </Text>
            </Animated.View>
          </Animated.View>
        </View>
        <View style={[styles.chest, dir.rtl ? styles.chestRtl : null]}>
          {fresh ? <ConfettiBurst progress={sparks} count={8} seed={row.target * 13 + row.to} colours={[colors.gold, '#FFE16A', '#FFBD1F']} reach={44} /> : null}
          <ChestArt tier={row.chest} size={CHEST} open={row.claimed} shine={row.claimable} testID="quest-chest" />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { alignSelf: 'stretch', gap: spacing.ms },
  row: { borderRadius: radii.lg, paddingTop: spacing.md, paddingBottom: spacing.sm + 2, paddingHorizontal: spacing.md, gap: spacing.sm },
  glow: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.lg,
    borderWidth: 2,
    shadowOpacity: 0.55,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  head: { alignItems: 'flex-start', gap: spacing.ms },
  words: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // What the chest holds sits at the far end, over the chest.
  holds: { flexShrink: 0, alignItems: 'center', gap: spacing.sm },
  hold: { alignItems: 'center', gap: 3 },
  holdText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  barLine: { alignItems: 'center' },
  track: { flex: 1, height: 20, borderRadius: radii.pill, overflow: 'hidden', justifyContent: 'center' },
  fill: { ...StyleSheet.absoluteFill, borderRadius: radii.pill, overflow: 'hidden' },
  onFill: { position: 'absolute', top: 0, bottom: 0, left: 0, justifyContent: 'center' },
  count: { textAlign: 'center', includeFontPadding: false, fontSize: typography.sizes.text, lineHeight: 20, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  // The chest sits over the end of its bar, as a prize at the finish.
  chest: { marginStart: -spacing.sm - 2, alignItems: 'center', justifyContent: 'center' },
  chestRtl: { marginStart: 0, marginEnd: -spacing.sm - 2 },
});
