import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import {
  GARDEN_KINDS,
  HONEY_PER_FLOWER,
  TREE_CROP_DROPS,
  cropGewherOf,
  gardenPictureOf,
  gardenUse,
  groundOf,
  isTree,
  pictureBox,
  type GardenBox,
  type GardenKey,
  type GardenStage,
  type GardenThingView,
} from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { PickBurst, pictureOf } from './GardenScene';
import { dailyWords, kindAbout, kindNamed, stageWords, towardWords } from './names';
import { HurryLadder, WellFetch, WellStatus } from './WellParts';
import { minutesWords } from './well';

/** How wide a thing's picture is drawn in its sheet, in points. */
const DETAIL_SIDE = 150;
/** How long a button that has done its work takes to fold away. */
const FOLD_MS = 240;
/** A new look rises a little and settles, all within this, or fades in under Reduce Motion. */
const REVEAL_UP_MS = 110;
const REVEAL_DOWN_MS = 170;
const REVEAL_FADE_MS = 220;

/**
 * A thing as it stands in its square, its ground under it, fitted into a square `side` points wide and standing on its
 * foot: a new look often shows in the ground as much as in the thing, a finer bed or a ring round a tree's foot.
 */
export function ThingPicture({ kind, stage, ready, level, side }: { kind: GardenKey; stage: GardenStage; ready: boolean; level: number; side: number }): React.JSX.Element {
  const picture = gardenPictureOf(kind, stage, ready, level);
  const ground = groundOf(kind, stage === 2 ? level : 1);
  const body = pictureBox(picture, 0, ground ? -0.5 : 1.5);
  const floor = ground ? pictureBox(ground, 0, 0) : null;
  const left = Math.min(body.left, floor?.left ?? Infinity);
  const top = Math.min(body.top, floor?.top ?? Infinity);
  const wide = Math.max(body.left + body.width, floor ? floor.left + floor.width : -Infinity) - left;
  const tall = Math.max(body.top + body.height, floor ? floor.top + floor.height : -Infinity) - top;
  const k = side / Math.max(wide, tall);
  // Centred across, and standing on the bottom edge.
  const place = (b: GardenBox) => ({
    position: 'absolute' as const,
    left: (b.left - left) * k + (side - wide * k) / 2,
    top: (b.top - top) * k + (side - tall * k),
    width: b.width * k,
    height: b.height * k,
  });
  return (
    <View style={{ width: side, height: side }} testID={`garden-picture-${picture}`}>
      {ground && floor ? <Image source={pictureOf(ground)} style={place(floor)} accessibilityIgnoresInvertColors /> : null}
      <Image source={pictureOf(picture)} style={place(body)} accessibilityIgnoresInvertColors />
    </View>
  );
}

/**
 * Shows its child while `open`, and when it closes keeps what it last showed a moment longer, folding its height away so
 * the sheet around it shrinks smoothly rather than jumping. `gap` is the space its parent leaves after it.
 */
