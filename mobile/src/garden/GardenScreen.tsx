import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import {
  HONEY_PER_FLOWER,
  TREE_CROP_DROPS,
  gardenNextStep,
  gardenPictureOf,
  gardenUse,
  isTree,
  type GardenAnswer,
  type GardenKey,
  type GardenStep,
  type GardenThingView,
} from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { generateRequestId } from '../api/client';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { useDirection } from '../reports/direction';
import { Sheet } from '../stories/ui';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Skeleton } from '../theme/Skeleton';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { usePageWidth } from '../theme/pageWidth';
import { useGarden, type GardenAction } from './api';
import { GardenScene, pictureOf, type SceneThing } from './GardenScene';
import { dailyWords, kindAbout, kindLabel, kindNamed, stageWords, towardWords } from './names';
import { SeedShop } from './SeedShop';

/** How long things that have just grown are marked to spring up. */
const SPRING_MS = 900;

/** The line under the garden saying the one thing worth doing next. */
const STEP_WORDS: Record<GardenStep, TranslationKey> = {
  pick: 'garden.step.pick',
  pour: 'garden.step.pour',
  land: 'garden.step.land',
  plant: 'garden.step.plant',
  learn: 'garden.step.learn',
};

type Standing = GardenThingView & { u: number; v: number };

/**
 * The learner's garden on its hill above the clouds, as on the website (web/src/garden/GardenPage.tsx). Lessons bring
 * water; "Water everything" pours it over all that still grows, and each thing can be watered on its own. Harvest
 * kinds, once grown, gather a few gems on each day the learner comes, to be picked; decorations make the hill beautiful,
 * and trees bear a crop now and then. Tapping a thing opens what it is and how far it has come, with picking, moving
 * and putting it in the shed. The seed shop sells kinds and potions for gems, the rare trees for Zêr to adults, and the
 * next ring of land opens for gems once enough lessons are done. `seeds` opens the seed shop at once (the Shop's garden row, the
 * first chest).
 */
