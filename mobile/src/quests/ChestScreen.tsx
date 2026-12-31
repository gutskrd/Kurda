import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { CHEST_BOX, CHEST_HOP_LAND, CHEST_HOP_MS, CHEST_OPEN_TOP, celebrationPlan, type ChestOpening, type ChestTier } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useLargeText } from '../a11y/useFontScale';
import { useAuth } from '../auth/AuthContext';
import { useCanBuy } from '../checkout/CheckoutProvider';
import { isKnownAdult } from '../gifts/nudges';
import { useCelebrationHold } from '../badges/celebrationGate';
import { TONES, mix } from '../coursemap/path';
import { haptic } from '../feedback/haptics';
import { formatCompact, formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useHardwareBack } from '../navigation/hardwareBack';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenBottomInset, useScreenTopInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { useCountUp } from '../theme/animate';
import { PotionArt } from '../hearts/art';
import { useCelebration } from '../theme/CelebrationParts';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { CHEST_RATIO, ChestArt } from './ChestArt';
import { CHEST_NAME, CHEST_TONE, CLAIM_WORDS, claimProblem, type ClaimProblem } from './model';
import { usePageSize } from '../theme/pageWidth';

/** While the server is asked, the chest strains: pressed a little flat, shivering this fast. */
const STRAIN_MS = 110;
/**
 * The stage's height relative to the chest's width, with the chest centred, shared by the shut and open states so
 * nothing jumps between them.
 */
const STAGE_RATIO = 1.25;
/** Pages shorter than this have less room under the chest than its longest words need. */
const SHORT = 740;
/** A large button's height: what the bar under the chest is made for. */
const BUTTON_HEIGHT = 50;
/** When the opening chest lands from its hop (shared CHEST_HOP): the haptic, the ring and the thrown gold start here. */
const LAND_MS = CHEST_HOP_MS * CHEST_HOP_LAND;
/** A potion found in the chest, beside its words. */
const CHEST_POTION = 40;

/**
 * A quest's chest on its own screen, in the colour of what it holds: its name, the chest standing on the ground and
 * knocking now and then with light at its seam (ChestArt's `shine`), and "Tap to open". A tap asks the server to
 * open it while the chest strains; then it hops open, light rises out of it, gold is thrown, and the contents rise
 * as tiles with a count while the balances count up, with one haptic and sound on landing. The first chest's extra
 * gems lead to the garden's seed shop, so a new learner plants something with them at once.
 *
 * Problems are said plainly with a way on: offline, the chest stays shut and waits on Learn; already opened,
 * nothing is lost. Nothing to buy or watch: one chest, its contents, and Continue.
 */
