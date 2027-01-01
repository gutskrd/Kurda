import { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import {
  GARDEN_WATER_MOST,
  HONEY_PER_FLOWER,
  TREE_CROP_DROPS,
  cropGewherOf,
  gardenPictureOf,
  gardenUse,
  groundOf,
  isTree,
  lookLevelsOf,
  lookNumber,
  pictureBox,
  type GardenBox,
  type GardenKey,
  type GardenRaise,
  type GardenStage,
  type GardenThingLevel,
  type GardenThingView,
} from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { sideBySide } from '../i18n/format';
import { useClock } from '../i18n/useClock';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { PickBurst, pictureOf } from './GardenScene';
import { dailyWords, kindAbout, kindNamed, stageWords, towardWords } from './names';
import { WellStatus } from './WellParts';
import { minutesWords, waitWords, type WellWait } from './well';
import { useLastWhile } from '../theme/useLastWhile';

/** How wide a thing's picture is drawn in its sheet, in points. */
const DETAIL_SIDE = 150;
/** The pictures of the finer look on offer, and of the looks it has reached. */
const FINER_SIDE = 64;
const LOOK_SIDE = 40;
/** Up to this many buckets are drawn a drop each, which reads without a number. */
const DROPS_DRAWN = 8;
/** How long a button that has done its work takes to fold away. */
const FOLD_MS = 240;
/** A new look rises a little and settles, all within this, or fades in under Reduce Motion. */
const REVEAL_UP_MS = 110;
const REVEAL_DOWN_MS = 170;
const REVEAL_FADE_MS = 220;

/** A thing and the ground under it, and the box that holds them both. */
function standing(kind: GardenKey, stage: GardenStage, ready: boolean, level: number) {
  const picture = gardenPictureOf(kind, stage, ready, level);
  const ground = groundOf(kind, stage === 2 ? level : 1);
  const body = pictureBox(picture, 0, ground ? -0.5 : 1.5);
  const floor = ground ? pictureBox(ground, 0, 0) : null;
  const left = Math.min(body.left, floor?.left ?? Infinity);
  const top = Math.min(body.top, floor?.top ?? Infinity);
  const wide = Math.max(body.left + body.width, floor ? floor.left + floor.width : -Infinity) - left;
  const tall = Math.max(body.top + body.height, floor ? floor.top + floor.height : -Infinity) - top;
  return { picture, ground, body, floor, left, top, wide, tall };
}

/** How tall a kind ever stands when fitted to `side`, so a card has no empty room over a low bed and keeps its height as the thing grows. */
const tallest = (kind: GardenKey, side: number): number =>
  Math.max(
    ...([0, 1, 2] as const).flatMap((stage) =>
      (stage === 2 ? lookLevelsOf(kind) : [1]).map((level) => {
        const { wide, tall } = standing(kind, stage, false, level);
        return (tall * side) / Math.max(wide, tall);
      }),
    ),
  );

/**
 * A thing as it stands in its square, its ground under it, fitted into a square `side` points wide and standing on its
 * foot: a new look often shows in the ground as much as in the thing, a finer bed or a ring round a tree's foot.
 * `height` is the room it takes, when less than the square.
 */
export function ThingPicture({
  kind,
  stage,
  ready,
  level,
  side,
  height = side,
}: {
  kind: GardenKey;
  stage: GardenStage;
  ready: boolean;
  level: number;
  side: number;
  height?: number;
}): React.JSX.Element {
  const { picture, ground, body, floor, left, top, wide, tall } = standing(kind, stage, ready, level);
  const k = side / Math.max(wide, tall);
  // Centred across, and standing on the bottom edge.
  const place = (b: GardenBox) => ({
    position: 'absolute' as const,
    left: (b.left - left) * k + (side - wide * k) / 2,
    top: (b.top - top) * k + (height - tall * k),
    width: b.width * k,
    height: b.height * k,
  });
  return (
    <View style={{ width: side, height }} testID={`garden-picture-${picture}`}>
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
  const fold = useAnimated(1);
  const held = useLastWhile(open, children);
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
      {held}
    </Animated.View>
  );
}

/** How far a thing has come, to see rather than read: a drop for each bucket, or a bar with the count where there are many. */
function Growing({ done, of, label, number }: { done: number; of: number; label: string; number: (n: number) => string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View
      style={[styles.growing, { flexDirection: dir.row }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: of, now: done }}
      testID="garden-growing"
    >
      {of <= DROPS_DRAWN ? (
        Array.from({ length: of }, (_, i) => (i < done ? <Icon key={i} name="water" size={22} /> : <Icon key={i} name="drop-fill" size={22} color={colors.controlTrack} />))
      ) : (
        <>
          <Icon name="water" size={22} />
          <View style={[styles.bar, { backgroundColor: colors.meterTrack, flexDirection: dir.row }]}>
            <View style={[styles.barFill, { width: `${of > 0 ? Math.min(1, done / of) * 100 : 0}%`, backgroundColor: colors.success }, dir.rtl && styles.barFillEnd]} />
          </View>
          <Text style={[styles.line, styles.figures, { color: colors.textSecondary }]}>{`${number(done)}/${number(of)}`}</Text>
        </>
      )}
    </View>
  );
}

/** The looks a thing has reached, small under its picture: a tap puts one on, the one it wears is ringed. */
function LooksReached({ thing, reached, number, onWear }: { thing: GardenThingView; reached: GardenThingLevel; number: (n: number) => string; onWear: (level: GardenThingLevel) => void }): React.JSX.Element | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const levels = lookLevelsOf(thing.kind).filter((l) => l <= reached);
  if (levels.length < 2) return null;
  const now = lookNumber(thing.kind, thing.level).look;
  return (
    <ReachGroup gap={spacing.sm}>
      <View style={[styles.looks, { flexDirection: dir.row }]} accessibilityRole="radiogroup" testID="garden-looks-reached">
        {levels.map((level) => {
          const { look, of } = lookNumber(thing.kind, level);
          return (
            <PressableScale
              key={level}
              onPress={() => {
                if (look !== now) onWear(level);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: look === now }}
              aria-checked={look === now}
              accessibilityLabel={t('garden.level', { level: number(look), top: number(of) })}
              style={[styles.look, { backgroundColor: colors.surface, borderColor: look === now ? colors.accent : 'transparent' }]}
              testID={`garden-look-${look}`}
            >
              <ThingPicture kind={thing.kind} stage={thing.stage} ready={false} level={level} side={LOOK_SIDE} />
            </PressableScale>
          );
        })}
      </View>
    </ReachGroup>
  );
}

