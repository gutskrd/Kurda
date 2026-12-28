import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../theme/Text';
import { leagueWin, tierAbove, tierBelow, type LeagueTier, type LeagueWeekResult } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { sayReactionLater } from '../characters/reactions';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber, sideBySide } from '../i18n/format';
import { LeagueEmblem } from '../ranks/art';
import { leagueTint } from '../ranks/tint';
import { useDirection } from '../reports/direction';
import { ShareWin } from '../share/ShareWin';
import { leagueShare } from '../share/winText';
import { springTo, timing } from '../theme/animate';
import { BURST, celebrationPlan } from '../theme/celebration';
import { ConfettiBurst, GlowRing, PaleDisc } from '../theme/CelebrationParts';
import { display, sectionLabel } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { duration } from '../theme/motion';
import { ReachReset } from '../theme/Pressable';
import { radii, spacing, typography } from '../theme/tokens';
import { Modal } from '../theme/Modal';
import { ScrollView } from '../theme/Scroll';
import { FullStage } from './Stage';
import { STAGE } from './stagePalette';
import { ceremonyLine, leagueLabel, leagueMeaning, leagueName, moveUpRule, type Ceremony } from './format';

/** An emblem's drawn size before the strip scales it: the centre one grows past it, the two beside it shrink. */
const BASE = 120;
const SCALE = { middle: [0.82, 1.1], side: 0.72 } as const;
/** When the strip has all but landed: the light knock, and the burst, come then. */
const LAND_MS = 260;

/**
 * The week's ceremony, with Continue. The ladder slides until the current league is centred, landing on a spring, or for a
 * promotion or the trophy with the burst, a celebration's buzz and the reward chime (at once under Reduce Motion), with one
 * line on what happened; a demotion reads as a fresh start. Unless the league stayed the same, a second beat then gives its
 * name, its meaning and how to move up. Nothing counts down. Under Reduce Motion the text fades in and nothing travels.
 * A week worth sharing (shared `leagueWin`) gets a quiet Share under the first Continue, naming only the league and place.
 */