export function ChestScreen({
  questId,
  tier,
  onDone,
}: {
  questId: string;
  tier: ChestTier;
  /** On Continue: whether the chest is open now (just opened, or already open) or still shut. */
  onDone: (open: boolean) => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { scheme } = useTheme();
  const { t } = useI18n();
  const top = useScreenTopInset();
  const bottom = useScreenBottomInset(spacing.lg);
  const { width, height } = usePageSize();
  const tone = TONES[scheme][CHEST_TONE[tier]];
  // On a short phone or with large letters the chest is smaller and stands higher, shut and open alike, so what is hung
  // under its words stays clear of the buttons.
  const tight = useLargeText() || height < SHORT;
  // About two thirds of the page's width, so the chest is the moment; its stage never wider than the page.
  const size = Math.min(300, width * 0.72, tight ? height * 0.3 : height);
  const stageWidth = Math.min(size * 1.6, width - 2 * spacing.lg);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<ChestOpening | null>(null);
  const [problem, setProblem] = useState<ClaimProblem | null>(null);

  const open = async (): Promise<void> => {
    if (busy || opened) return;
    haptic('tap');
    setBusy(true);
    setProblem(null);
    const res = await client.post<ChestOpening>(`/me/quests/${encodeURIComponent(questId)}/claim`);
    setBusy(false);
    if (res.ok) setOpened(res.data);
    else {
      const why = claimProblem(res.error);
      haptic('error');
      setProblem(why);
      AccessibilityInfo.announceForAccessibility?.(t(CLAIM_WORDS[why]));
    }
  };
  // Android's back is Continue, but not while the server is still opening it.
  const goOn = (): void => {
    if (!busy) onDone(opened !== null || problem === 'claimed');
  };
  useHardwareBack(goOn);
  // The chest is done with first, so whatever comes after it is in place when the learner comes back from the garden.
  const toSeeds = (): void => {
    onDone(true);
    navigation.navigate('Garden', { seeds: true });
  };

  return (
    <View style={[styles.screen, { backgroundColor: tone.fill, paddingTop: top }]} testID="quest-chest">
      {/* The tier's colour, deepening a little towards the foot. */}
      <LinearGradient colors={[tone.fill, mix(tone.fill, tone.lip, 0.35)]} start={{ x: 0, y: 0.3 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
      {opened ? (
        <Opened opening={opened} tier={tier} size={size} stageWidth={stageWidth} ink={tone.ink} tight={tight} />
      ) : (
        <>
          {/* The balance's corner, kept empty, so the chest stands in the same place shut and open. */}
          <View style={styles.corner} />
          <View style={[styles.middle, tight && styles.higher]}>
            <Text style={[styles.name, { color: tone.ink }]} accessibilityRole="header">
              {t(CHEST_NAME[tier])}
            </Text>
            <Pressable
              onPress={open}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={t('quests.chest.open')}
              accessibilityState={{ busy, disabled: busy }}
              style={[styles.stage, { width: stageWidth, height: size * STAGE_RATIO }]}
            >
              <Straining straining={busy}>
                <ChestArt tier={tier} size={size} shine={!busy} testID="chest-art" />
              </Straining>
            </Pressable>
            <View style={styles.words}>
              {problem ? null : <Text style={[styles.tap, { color: tone.ink, opacity: busy ? 0.6 : 1 }]}>{t('quests.chest.tap')}</Text>}
              {problem ? (
                <Text style={[styles.problem, { color: tone.ink }]} accessibilityLiveRegion="polite">
                  {t(CLAIM_WORDS[problem])}
                </Text>
              ) : null}
            </View>
          </View>
        </>
      )}
      {/* The bar keeps its button height either way, so the chest above stays put; only the first chest adds its way to the garden. */}
      <View style={[styles.bar, { paddingBottom: bottom, minHeight: BUTTON_HEIGHT + spacing.sm + bottom }]}>
        {problem === 'offline' || problem === 'failed' ? <ClayButton label={t('common.retry')} tone="primary" size="large" busy={busy} onPress={open} /> : null}
        {(opened?.firstGewher ?? 0) > 0 ? <ClayButton label={t('quests.chest.firstGemsGo')} tone="primary" variant="outline" size="large" onPress={toSeeds} /> : null}
        {opened || problem ? (
          <ClayButton
            label={t('common.continue')}
            tone="primary"
            variant={problem === 'offline' || problem === 'failed' ? 'outline' : 'solid'}
            size="large"
            onPress={goOn}
          />
        ) : null}
      </View>
    </View>
  );
}

/**
 * The chest just opened: a one-second hop (shared CHEST_HOP), and on landing the celebration
 * (theme/celebration.ts): haptic and sound, the lid lifting ajar with light pouring out of the gap, then thrown open
 * as the light floods over the rim and rises out of the mouth as a column, the gold thrown, and glints flaring and
 * motes rising after. Then what it held rises as tiles with a count ("× 40"): the garden's gems for everyone and a
 * member's Zêr, with "+N gems" and "+N Zêr" landing under them while the corner balances count up to the server's new
 * totals. Badges wait for it. Under Reduce Motion the chest stands open and the gold fades in, the column still. A chest
 * with nothing to count says the quest is done, and a known adult without the Zêr is told once that Zêr in chests is a
 * members' perk. A brass or gold chest may hold a potion too, for everyone: it arrives under the rest with its picture,
 * "+1 potion". The first chest says what its extra gems are for.
 */
function Opened({ opening, tier, size, stageWidth, ink, tight }: {
  opening: ChestOpening;
  tier: ChestTier;
  size: number;
  stageWidth: number;
  ink: string;
  tight: boolean;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  // The balances sit in the far corner from where the reading starts.
  const dir = useDirection();
  // The celebration is timed from the landing, not the first frame.
  const reduce = useReducedMotion();
  const timing = celebrationPlan(reduce);
  const landing = timing.travel ? LAND_MS - timing.hapticAtMs : 0;
  const moment = useCelebration({ sound: 'reward', delayMs: landing });
  const [skipped, setSkipped] = useState(false);
  useCelebrationHold(moment.playing);
  const { plan } = moment;
  // The hop, straight through the shared frames; a skip puts the chest down where it ends.
  const hop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!plan.travel) return;
    const run = Animated.timing(hop, { toValue: 1, duration: CHEST_HOP_MS, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [plan.travel, hop]);
  const skip = (): void => {
    hop.setValue(1);
    setSkipped(true);
    moment.skip();
  };
  const n = (v: number): string => formatNumber(v, locale);
  // The garden's gems are everyone's (none from an older server), the Zêr only a member's.
  const gems = opening.gewher ?? 0;
  const zer = opening.earnsZer ? opening.amount : 0;
  const first = opening.firstGewher ?? 0;
  const gemBalance = typeof opening.gewherBalance === 'number' ? opening.gewherBalance : null;
  const zerShown = useCountUp(opening.balance, { from: Math.max(0, opening.balance - opening.amount), delayMs: landing + plan.detailsDelayMs, over: skipped });
  const gemsShown = useCountUp(gemBalance ?? 0, { from: Math.max(0, (gemBalance ?? 0) - gems), delayMs: landing + plan.detailsDelayMs, over: skipped });
  // Only a known adult who could buy Hevalo+ here is told that a member's chest holds Zêr; anyone else just finishes.
  const { user } = useAuth();
  const canBuyPlus = useCanBuy('plus');
  const membersWords = !opening.earnsZer && isKnownAdult(user) && canBuyPlus ? t('quests.chest.membersZer') : null;
  const parts = [gems > 0 ? t('quests.chest.gems', { amount: n(gems) }) : null, zer > 0 ? t('quests.chest.reward', { amount: n(zer) }) : null].filter(
    (part): part is string => part !== null,
  );
  const reward = parts.length > 0 ? parts.join(' ') : t('quests.justDone');
  const firstWords = first > 0 ? t('quests.chest.firstGems', { amount: n(first) }) : null;

  const potion = opening.potion === true;
  // Said once, as it opens.
  const said = [reward, potion ? t('potions.chest') : null, firstWords, membersWords].filter(Boolean).join(' ');
  const announce = useEffectEvent(() => AccessibilityInfo.announceForAccessibility?.(said));
  useEffect(() => announce(), []);

  // The lid, light and stars follow the hop; under Reduce Motion it is just open and only the gold fades in.
  const motion = plan.travel ? { hop } : { light: moment.art.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }) };
  // The tiles rise from the chest's mouth to their place over the lid, where the tier's name was.
  const rise = plan.travel ? moment.details.interpolate({ inputRange: [0, 1], outputRange: [size * 0.32, 0] }) : 0;
  const chestHeight = size * CHEST_RATIO;
  // The open lid stands above the shut chest's box; the tiles clear it.
  const lidAbove = ((CHEST_BOX.y - CHEST_OPEN_TOP) * size) / CHEST_BOX.w;
  const stageHeight = size * STAGE_RATIO;

  return (
    <>
      <View style={[styles.corner, styles.balances, { flexDirection: dir.row }]}>
        {gemBalance !== null ? (
          <Balance icon="gem" shown={formatCompact(gemsShown, locale)} label={t('quests.chest.gemBalance', { count: n(gemBalance) })} ink={ink} />
        ) : null}
        {opening.earnsZer ? (
          <Balance icon="coin" shown={formatCompact(zerShown, locale)} label={t('quests.chest.balance', { count: n(opening.balance) })} ink={ink} />
        ) : null}
      </View>
      <View style={[styles.middle, tight && styles.higher]}>
        {/* The tier's name keeps its room but gives way to what the chest held, which rises into it. */}
        <Text style={[styles.name, styles.gone]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {t(CHEST_NAME[tier])}
        </Text>
        <Pressable
          onPress={moment.playing ? skip : undefined}
          disabled={!moment.playing}
          accessible={moment.playing}
          accessibilityRole={moment.playing ? 'button' : undefined}
          accessibilityLabel={moment.playing ? t('common.skip') : undefined}
          style={[styles.stage, { width: stageWidth, height: stageHeight }]}
        >
          {/* The chest's own light is the celebration: no ring, confetti or second glow. */}
          <ChestArt tier={tier} size={size} open={!plan.travel} motion={motion} rays={plan.travel ? 'breathing' : 'still'} testID="chest-art" />
          {gems > 0 || zer > 0 ? (
            <Animated.View
              style={[
                styles.tiles,
                { flexDirection: dir.row, bottom: (stageHeight + chestHeight) / 2 + lidAbove + spacing.sm, opacity: moment.details, transform: [{ translateY: rise }] },
              ]}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {gems > 0 ? <Tile icon="gem" count={n(gems)} /> : null}
              {zer > 0 ? <Tile icon="coin" count={n(zer)} /> : null}
            </Animated.View>
          ) : null}
        </Pressable>
        <Animated.View style={[styles.words, { opacity: moment.details }]}>
          {/* One part large; the gems and the Zêr together a size down, so both fit on one line. A long word for gems
              (Edelsteine, الجواهر) shrinks the line rather than wrapping it onto the note hung beneath. */}
          <View style={[styles.reward, { flexDirection: dir.row }]} accessible accessibilityRole="header" accessibilityLabel={reward}>
            {parts.length > 0 ? (
              parts.map((part) => (
                <Text
                  key={part}
                  style={[parts.length > 1 ? styles.amountPair : styles.amount, { color: ink }]}
                  maxFontSizeMultiplier={1.3}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.6}
                >
                  {part}
                </Text>
              ))
            ) : (
              <Text style={[styles.members, { color: ink }]} maxFontSizeMultiplier={1.3}>
                {reward}
              </Text>
            )}
          </View>
          {/* Hung under the words rather than beside them, so the chest above does not move when they are there. */}
          {potion || firstWords || membersWords ? (
            <View style={styles.hung}>
              {potion ? (
                <View style={[styles.potion, { flexDirection: dir.row }]} testID="chest-potion">
                  <PotionArt size={CHEST_POTION} />
                  <Text style={[styles.potionText, { color: ink }]} maxFontSizeMultiplier={1.3}>
                    {t('potions.chest')}
                  </Text>
                </View>
              ) : null}
              {firstWords ? (
                <Text style={[styles.note, { color: ink }]} maxFontSizeMultiplier={1.3} testID="chest-first">
                  {firstWords}
                </Text>
              ) : null}
              {membersWords ? (
                <Text style={[styles.note, styles.quiet, { color: ink }]} maxFontSizeMultiplier={1.3} testID="chest-members">
                  {membersWords}
                </Text>
              ) : null}
            </View>
          ) : null}
        </Animated.View>
      </View>
    </>
  );
}

/** What the chest held, rising over the lid: its picture and "× N". */
function Tile({ icon, count }: { icon: IconName; count: string }): React.JSX.Element {
  const { digits } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surface }]}>
      <Icon name={icon} size={44} color={colors.gold} />
      <Text style={[styles.count, { color: colors.textPrimary }]} maxFontSizeMultiplier={1.3}>
        {digits(`× ${count}`)}
      </Text>
    </View>
  );
}