/** The next finer look: how it looks now, how it would look with what that adds, and the one price. */
function FinerLook({
  thing,
  reached,
  raise,
  gems,
  busy,
  leads,
  number,
  onRaise,
}: {
  thing: GardenThingView;
  reached: GardenThingLevel;
  raise: GardenRaise;
  gems: number;
  busy: boolean;
  /** Nothing else waits to be done with it, so this is the green button. */
  leads: boolean;
  number: (n: number) => string;
  onRaise: () => void;
}): React.JSX.Element {
  const { t, digits } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const short = Math.max(0, raise.gewher - gems);
  const adds =
    raise.of === 'gewher' ? t('garden.raise.gewher', { count: number(raise.more) }) : raise.of === 'water' ? t('garden.raise.water', { count: number(raise.more) }) : t('garden.raise.look');
  return (
    <View style={[styles.finer, { flexDirection: dir.row, backgroundColor: colors.surface }]} testID="garden-raise-box">
      <View style={[styles.grow, styles.change, { flexDirection: dir.row }]} accessible accessibilityLabel={adds} testID="garden-raise-adds">
        <ThingPicture kind={thing.kind} stage={thing.stage} ready={false} level={reached} side={FINER_SIDE} />
        <Icon name="chevron-right" size={18} color={colors.textSecondary} style={dir.flip} />
        <View>
          <ThingPicture kind={thing.kind} stage={thing.stage} ready={false} level={raise.to} side={FINER_SIDE} />
          {raise.of === 'look' ? null : (
            <View style={[styles.adds, { flexDirection: dir.row, backgroundColor: colors.panel }]}>
              <Text style={[styles.line, styles.figures, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                {digits(`+${number(raise.more)}`)}
              </Text>
              <Icon name={raise.of === 'gewher' ? 'gem' : 'water'} size={14} />
            </View>
          )}
        </View>
      </View>
      <ClayButton
        label={number(raise.gewher)}
        accessibilityLabel={t('garden.raise.named', { name: kindNamed(t, thing.kind).name, count: number(raise.gewher) })}
        icon="gem"
        tone={leads && short === 0 ? 'primary' : 'neutral'}
        variant={leads && short === 0 ? 'solid' : 'outline'}
        busy={busy}
        disabled={short > 0}
        // Gems are never bought: the way to more is learning.
        whyDisabled={t('gems.short', { count: number(short) })}
        onPress={onRaise}
        testID="garden-raise"
      />
    </View>
  );
}

/**
 * One thing of the garden: its picture, the one fact that matters now, and one green button for what can be done now,
 * picking, fetching or watering. Under it the next finer look, shown as it is and as it would be with one price, and
 * the looks already reached, any of which it can wear again. Everything else there is to know waits behind the
 * question mark. What was just done to it, or why it could not be, is said at the foot, where the eye is.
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
  filled,
  wait,
  onFetch,
  onWater,
  onPick,
  onMove,
  onShed,
  onRaise,
  onWear,
}: {
  thing: GardenThingView;
  water: number;
  gems: number;
  busy: string | null;
  number: (n: number) => string;
  /** the sign a pick has just burst out of it, if any */
  bursts: 'gem' | 'gift' | null;
  /** counts up each time it is given a finer look, which it then shows off */
  revealed: number;
  /** who raised it with the learner, for a thing a circle built */
  builtWith?: readonly string[];
  said: string | null;
  failed: string | null;
  /** whether the well is full, and the wait it counts down until then */
  filled: boolean;
  wait: WellWait;
  onFetch: () => void;
  onWater: () => void;
  onPick: () => void;
  /** missing until moving arrives in the first week, as is `onShed` until the shed does */
  onMove?: () => void;
  onShed?: () => void;
  onRaise: () => void;
  onWear: (level: GardenThingLevel) => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [more, setMore] = useState(false);
  const named = kindNamed(t, thing.kind);
  const toward = towardWords(t, thing, number);
  const state = stageWords(t, thing);
  const placed = thing.u !== null;
  const harvest = gardenUse(thing.kind) === 'harvest';
  const well = thing.fetch;
  const reached = thing.reached ?? thing.level;
  const minutes = (n: number): string => minutesWords(t, n, number);
  const reduce = useReducedMotion();
  const wide = useAnimated(1);
  const tall = useAnimated(1);
  const rise = useAnimated(0);
  const seen = useAnimated(1);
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

  const about = kindAbout(t, thing.kind);
  const built = builtWith && builtWith.length > 0 ? t('garden.builtWith', { names: builtWith.join(', ') }) : null;
  const daily = harvest ? dailyWords(t, thing, number) : null;
  const grows = toward && thing.toward && !thing.ready ? { ...thing.toward, label: toward } : null;
  // What waits to be picked says so on its button, and what grows shows how far it has come, so neither needs a sentence.
  const fact = well || thing.ready || grows ? null : (daily ?? built ?? about);
  const raise = thing.stage === 2 ? thing.raise : null;
  const facts = [
    about,
    built,
    well ? t('garden.well.each', { count: number(well.drops), time: minutes(well.rest) }) : null,
    // What the look to come would bring is said as that, or it reads as what the well does now.
    ...[raise?.rest ? t('garden.raise.rest', { time: minutes(raise.rest) }) : null, raise?.reach === 'corners' ? t('garden.raise.corners') : raise?.reach === 'twice' ? t('garden.raise.twice') : null].map(
      (what) => (what ? t('garden.raise.then', { what }) : null),
    ),
    thing.watered ? t('garden.byWell') : null,
    daily,
    thing.kind === 'beehive' ? t('garden.hive.flowers', { count: number(HONEY_PER_FLOWER) }) : null,
    isTree(thing.kind) && !thing.ready ? t('garden.tree.bears', { count: number(TREE_CROP_DROPS) }) : null,
    isTree(thing.kind) && cropGewherOf(thing.kind) > 0 ? t('garden.tree.cropGems', { count: number(cropGewherOf(thing.kind)) }) : null,
  ].filter((x): x is string => x !== null && x !== fact);
  // A grown tree with gems to pick still drinks toward its next crop, once they are picked.
  const does = well ? (filled ? 'fetch' : null) : thing.ready ? 'pick' : placed && thing.toward !== null ? 'water' : null;
  const fillsIn = useClock((now) => (!well && !filled && wait.readyIn !== null ? t('garden.well.in', { time: waitWords(t, Math.max(0, wait.readyIn - (now - wait.at)), number) }) : null));
  const button =
    does === 'fetch' ? (
      <ClayButton
        label={t('garden.well.fetch')}
        icon="water"
        tone="primary"
        size="large"
        busy={busy === 'fetch'}
        // A store with no room left takes nothing in, so the well waits until some is poured.
        disabled={water >= GARDEN_WATER_MOST}
        whyDisabled={t('garden.well.store')}
        onPress={onFetch}
        testID="garden-fetch"
      />
    ) : does === 'pick' ? (
      <ClayButton
        label={thing.pays > 0 ? t(thing.pays === 1 ? 'garden.harvest.one' : 'garden.harvest', { count: number(thing.pays) }) : t('garden.pickCrop')}
        icon={thing.pays > 0 ? 'gem' : 'gift'}
        tone="primary"
        size="large"
        busy={busy === `harvest:${thing.id}`}
        onPress={onPick}
        testID="garden-pick"
      />
    ) : does === 'water' ? (
      <ClayButton
        label={t('garden.waterThis')}
        icon="water"
        tone="primary"
        size="large"
        // What was just picked is still on its way, so a second tap on the same spot does not pour.
        busy={busy === `water:${thing.id}` || busy === `harvest:${thing.id}`}
        disabled={water === 0}
        // An empty well has nothing to fetch, so it says when it fills instead of sending anybody there.
        whyDisabled={fillsIn ?? t('garden.pour.none')}
        onPress={onWater}
        testID="garden-water-this"
      />
    ) : null;
  return (
    <View style={styles.detail} testID="garden-detail">
      <View>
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
            <ThingPicture kind={thing.kind} stage={thing.stage} ready={thing.ready} level={thing.level} side={DETAIL_SIDE} height={tallest(thing.kind, DETAIL_SIDE)} />
          </Animated.View>
          {bursts && !reduce ? (
            <View style={styles.burst} {...decorative()} testID="garden-detail-burst">
              <PickBurst kind={bursts} width={DETAIL_SIDE} />
            </View>
          ) : null}
        </View>
        {facts.length > 0 ? (
          <PressableScale
            onPress={() => setMore((m) => !m)}
            accessibilityRole="button"
            accessibilityLabel={t('garden.facts')}
            accessibilityState={{ expanded: more }}
            style={[styles.ask, dir.rtl ? styles.askLeft : styles.askRight, { backgroundColor: more ? colors.controlTrack : colors.surface }]}
            testID="garden-ask"
          >
            <Icon name="question" size={22} color={colors.textSecondary} />
          </PressableScale>
        ) : null}
      </View>
      <LooksReached thing={thing} reached={reached} number={number} onWear={onWear} />
      {named.meaning || state ? <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{sideBySide([named.meaning, state], locale)}</Text> : null}
      {well ? <WellStatus wait={wait} drops={well.drops} number={number} /> : null}
      {grows ? <Growing done={grows.done} of={grows.of} label={grows.label} number={number} /> : null}
      {fact ? (
        <Text style={[styles.line, styles.center, { color: colors.textPrimary }]} testID="garden-fact">
          {fact}
        </Text>
      ) : null}
      {more ? (
        <View style={[styles.facts, { backgroundColor: colors.surface }]} testID="garden-facts">
          {facts.map((words) => (
            <Text key={words} style={[styles.line, dir.text, { color: colors.textSecondary }]}>
              {words}
            </Text>
          ))}
        </View>
      ) : null}

      <Folding open={button !== null} gap={spacing.ms}>
        {button}
      </Folding>
      {raise ? <FinerLook thing={thing} reached={reached} raise={raise} gems={gems} busy={busy === `raise:${thing.id}`} leads={does === null} number={number} onRaise={onRaise} /> : null}
      {onMove || (onShed && placed && !well) ? (
        <View style={[styles.row, { flexDirection: dir.row }]}>
          {onMove ? <ClayButton label={placed ? t('garden.move') : t('garden.place')} variant="outline" style={styles.grow} onPress={onMove} testID="garden-move" /> : null}
          {/* The well every garden is given stays in it. */}
          {onShed && placed && !well ? (
            <ClayButton label={t('garden.toShed')} variant="outline" style={styles.grow} busy={busy === `move:${thing.id}`} onPress={onShed} testID="garden-to-shed" />
          ) : null}
        </View>
      ) : null}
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
  figures: { fontVariant: ['tabular-nums'], fontWeight: typography.weights.semibold },
  center: { textAlign: 'center' },
  grow: { flex: 1 },
  row: { gap: spacing.sm },
  figure: { width: DETAIL_SIDE, alignSelf: 'center' },
  lifted: { width: DETAIL_SIDE, transformOrigin: '50% 90%' },
  // A line across the picture's middle that the burst rises from, drawn half again as large as on the garden.
  burst: { position: 'absolute', left: 0, bottom: DETAIL_SIDE * 0.58, width: DETAIL_SIDE, height: 0, pointerEvents: 'none', transform: [{ scale: 1.5 }] },
  ask: { position: 'absolute', top: 0, width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  askRight: { right: 0 },
  askLeft: { left: 0 },
  looks: { justifyContent: 'center', gap: spacing.sm },
  look: { width: LOOK_SIDE + spacing.sm, height: LOOK_SIDE + spacing.sm, borderRadius: radii.md, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  growing: { minHeight: 24, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  bar: { flex: 1, height: 10, borderRadius: radii.pill, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radii.pill },
  barFillEnd: { alignSelf: 'flex-end' },
  facts: { gap: spacing.sm, padding: spacing.ms, borderRadius: radii.lg },
  finer: { alignItems: 'center', gap: spacing.sm, padding: spacing.ms, borderRadius: radii.lg },
  change: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  // What the finer look adds sits on its picture's foot.
  adds: { position: 'absolute', bottom: -spacing.xs, alignSelf: 'center', alignItems: 'center', gap: 2, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
});