export function LeagueCeremony({
  week,
  ceremony,
  promoteCount,
  goalXp,
  onClose,
}: {
  week: LeagueWeekResult;
  ceremony: Ceremony;
  /** The learner's new group's promotion places and goal, for the rule the second beat ends on. */
  promoteCount: number;
  goalXp: number;
  onClose: () => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const dir = useDirection();
  const { width, height } = useWindowDimensions();
  const [beat, setBeat] = useState<1 | 2>(1);
  const { kind, from, now } = ceremony;
  const [light, strong] = leagueTint(now, 'dark');
  const plan = useMemo(() => celebrationPlan(reduce), [reduce]);
  const burstKind = kind === 'promoted' || kind === 'trophy';
  // What of this week is worth telling somebody, if anything is.
  const win = leagueWin(week);

  const stage = Math.min(width, 420);
  const slot = Math.floor(stage / 3);
  const artSize = Math.min(stage, 210, Math.round(height * 0.32));
  // Lower leagues toward the start side, as the ladder reads; the row mirrors for right-to-left languages.
  const mirrored = dir.row === 'row-reverse';
  const start = (kind === 'promoted' ? slot : kind === 'demoted' ? -slot : 0) * (mirrored ? -1 : 1);
  // What stands either side of the current league; the previous league is always one of the two.
  const below: LeagueTier | null = kind === 'promoted' ? from : now === tierBelow(now) ? null : tierBelow(now);
  const above: LeagueTier | null = kind === 'demoted' ? from : now === tierAbove(now) ? null : tierAbove(now);

  const slide = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const words = useRef(new Animated.Value(0)).current;
  /** The second beat's own words, which wait unseen until it opens. */
  const next = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  // A promotion or the trophy is celebrated once, even when a late Reduce Motion answer replays the stage.
  const cheered = useRef(false);

  useEffect(() => {
    const parts: Animated.CompositeAnimation[] = [];
    if (plan.travel) {
      parts.push(springTo(slide, 1, 'bouncy'));
      if (burstKind) {
        parts.push(timing(ring, 1, plan.ringMs, { delay: LAND_MS + plan.ringDelayMs, easing: Easing.out(Easing.quad) }));
        parts.push(
          Animated.timing(burst, { toValue: 1, duration: plan.burstMs, delay: LAND_MS + plan.burstDelayMs, easing: Easing.linear, useNativeDriver: true }),
        );
      }
    } else {
      slide.setValue(1);
    }
    parts.push(timing(words, 1, plan.detailsMs, { delay: plan.travel ? LAND_MS + 120 : 0 }));
    const run = Animated.parallel(parts);
    run.start();
    // The emblem landing: a new league or the trophy is celebrated. Staying or going down lands quietly.
    const land = (): void => {
      if (!burstKind || cheered.current) return;
      cheered.current = true;
      haptic('celebrate');
      playSound('reward');
    };
    const knock = plan.travel ? setTimeout(land, LAND_MS) : null;
    if (!plan.travel && burstKind) land();
    return () => {
      run.stop();
      if (knock) clearTimeout(knock);
    };
    // Plays as the stage opens; the Reduce Motion answer can arrive a moment late, and then it replays that way.
  }, [plan, burstKind, slide, words, ring, burst]);

  // Moving up, Xezo says a word for it once the words have landed (shared reactions.ts).
  useEffect(
    () => (burstKind ? sayReactionLater((plan.travel ? LAND_MS + 120 : 0) + plan.detailsMs, { moment: 'promoted' }) : undefined),
    [burstKind, plan],
  );

  const line = ceremonyLine(t, week, ceremony);
  const title = t('leagues.ceremony.inLeague', { tier: leagueName(t, now) });
  const meaning = leagueMeaning(t, now);
  const rule = moveUpRule(t, { tier: now, promoteCount, goalXp });
  const kicker =
    kind === 'promoted'
      ? t('leagues.celebrate.up')
      : kind === 'demoted'
        ? t('leagues.ceremony.freshStart')
        : kind === 'trophy'
          ? t('leagues.ceremony.trophy')
          : null;
  const detail = sideBySide([t('leagues.xpCount', { xp: formatNumber(week.weeklyXp, locale) }), week.zer > 0 ? t('leagues.zer', { count: week.zer }) : null], locale);

  // The second beat's words take the first's place.
  useEffect(() => {
    if (beat === 1) return;
    const run = timing(next, 1, duration.base + 80);
    run.start();
    return () => run.stop();
  }, [beat, next]);

  // Said as each beat opens, in the order the lines are read.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility?.((beat === 1 ? [kicker, line] : [title, meaning, rule]).filter(Boolean).join('. '));
  }, [beat, kicker, line, title, meaning, rule]);

  const translateX = slide.interpolate({ inputRange: [0, 1], outputRange: [start, 0] });
  const middleScale = slide.interpolate({ inputRange: [0, 1], outputRange: [SCALE.middle[0], SCALE.middle[1]] });
  // The league they came from starts as large as the middle one and shrinks as it slides to its side.
  const fromScale = slide.interpolate({ inputRange: [0, 1], outputRange: [SCALE.middle[1], SCALE.side] });
  const farOpacity = slide.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.2, 1], extrapolate: 'clamp' });
  const said = beat === 1 ? words : next;
  const lift = plan.travel ? said.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) : 0;

  const side = (tier: LeagueTier | null, isFrom: boolean, locked: boolean): React.JSX.Element => (
    <View style={[styles.slot, { width: slot }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {tier ? (
        <Animated.View style={{ opacity: isFrom ? 0.85 : farOpacity, transform: [{ scale: isFrom ? fromScale : SCALE.side }] }}>
          <LeagueEmblem tier={tier} size={BASE} label={leagueLabel(t, tier)} locked={locked} />
        </Animated.View>
      ) : null}
    </View>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Drawn over the page, not beside its controls: their groups' caps stop here. */}
      <ReachReset>
        <FullStage style={styles.fill}>
          {/* Light at the top over the green, whatever the app's own scheme. */}
          <StatusBar style="light" />
          <ScrollView style={styles.fill} contentContainerStyle={styles.backdrop} alwaysBounceVertical={false} accessibilityViewIsModal>
            <View style={[styles.column, { maxWidth: 420 }]}>
              <View style={[styles.artStage, { width: stage, height: artSize }]}>
                <PaleDisc size={artSize * 0.88} />
                {plan.travel && burstKind ? <GlowRing progress={ring} colour={STAGE.textSecondary} size={artSize * 0.75} testID="league-ring" /> : null}
                {plan.travel && burstKind ? (
                  <ConfettiBurst
                    progress={burst}
                    count={BURST.league}
                    seed={week.weekKey.length * 53 + now.length}
                    colours={[light, strong, '#ffffff']}
                    reach={Math.min(stage * 0.48, 190)}
                    testID="league-burst"
                  />
                ) : null}
                <Animated.View style={[styles.strip, { flexDirection: dir.row, transform: [{ translateX }] }]} testID="league-strip">
                  {side(below, kind === 'promoted', false)}
                  <View style={[styles.slot, { width: slot }]}>
                    <Animated.View style={{ transform: [{ scale: middleScale }] }}>
                      <LeagueEmblem tier={now} size={BASE} label={leagueLabel(t, now)} />
                    </Animated.View>
                  </View>
                  {side(above, kind === 'demoted', true)}
                </Animated.View>
              </View>

              <Animated.View style={[styles.words, { opacity: said, transform: [{ translateY: lift }] }]}>
                {beat === 1 ? (
                  <>
                    {kicker ? <Text style={[sectionLabel, { color: STAGE.textSecondary }]}>{kicker}</Text> : null}
                    <Text style={styles.line} accessibilityRole="header">
                      {line}
                    </Text>
                    <View style={styles.detail}>
                      <Text style={styles.detailText}>{detail}</Text>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={[sectionLabel, { color: STAGE.textSecondary }]}>{t('leagues.thisWeek')}</Text>
                    <Text style={styles.title} accessibilityRole="header">
                      {title}
                    </Text>
                    {meaning ? <Text style={styles.subtitle}>{meaning}</Text> : null}
                    {rule ? <Text style={styles.rule}>{rule}</Text> : null}
                  </>
                )}
                <View style={styles.actions}>
                  <ClayButton label={t('common.continue')} tone="primary" size="large" onPress={beat === 1 && kind !== 'stayed' ? () => setBeat(2) : onClose} />
                  {beat === 1 && win ? <ShareWin text={leagueShare(t, locale, win, leagueName(t, win.tier))} testID="league-share" /> : null}
                </View>
              </Animated.View>
            </View>
          </ScrollView>
        </FullStage>
      </ReachReset>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Centred where it fits; on a short phone or with large letters it scrolls.
  backdrop: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  column: { width: '100%', alignItems: 'center' },
  artStage: { alignItems: 'center', justifyContent: 'center' },
  strip: { alignItems: 'center' },
  slot: { alignItems: 'center', justifyContent: 'center' },
  words: { alignItems: 'center', alignSelf: 'stretch', gap: spacing.xs },
  line: { ...display(typography.sizes.title), color: STAGE.textPrimary, textAlign: 'center', paddingHorizontal: spacing.sm },
  title: { ...display(typography.sizes.title), color: STAGE.textPrimary, textAlign: 'center' },
  subtitle: { fontSize: typography.sizes.text, color: STAGE.textSecondary, textAlign: 'center' },
  rule: { fontSize: typography.sizes.text, color: STAGE.textSecondary, textAlign: 'center', lineHeight: 21, marginTop: spacing.sm, maxWidth: 320 },
  detail: { marginTop: spacing.md, borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: 6, backgroundColor: STAGE.controlTrack },
  detailText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, color: STAGE.textPrimary, textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.xl },
});