export function GardenScreen({ onExit, seeds = false }: { onExit: () => void; seeds?: boolean }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const width = usePageWidth();
  const number = useCallback((n: number) => formatNumber(n, locale), [locale]);
  const { answer, error, missing, load, act, setGems } = useGarden();
  const [selected, setSelected] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [shop, setShop] = useState(seeds);
  const [shed, setShed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [grew, setGrew] = useState<ReadonlySet<string>>(new Set());
  const spring = useRef<ReturnType<typeof setTimeout> | null>(null);
  const greeted = useRef(false);

  useEffect(
    () => () => {
      if (spring.current) clearTimeout(spring.current);
    },
    [],
  );

  // Keepsakes that arrived when the garden was opened are said once.
  useEffect(() => {
    if (!answer || greeted.current) return;
    greeted.current = true;
    const came = answer.garden.things.filter((x) => answer.arrived.includes(x.id));
    if (came.length > 0) setNote(t('garden.keepsake.arrived', { name: came.map((x) => kindNamed(t, x.kind).name).join(', ') }));
  }, [answer, t]);

  const springUp = useCallback(
    (ids: string[]) => {
      if (ids.length === 0 || reduce) return;
      setGrew(new Set(ids));
      if (spring.current) clearTimeout(spring.current);
      spring.current = setTimeout(() => setGrew(new Set()), SPRING_MS);
    },
    [reduce],
  );

  const garden = answer?.garden ?? null;
  const things = useMemo(() => garden?.things ?? [], [garden]);
  const standing = useMemo(() => things.filter((x): x is Standing => x.u !== null && x.v !== null), [things]);
  const stored = useMemo(() => things.filter((x) => x.u === null), [things]);
  const thing = selected ? (things.find((x) => x.id === selected) ?? null) : null;
  const drinks = standing.some((x) => x.toward !== null);

  /** Says what an answer did: what grew, what came ready, what was picked. */
  const tell = useCallback(
    (res: GardenAnswer, extra: string[] = []) => {
      const byId = new Map(res.garden.things.map((x) => [x.id, x]));
      const lines = [...extra];
      for (const g of res.grew) {
        const x = byId.get(g.id);
        if (x) lines.push(t('garden.grew', { name: kindNamed(t, x.kind).name }));
      }
      for (const id of res.ready) {
        const x = byId.get(id);
        if (x) lines.push(t('garden.readyNow', { name: kindNamed(t, x.kind).name }));
      }
      setNote(lines.length > 0 ? lines.join(' ') : null);
      springUp([...res.grew.map((g) => g.id), ...res.ready]);
      if (res.grew.length > 0) {
        haptic('celebrate');
        playSound('tree-grow');
      }
    },
    [springUp, t],
  );

  const run = useCallback(
    async (key: string, action: GardenAction, body?: Record<string, unknown>): Promise<GardenAnswer | null> => {
      setBusy(key);
      setFailed(null);
      const res = await act(action, body);
      setBusy(null);
      if (!res.ok) {
        haptic('error');
        setFailed(res.error);
        return null;
      }
      return res.answer;
    },
    [act],
  );

  const pour = async (id?: string): Promise<void> => {
    if (!garden) return;
    haptic('tap');
    playSound('tree-water');
    const res = await run(id ? `water:${id}` : 'water', 'water', id ? { id, count: garden.water } : { count: garden.water });
    if (res) tell(res, res.poured > 0 ? [t('garden.poured', { count: number(res.poured) })] : []);
  };

  const pick = async (id: string): Promise<void> => {
    const res = await run(`harvest:${id}`, 'harvest', { id });
    if (!res) return;
    haptic('correct');
    playSound('reward');
    const paid = res.gewher > 0 ? [t('garden.harvested', { count: number(res.gewher) })] : [];
    if (res.zer > 0) paid.push(t('garden.harvested.zer', { count: number(res.zer) }));
    if (res.bagGift) paid.push(t('garden.harvested.gift', { name: res.bagGift.name }));
    tell(res, paid.length > 0 ? paid : [t('garden.picked')]);
    if (!res.garden.things.some((x) => x.id === id)) setSelected(null);
  };

  const buy = async (kind: GardenKey): Promise<void> => {
    const res = await run(`buy:${kind}`, 'buy', { kind, requestId: generateRequestId() });
    if (!res) return;
    haptic('correct');
    playSound('tree-plant');
    setShop(false);
    const name = kindNamed(t, kind).name;
    setNote(res.placed && res.garden.things.find((x) => x.id === res.placed)?.u === null ? t('garden.shop.toShed', { name }) : t('garden.shop.bought', { name }));
    if (res.placed) springUp([res.placed]);
  };

  const moveTo = async (u: number | null, v: number | null): Promise<void> => {
    if (!moving) return;
    const id = moving;
    const res = await run(`move:${id}`, 'move', { id, u, v });
    setMoving(null);
    if (res) {
      haptic('select');
      setNote(null);
      springUp([id]);
    }
  };

  const toShed = async (x: GardenThingView): Promise<void> => {
    const res = await run(`move:${x.id}`, 'move', { id: x.id, u: null, v: null });
    if (!res) return;
    setSelected(null);
    setNote(t('garden.shed.put', { name: kindNamed(t, x.kind).name }));
  };

  const openLand = async (): Promise<void> => {
    const res = await run('open', 'open');
    if (!res) return;
    haptic('celebrate');
    playSound('tree-plant');
    setNote(t('garden.land.opened'));
  };

  // The painting is as wide as the page allows, edge to edge on a phone.
  const side = Math.min(width, layout.page);
  const label = (x: SceneThing): string => {
    const view = things.find((y) => y.id === x.id);
    const state = view ? stageWords(t, view) : null;
    return [x.id ? kindLabel(t, x.kind) : '', state].filter(Boolean).join(', ');
  };
  const movingThing = moving ? things.find((x) => x.id === moving) : null;

  // The garden is called by its Kurdish name in every language, with what it means beneath it where that is another.
  const name = t('garden.title');
  const meaning = t('garden.meaning');

  return (
    <GradientBackground>
      <ScreenHeader title={name} onBack={onExit} browse />
      <AsyncBoundary loading={!answer && !error && !missing} error={!answer ? error : null} onRetry={load} skeleton={<Skeleton width="100%" height={side * (460 / 360)} radius={radii.none} />}>
        {() =>
          missing ? (
            <Text style={[styles.line, styles.padded, { color: colors.textSecondary }]}>{t('garden.soon')}</Text>
          ) : !garden ? null : (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              {meaning !== name ? <Text style={[styles.line, styles.center, styles.meaning, { color: colors.textSecondary }]}>{meaning}</Text> : null}
              <View style={[styles.purse, { flexDirection: dir.row }]} accessibilityRole="summary" accessibilityLabel={t('garden.purse')} testID="garden-purse">
                <Chip icon="water" amount={number(garden.water)} label={t('garden.water', { count: number(garden.water) })} />
                <Chip icon="gem" amount={number(garden.gewher)} label={t('garden.gems', { count: number(garden.gewher) })} />
                {garden.zerBuys ? <Chip icon="coin" amount={number(garden.zer)} label={t('garden.zer', { count: number(garden.zer) })} /> : null}
              </View>

              <GardenScene
                level={garden.level}
                things={standing}
                width={side}
                label={t('garden.scene')}
                selected={selected}
                grew={grew}
                onThing={(id) => {
                  haptic('select');
                  playSound('tree-touch');
                  setSelected(id);
                }}
                onSquare={moving ? (u, v) => void moveTo(u, v) : undefined}
                thingLabel={label}
                squareLabel={(u, v) => {
                  const there = standing.find((x) => x.u === u && x.v === v);
                  return there ? t('garden.move.swap', { name: kindNamed(t, there.kind).name }) : t('garden.move.here');
                }}
              />

              <View style={styles.below}>
                {moving && movingThing ? (
                  <View style={[styles.moving, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]} accessibilityLiveRegion="polite">
                    <Text style={[styles.line, styles.grow, dir.text, { color: colors.textPrimary }]}>{t('garden.move.hint', { name: kindNamed(t, movingThing.kind).name })}</Text>
                    <ClayButton label={t('common.cancel')} size="compact" variant="outline" onPress={() => setMoving(null)} testID="garden-move-cancel" />
                  </View>
                ) : null}

                {note ? (
                  <Text style={[styles.line, styles.center, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" testID="garden-note">
                    {note}
                  </Text>
                ) : null}
                {failed ? (
                  <Text style={[styles.line, styles.center, { color: colors.danger }]} accessibilityRole="alert" testID="garden-failed">
                    {failed}
                  </Text>
                ) : null}
                {!moving && !note && !failed ? <Step step={gardenNextStep(garden)} onLearn={() => navigation.navigate('NextLesson')} /> : null}

                {!moving ? (
                  <View style={styles.actions}>
                    <ClayButton
                      label={t('garden.pour')}
                      tone="primary"
                      size="large"
                      busy={busy === 'water'}
                      disabled={garden.water === 0 || !drinks}
                      whyDisabled={garden.water === 0 ? t('garden.pour.none') : t('garden.pour.nothing')}
                      onPress={() => void pour()}
                      testID="garden-pour"
                    />
                    <View style={[styles.row, { flexDirection: dir.row }]}>
                      <ClayButton label={t('garden.shop')} variant="outline" style={styles.grow} onPress={() => setShop(true)} testID="garden-open-shop" />
                      {stored.length > 0 ? (
                        <ClayButton label={t('garden.shed', { count: number(stored.length) })} variant="outline" style={styles.grow} onPress={() => setShed(true)} testID="garden-open-shed" />
                      ) : null}
                    </View>
                  </View>
                ) : null}

                {garden.next ? (
                  <View style={[styles.land, { backgroundColor: colors.surface }]} testID="garden-land">
                    <Text style={[styles.landTitle, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                      {t('garden.land.title')}
                    </Text>
                    <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>
                      {garden.next.lessonsLeft > 0 ? t('garden.land.lessons', { count: number(garden.next.lessonsLeft) }) : t('garden.land.sub')}
                    </Text>
                    <ClayButton
                      label={t('garden.land.price', { count: number(garden.next.price) })}
                      icon="gem"
                      variant="outline"
                      busy={busy === 'open'}
                      disabled={garden.next.lessonsLeft > 0 || garden.gewher < garden.next.price}
                      whyDisabled={
                        garden.next.lessonsLeft > 0
                          ? t('garden.land.lessons', { count: number(garden.next.lessonsLeft) })
                          : t('garden.shop.short', { count: number(garden.next.price - garden.gewher) })
                      }
                      onPress={() => void openLand()}
                      testID="garden-open-land"
                    />
                  </View>
                ) : (
                  <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{t('garden.land.all')}</Text>
                )}
              </View>
            </ScrollView>
          )
        }
      </AsyncBoundary>

      {thing && !moving && garden ? (
        <Sheet title={kindNamed(t, thing.kind).name} onClose={() => setSelected(null)}>
          <ThingDetail
            thing={thing}
            water={garden.water}
            busy={busy}
            number={number}
            onWater={() => void pour(thing.id)}
            onPick={() => void pick(thing.id)}
            onMove={() => {
              setMoving(thing.id);
              setSelected(null);
            }}
            onShed={() => void toShed(thing)}
          />
        </Sheet>
      ) : null}

      {shed ? (
        <Sheet title={t('garden.shed.title')} onClose={() => setShed(false)}>
          <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.shed.sub')}</Text>
          {stored.map((x) => (
            <View key={x.id} style={[styles.shedRow, { flexDirection: dir.row, backgroundColor: colors.surface }]} testID={`garden-shed-${x.id}`}>
              <Image source={pictureOf(gardenPictureOf(x.kind, x.stage, x.ready))} style={styles.shedPicture} resizeMode="contain" accessibilityIgnoresInvertColors />
              <Text style={[styles.line, styles.grow, dir.text, { color: colors.textPrimary }]}>{kindLabel(t, x.kind)}</Text>
              <ClayButton
                label={t('garden.place')}
                size="compact"
                variant="outline"
                onPress={() => {
                  setShed(false);
                  setMoving(x.id);
                }}
              />
            </View>
          ))}
        </Sheet>
      ) : null}

      {shop && garden ? (
        <Sheet title={t('garden.shop.title')} onClose={() => setShop(false)}>
          <SeedShop garden={garden} busy={busy} number={number} onBuy={(kind) => void buy(kind)} onGems={setGems} />
        </Sheet>
      ) : null}
    </GradientBackground>
  );
}

/**
 * One amount in the purse (the water, the gems, an adult's Zêr): its picture and number on screen, so all three fit one
 * row on a phone, and its full words for a screen reader.
 */
function Chip({ icon, amount, label }: { icon: 'water' | 'gem' | 'coin'; amount: string; label: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.chip, { flexDirection: dir.row, backgroundColor: colors.surface }]} accessible accessibilityLabel={label}>
      <Icon name={icon} size={18} />
      <Text style={[styles.chipText, { color: colors.textPrimary }]}>{amount}</Text>
    </View>
  );
}

/** The one thing worth doing next, and when only water will do, the way to a lesson. */
function Step({ step, onLearn }: { step: GardenStep; onLearn: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={styles.step} testID={`garden-step-${step}`}>
      <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{t(STEP_WORDS[step])}</Text>
      {step === 'learn' ? <ClayButton label={t('garden.step.learnGo')} size="compact" variant="outline" onPress={onLearn} testID="garden-step-learn" /> : null}
    </View>
  );
}

/** What a thing is, how far it has come, and what can be done with it now. */
function ThingDetail({
  thing,
  water,
  busy,
  number,
  onWater,
  onPick,
  onMove,
  onShed,
}: {
  thing: GardenThingView;
  water: number;
  busy: string | null;
  number: (n: number) => string;
  onWater: () => void;
  onPick: () => void;
  onMove: () => void;
  onShed: () => void;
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
  const hint = (text: string): React.JSX.Element => <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{text}</Text>;
  return (
    <View style={styles.detail} testID="garden-detail">
      <Image source={pictureOf(gardenPictureOf(thing.kind, thing.stage, thing.ready))} style={styles.detailPicture} resizeMode="contain" accessibilityIgnoresInvertColors />
      {named.meaning || state ? <Text style={[styles.line, styles.center, { color: colors.textSecondary }]}>{[named.meaning, state].filter(Boolean).join(' · ')}</Text> : null}
      <View style={[styles.use, { flexDirection: dir.row, backgroundColor: harvest ? colors.accentSoft : colors.controlTrack }]} testID="garden-use">
        {harvest ? <Icon name="gem" size={14} /> : null}
        <Text style={[styles.useText, { color: harvest ? colors.textPrimary : colors.textSecondary }]}>{harvest ? t('garden.use.harvest') : t('garden.use.decoration')}</Text>
      </View>
      <Text style={[styles.line, dir.text, { color: colors.textPrimary }]}>{kindAbout(t, thing.kind)}</Text>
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
      {thing.watered ? hint(t('garden.byWell')) : null}
      {harvest ? hint(dailyWords(t, thing, number)) : null}
      {thing.kind === 'beehive' ? hint(t('garden.hive.flowers', { count: number(HONEY_PER_FLOWER) })) : null}
      {isTree(thing.kind) && !thing.ready ? hint(t('garden.tree.bears', { count: number(TREE_CROP_DROPS) })) : null}
      <View style={styles.actions}>
        {thing.ready ? (
          <ClayButton
            label={thing.pays > 0 ? t('garden.harvest', { count: number(thing.pays) }) : t('garden.pickCrop')}
            icon={thing.pays > 0 ? 'gem' : 'gift'}
            tone="primary"
            size="large"
            busy={busy === `harvest:${thing.id}`}
            onPress={onPick}
            testID="garden-pick"
          />
        ) : null}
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
        <View style={[styles.row, { flexDirection: dir.row }]}>
          <ClayButton label={placed ? t('garden.move') : t('garden.place')} variant="outline" style={styles.grow} onPress={onMove} testID="garden-move" />
          {placed ? <ClayButton label={t('garden.toShed')} variant="outline" style={styles.grow} busy={busy === `move:${thing.id}`} onPress={onShed} testID="garden-to-shed" /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xxl, gap: spacing.md },
  padded: { padding: layout.gutter },
  meaning: { paddingHorizontal: layout.gutter },
  purse: { flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
  chip: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs, paddingHorizontal: spacing.ms, borderRadius: radii.pill },
  chipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  below: { gap: spacing.md, paddingHorizontal: layout.gutter, width: '100%', maxWidth: layout.page, alignSelf: 'center' },
  line: { fontSize: typography.sizes.text },
  center: { textAlign: 'center' },
  grow: { flex: 1 },
  moving: { alignItems: 'center', gap: spacing.sm, padding: spacing.ms, borderRadius: radii.lg },
  step: { alignItems: 'center', gap: spacing.sm },
  actions: { gap: spacing.sm },
  row: { gap: spacing.sm },
  land: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg },
  landTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  shedRow: { alignItems: 'center', gap: spacing.ms, padding: spacing.ms, borderRadius: radii.lg, marginTop: spacing.sm },
  shedPicture: { width: 48, height: 48 },
  detail: { gap: spacing.ms },
  use: { alignSelf: 'center', alignItems: 'center', gap: spacing.xs, paddingVertical: 2, paddingHorizontal: spacing.sm, borderRadius: radii.pill },
  useText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  detailPicture: { width: 150, height: 150, alignSelf: 'center' },
  progress: { gap: spacing.xs },
  bar: { height: 10, borderRadius: radii.pill, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radii.pill },
});