/** A balance in the corner, the gems or the Zêr, counting up by what the chest held and said whole. */
function Balance({ icon, shown, label, ink }: { icon: IconName; shown: string; label: string; ink: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.balance, { flexDirection: dir.row, backgroundColor: 'rgba(0,0,0,0.14)' }]} accessible accessibilityLabel={label}>
      <Icon name={icon} size={18} color={colors.gold} grows />
      <Text style={[styles.balanceText, { color: ink }]}>{shown}</Text>
    </View>
  );
}

/**
 * While the server is asked, the chest strains (squatting on its foot and shivering), which is the crouch the hop
 * springs from. A waiting chest stands on the ground and knocks (ChestArt). Still under Reduce Motion and when the
 * screen is not focused.
 */
function Straining({ straining, children }: { straining: boolean; children: React.ReactNode }): React.JSX.Element {
  const alive = useMotionAlive();
  const press = useRef(new Animated.Value(0)).current;
  const shiver = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!alive || !straining) {
      press.setValue(0);
      shiver.setValue(0);
      return;
    }
    const step = (value: Animated.Value, to: number, duration: number): Animated.CompositeAnimation =>
      Animated.timing(value, { toValue: to, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false });
    const run = Animated.parallel([
      step(press, 1, STRAIN_MS),
      Animated.loop(Animated.sequence([step(shiver, 1, STRAIN_MS), step(shiver, -1, STRAIN_MS * 2), step(shiver, 0, STRAIN_MS)])),
    ]);
    run.start();
    return () => run.stop();
  }, [alive, straining, press, shiver]);
  // The strain squashes the chest about its foot (the shadow is drawn below it), tilting it a little each way.
  const scaleX = press.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] });
  const scaleY = press.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] });
  const rotate = shiver.interpolate({ inputRange: [-1, 1], outputRange: ['-1.5deg', '1.5deg'] });
  return <Animated.View style={{ transformOrigin: '50% 92%', transform: [{ scaleX }, { scaleY }, { rotate }] }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, gap: spacing.md },
  higher: { paddingBottom: 72 },
  name: { ...display(typography.sizes.title), textAlign: 'center' },
  stage: { alignItems: 'center', justifyContent: 'center' },
  // The tiles sit side by side over the open lid, their foot a little above the lid's top.
  tiles: { position: 'absolute', gap: spacing.sm },
  tile: { alignItems: 'center', gap: spacing.xs, borderRadius: radii.lg, paddingHorizontal: spacing.ml, paddingVertical: spacing.ms, minWidth: 96 },
  // What is said under the chest ("Tap to open", a problem, or the contents), in one slot tall enough for the largest.
  words: { alignSelf: 'stretch', minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  gone: { opacity: 0 },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
  tap: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  problem: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center', maxWidth: 340 },
  corner: { paddingHorizontal: spacing.lg, minHeight: 36 },
  // The gems and a member's Zêr side by side at the far end of the corner.
  balances: { justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  balance: { alignItems: 'center', gap: spacing.xs, borderRadius: radii.pill, paddingHorizontal: spacing.ms, paddingVertical: spacing.xs + 2 },
  balanceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  reward: { alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: spacing.md },
  amount: { ...display(44), flexShrink: 1, textAlign: 'center', fontVariant: ['tabular-nums'] },
  amountPair: { ...display(typography.sizes.title), flexShrink: 1, textAlign: 'center', fontVariant: ['tabular-nums'] },
  members: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center', maxWidth: 320 },
  hung: { position: 'absolute', bottom: -spacing.xs, height: 0, left: 0, right: 0, alignItems: 'center', gap: spacing.xs },
  potion: { alignItems: 'center', gap: spacing.sm },
  potionText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  note: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, lineHeight: 22, textAlign: 'center', maxWidth: 320 },
  quiet: { fontWeight: typography.weights.semibold, opacity: 0.86 },
  bar: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
});