function Folding({ open, gap, children }: { open: boolean; gap: number; children: React.ReactNode }): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const [was, setWas] = useState(open);
  const [folding, setFolding] = useState(false);
  const [tall, setTall] = useState(0);
  const fold = useRef(new Animated.Value(1)).current;
  const held = useRef(children);
  if (open) held.current = children;
  if (was !== open) {
    setWas(open);
    setFolding(!open && !reduce && tall > 0);
  }
  useEffect(() => {
    if (!folding) return;
    fold.setValue(1);
    const run = Animated.timing(fold, { toValue: 0, duration: FOLD_MS, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    run.start(({ finished }) => finished && setFolding(false));
    return () => run.stop();
  }, [folding, fold]);
  if (!open && !folding) return null;
  const shrinking = folding
    ? {
        overflow: 'hidden' as const,
        pointerEvents: 'none' as const,
        opacity: fold,
        height: fold.interpolate({ inputRange: [0, 1], outputRange: [0, tall] }),
        marginBottom: fold.interpolate({ inputRange: [0, 1], outputRange: [-gap, 0] }),
      }
    : null;
  return (
    <Animated.View style={shrinking} onLayout={folding ? undefined : (e) => setTall(e.nativeEvent.layout.height)}>
      {held.current}
    </Animated.View>
  );
}

/**
 * What a thing is, how far it has come, and what can be done with it now: picking, watering, moving, the shed, and
 * raising it a level for gems once it has grown, with what the next level adds. The well says what a fetch brings and
 * how long it then rests, is fetched here too, and shows what fetching early costs; it never goes to the shed. Raised
 * to a new look, the new picture rises a little and settles. What was just done to it, or why it could not be, is said
 * at the foot, where the eye is.
 */
export function ThingDetail({
  thing,
  water,
  gems,
  busy,
  number,
  bursts,
  revealed,
  builtWith,
  said,
  failed,
  left,
  onFetch,
  onWater,
  onPick,
  onMove,
  onShed,
  onRaise,
}: {
  thing: GardenThingView;
  water: number;
  gems: number;
  busy: string | null;
  number: (n: number) => string;
  /** the sign a pick has just burst out of it, if any */
  bursts: 'gem' | 'gift' | null;
  /** counts up each time it is raised to a new look, which it then shows off */
  revealed: number;
  /** who raised it with the learner, for a thing a circle built */
  builtWith?: readonly string[];
  said: string | null;
  failed: string | null;
  /** milliseconds until the well is full again, 0 when it is; read only for the well */
  left: number;
  onFetch: (pay?: number) => void;
  onWater: () => void;
  onPick: () => void;
  /** missing until moving arrives in the first week, as is `onShed` until the shed does */
  onMove?: () => void;
  onShed?: () => void;
  onRaise: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const named = kindNamed(t, thing.kind);
  const toward = towardWords(t, thing, number);
  const share = thing.toward && thing.toward.of > 0 ? Math.min(1, thing.toward.done / thing.toward.of) : 0;
  const state = stageWords(t, thing);
  const placed = thing.u !== null;
  // A grown tree with gems to pick still drinks toward its next crop; one whose crop waits does not.
  const canWater = placed && thing.toward !== null;
  const harvest = gardenUse(thing.kind) === 'harvest';
  const well = thing.fetch;
  const keepsake = GARDEN_KINDS[thing.kind].family === 'keepsake';
  const hint = (text: string, testID?: string): React.JSX.Element => (
    <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} testID={testID}>
      {text}
    </Text>
  );
  const reduce = useReducedMotion();
  const wide = useRef(new Animated.Value(1)).current;
  const tall = useRef(new Animated.Value(1)).current;
  const rise = useRef(new Animated.Value(0)).current;
  const seen = useRef(new Animated.Value(1)).current;
  // Picked, it gives a little and springs back while what it bore bursts out of it.
  useEffect(() => {
    if (!bursts || reduce) return;
    Animated.sequence([
      Animated.parallel([
        Animated.timing(wide, { toValue: 1.08, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(tall, { toValue: 0.9, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.spring(wide, { toValue: 1, speed: 18, bounciness: 10, useNativeDriver: true }),
        Animated.spring(tall, { toValue: 1, speed: 18, bounciness: 10, useNativeDriver: true }),
      ]),
    ]).start();
  }, [bursts, reduce, wide, tall]);
  // A new look lifts a little and settles; under Reduce Motion it only fades in, travelling nowhere.
  useEffect(() => {
    if (revealed === 0) return;
    if (reduce) {
      seen.setValue(0);
      Animated.timing(seen, { toValue: 1, duration: REVEAL_FADE_MS, useNativeDriver: true }).start();
      return;
    }
    rise.setValue(0);
    Animated.sequence([
      Animated.timing(rise, { toValue: 1, duration: REVEAL_UP_MS, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: REVEAL_DOWN_MS, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
    ]).start();
  }, [revealed, reduce, rise, seen]);

  const raise = thing.raise;
  const raising = !keepsake && thing.top > 1;
  const short = raise ? Math.max(0, raise.gewher - gems) : 0;
  const per = (key: 'garden.raise.gems' | 'garden.raise.drops', more: number): string => (more === 1 ? t(`${key}.one`) : t(key, { count: number(more) }));
  const adds = raise ? (raise.of === 'gewher' ? per('garden.raise.gems', raise.more) : raise.of === 'water' ? per('garden.raise.drops', raise.more) : t('garden.raise.finer')) : null;
  const minutes = (n: number): string => minutesWords(t, n, number);
  return (
    <View style={styles.detail} testID="garden-detail">
      {/* The burst plays here, where the eye is, rather than on the garden behind the sheet. */}
      <View style={styles.figure}>
        <Animated.View
          style={[
            styles.lifted,
            {
              opacity: seen,
              transform: [
                { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) },
                { scale: rise.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) },
                { scaleX: wide },
                { scaleY: tall },
              ],
            },
          ]}
        >
          <ThingPicture kind={thing.kind} stage={thing.stage} ready={thing.ready} level={thing.level} side={DETAIL_SIDE} />
        </Animated.View>
        {bursts && !reduce ? (
          <View style={styles.burst} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="garden-detail-burst">
            <PickBurst kind={bursts} width={DETAIL_SIDE} />
          </View>
        ) : null}
      </View>
      {named.meaning || state ? <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{[named.meaning, state].filter(Boolean).join(' · ')}</Text> : null}
      {/* The well is neither: it is the garden's water, which its own lines below say. */}
      {thing.kind !== 'well' ? (
        <View style={[styles.use, { flexDirection: dir.row, backgroundColor: harvest ? colors.accentSoft : colors.controlTrack }]} testID="garden-use">
          {harvest ? <Icon name="gem" size={14} /> : null}
          <Text style={[styles.useText, { color: harvest ? colors.textPrimary : colors.textSecondary }]}>{harvest ? t('garden.use.harvest') : t('garden.use.decoration')}</Text>
        </View>
      ) : null}
      <Text style={[styles.line, dir.text, { color: colors.textPrimary }]}>{kindAbout(t, thing.kind)}</Text>
      {builtWith && builtWith.length > 0 ? hint(t('garden.builtWith', { names: builtWith.join(', ') }), 'garden-built-with') : null}
      {toward && thing.toward ? (
        <View style={styles.progress}>
          <View
            style={[styles.bar, { backgroundColor: colors.controlTrack }]}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={toward}
            accessibilityValue={{ min: 0, max: thing.toward.of, now: thing.toward.done }}
          >
            <View style={[styles.barFill, { width: `${share * 100}%`, backgroundColor: colors.success }]} />
          </View>
          <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{toward}</Text>
        </View>
      ) : null}
      {well ? hint(t('garden.well.each', { count: number(well.drops), time: minutes(well.rest) }), 'garden-well-each') : null}
      {thing.watered ? hint(t('garden.byWell')) : null}
      {harvest ? hint(dailyWords(t, thing, number)) : null}
      {thing.kind === 'beehive' ? hint(t('garden.hive.flowers', { count: number(HONEY_PER_FLOWER) })) : null}
      {isTree(thing.kind) && !thing.ready ? hint(t('garden.tree.bears', { count: number(TREE_CROP_DROPS) })) : null}
      {isTree(thing.kind) && cropGewherOf(thing.kind) > 0 ? hint(t('garden.tree.cropGems', { count: number(cropGewherOf(thing.kind)) })) : null}

      {raising ? (
        <View style={[styles.raise, { backgroundColor: colors.surface }]} testID="garden-raise-box">
          <Text style={[styles.level, dir.text, { color: colors.textPrimary }]} testID="garden-level">
            {t('garden.level', { level: number(thing.level), top: number(thing.top) })}
          </Text>
          {!raise ? (
            hint(t('garden.raise.top'), 'garden-raise-top')
          ) : thing.stage < 2 ? (
            hint(t('garden.raise.growing'), 'garden-raise-growing')
          ) : (
            <>
              {adds ? hint(adds, 'garden-raise-adds') : null}
              {raise.rest ? hint(t('garden.raise.rest', { time: minutes(raise.rest) }), 'garden-raise-rest') : null}
              {raise.looks ? hint(t('garden.raise.newLook'), 'garden-raise-looks') : null}
              {raise.reach === 'corners' ? hint(t('garden.raise.corners')) : raise.reach === 'twice' ? hint(t('garden.raise.twice')) : null}
              <ClayButton
                label={t('garden.raise', { count: number(raise.gewher) })}
                icon="gem"
                variant="outline"
                busy={busy === `raise:${thing.id}`}
                disabled={short > 0}
                // Gems are never bought: the way to more is learning.
                whyDisabled={t('gems.short', { count: number(short) })}
                onPress={onRaise}
                testID="garden-raise"
              />
            </>
          )}
        </View>
      ) : keepsake ? (
        hint(t('garden.raise.keepsake'))
      ) : null}

      <View style={styles.actions}>
        {well ? (
          <>
            <WellStatus left={left} drops={well.drops} number={number} />
            <WellFetch left={left} water={water} gems={gems} busy={busy === 'fetch'} number={number} onFetch={onFetch} />
          </>
        ) : null}
        <Folding open={thing.ready && !well} gap={spacing.sm}>
          <ClayButton
            label={thing.pays > 0 ? t(thing.pays === 1 ? 'garden.harvest.one' : 'garden.harvest', { count: number(thing.pays) }) : t('garden.pickCrop')}
            icon={thing.pays > 0 ? 'gem' : 'gift'}
            tone="primary"
            size="large"
            busy={busy === `harvest:${thing.id}`}
            onPress={onPick}
            testID="garden-pick"
          />
        </Folding>
        {canWater ? (
          <ClayButton
            label={t('garden.waterThis')}
            tone={thing.ready ? 'neutral' : 'primary'}
            busy={busy === `water:${thing.id}`}
            disabled={water === 0}
            whyDisabled={t('garden.pour.none')}
            onPress={onWater}
            testID="garden-water-this"
          />
        ) : null}
        {onMove || (onShed && placed && !well) ? (
          <View style={[styles.row, { flexDirection: dir.row }]}>
            {onMove ? <ClayButton label={placed ? t('garden.move') : t('garden.place')} variant="outline" style={styles.grow} onPress={onMove} testID="garden-move" /> : null}
            {/* The well every garden is given stays in it. */}
            {onShed && placed && !well ? (
              <ClayButton label={t('garden.toShed')} variant="outline" style={styles.grow} busy={busy === `move:${thing.id}`} onPress={onShed} testID="garden-to-shed" />
            ) : null}
          </View>
        ) : null}
      </View>
      {well ? <HurryLadder rest={well.rest} left={left} number={number} /> : null}
      {said ? (
        <Text style={[styles.line, styles.center, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" testID="garden-detail-said">
          {said}
        </Text>
      ) : null}
      {failed ? (
        <Text style={[styles.line, styles.center, { color: colors.danger }]} accessibilityRole="alert" testID="garden-detail-failed">
          {failed}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  detail: { gap: spacing.ms },
  line: { fontSize: typography.sizes.text },
  center: { textAlign: 'center' },
  grow: { flex: 1 },
  actions: { gap: spacing.sm },
  row: { gap: spacing.sm },
  use: { alignSelf: 'center', alignItems: 'center', gap: spacing.xs, paddingVertical: 2, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  useText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  figure: { width: DETAIL_SIDE, height: DETAIL_SIDE, alignSelf: 'center' },
  lifted: { width: DETAIL_SIDE, height: DETAIL_SIDE, transformOrigin: '50% 90%' },
  // A line across the picture's middle that the burst rises from, drawn half again as large as on the garden.
  burst: { position: 'absolute', left: 0, top: DETAIL_SIDE * 0.42, width: DETAIL_SIDE, height: 0, pointerEvents: 'none', transform: [{ scale: 1.5 }] },
  progress: { gap: spacing.xs },
  bar: { height: 10, borderRadius: radii.pill, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radii.pill },
  raise: { gap: spacing.sm, padding: spacing.ms, borderRadius: radii.lg },
  level: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
