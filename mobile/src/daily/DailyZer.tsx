import { useCallback, useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { giftMeaning, reactionDelayMs } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { describeError, isRetryable } from '../api/errors';
import { sayReactionLater } from '../characters/reactions';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { cellState, dailyAction, dailyClaimed, hasDailyZer, type DailyClaim, type DailyStatus } from '../rewards/daily';
import { plusPitchAllowed } from '../gifts/nudges';
import { ConfettiBurst, GlowRing, useCelebration } from '../theme/CelebrationParts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography, wash } from '../theme/tokens';

const COIN = 36;
const COIN_STAGE = 44;

/**
 * Today's reward inside the daily view, as on the website: the day's gems for the garden, and a Hevalo+ member's Zêr,
 * with a claim button (the server sets the amounts), a lesson first until one is finished today, or tomorrow once taken,
 * and the cycle as a quiet row of dots. A claim plays the app's celebration around the coin or gem once, with a word from
 * Xezo, and tells the rest of the app (`dailyClaimed`), so Learn's purse shows the new balances. Everyone gets a small
 * gift for the gift bag with the claim, said with it, and a free account the server knows is an adult hears with its
 * claim that members also earn Zêr here, while Hevalo+ is on sale.
 */
export function DailyZer({ daily, onClaimed, onLearn }: { daily: DailyStatus; onClaimed: (daily: DailyStatus) => void; onLearn?: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const member = hasDailyZer(daily);
  const [busy, setBusy] = useState(false);
  const [landed, setLanded] = useState<DailyClaim | null>(null);
  // Why a claim did not reach Hevalo; the button stays, since the day is still there to claim.
  const [failed, setFailed] = useState<string | null>(null);
  const action = dailyAction(daily);
  const n = (v: number) => formatNumber(v, locale);
  const reduce = useReducedMotion();
  useEffect(() => (landed ? sayReactionLater(reactionDelayMs('celebration', reduce), { moment: 'daily-zer' }) : undefined), [landed, reduce]);

  const claim = useCallback(async () => {
    setBusy(true);
    setFailed(null);
    const res = await client.post<DailyClaim & { cycleDay: number }>('/rewards/daily/claim');
    setBusy(false);
    if (res.ok) {
      setLanded(res.data);
      dailyClaimed();
      onClaimed({ ...daily, canClaim: false, alreadyClaimedToday: true, cycleDay: res.data.cycleDay ?? daily.claimableDay });
      return;
    }
    if (isRetryable(res.error)) {
      setFailed(describeError(res.error, t));
      return;
    }
    // Refused (a status from before midnight, nothing learned today): the view asks again and says what is needed.
    onClaimed(daily);
  }, [client, daily, onClaimed, t]);

  const gift = landed?.bagGift ?? null;
  const giftMeant = gift ? giftMeaning(gift.sku, locale) : null;
  const giftWords = gift ? t('daily.gift.landed', { item: giftMeant ? `${gift.name} (${giftMeant})` : gift.name }) : null;
  // The garden's gems, everyone's; an older server without them leaves the Zêr and the gift as they were.
  const gems = daily.gewher;
  const paid = { day: n(daily.claimableDay), amount: n(daily.reward), gems: n(gems ?? 0) };
  const words =
    gems === undefined
      ? member
        ? landed
          ? t('rewards.claimedZer', { amount: n(landed.reward) })
          : action === 'claim'
            ? t('daily.dayReward', paid)
            : action === 'learnFirst'
              ? t('daily.learnFirst', paid)
              : t('daily.comeBack')
        : landed
          ? (giftWords ?? t('daily.gift.full'))
          : action === 'claim'
            ? t('daily.gift.claim')
            : action === 'learnFirst'
              ? t('daily.gift.learnFirst')
              : t('daily.comeBack')
      : landed
        ? member
          ? t('daily.claimedBoth', { amount: n(landed.reward), gems: n(landed.gewher ?? 0) })
          : t('daily.gems.claimed', { gems: n(landed.gewher ?? 0) })
        : action === 'claim'
          ? t(member ? 'daily.dayRewardBoth' : 'daily.gems.day', paid)
          : action === 'learnFirst'
            ? t(member ? 'daily.learnFirstBoth' : 'daily.gems.learnFirst', paid)
            : t(member ? 'daily.comeBack' : 'daily.gems.comeBack');
  // The gift line sits under the reward; without gems, someone without the Zêr hears of the gift as the reward itself.
  const giftLine = gems !== undefined || member ? giftWords : null;
  // The coin for a member, the gem for anyone else, and the gift where an older server pays neither.
  const mark: 'coin' | 'gem' | null = member ? 'coin' : gems === undefined ? null : 'gem';
  const schedule = member ? daily.schedule : (daily.gewherSchedule ?? []);

  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="daily-zer">
      <View style={[styles.top, { flexDirection: dir.row }]}>
        <View
          style={[styles.coin, { backgroundColor: wash(mark === 'gem' ? colors.success : colors.gold) }]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {mark ? landed ? <ClaimedCoin icon={mark} /> : <Icon name={mark} size={COIN} /> : <Icon name="gift" size={COIN - 12} color={colors.goldText} />}
        </View>
        <View style={styles.words}>
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t(member ? 'daily.title' : gems === undefined ? 'daily.gift.title' : 'daily.gems.title')}
          </Text>
          <Text style={[styles.line, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion={landed ? 'polite' : undefined}>
            {words}
          </Text>
          {giftLine ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{giftLine}</Text> : null}
          {!member && landed && plusPitchAllowed(landed.nudges) ? (
            <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('gift.membersEarnZer')}</Text>
          ) : null}
          {failed && action === 'claim' ? (
            <Text style={[styles.line, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite" testID="daily-claim-failed">
              {failed}
            </Text>
          ) : null}
          {(member || gems !== undefined) && schedule.length > 0 ? (
          <View style={[styles.cycle, { flexDirection: dir.row }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden testID="daily-cycle">
            {schedule.map((_, i) => {
              const cell = cellState(daily, i + 1);
              return (
                <View
                  key={i}
                  style={[
                    styles.cycleDay,
                    cell === 'claimed'
                      ? { backgroundColor: colors.gold }
                      : { borderWidth: cell === 'today' ? 2 : 1.5, borderColor: cell === 'today' ? colors.gold : colors.lockedMark },
                  ]}
                />
              );
            })}
          </View>
          ) : null}
        </View>
        {action === 'claim' ? (
          <ClayButton label={t('daily.claimNow')} tone="primary" busy={busy} onPress={() => void claim()} testID="daily-claim" />
        ) : action === 'claimed' ? (
          <View style={[styles.done, { backgroundColor: colors.gold }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Icon name="check" size={18} color={colors.textOnGold} />
          </View>
        ) : null}
      </View>
      {action === 'learnFirst' && onLearn ? (
        <View style={[styles.under, { flexDirection: dir.row }]}>
          <ClayButton label={t('daily.goLearn')} variant="outline" onPress={onLearn} />
        </View>
      ) : null}
    </View>
  );
}

/** The coin or gem after a claim: it springs in with the ring and flecks the app celebrates with, once; under Reduce Motion it fades in. */
function ClaimedCoin({ icon }: { icon: 'coin' | 'gem' }): React.JSX.Element {
  const { colors } = useTheme();
  const moment = useCelebration();
  const scale = moment.plan.travel ? moment.art.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) : 1;
  const opacity = moment.art.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  return (
    <View style={styles.stage} testID="daily-zer-landed">
      {moment.plan.travel ? <GlowRing progress={moment.ring} colour={colors.gold} size={COIN_STAGE + 16} /> : null}
      {moment.plan.travel ? <ConfettiBurst progress={moment.burst} count={8} seed={7} colours={[colors.primary, colors.textSecondary]} reach={40} /> : null}
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <Icon name={icon} size={COIN} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.lg, paddingVertical: spacing.sm + 6, paddingHorizontal: spacing.md, gap: spacing.sm },
  top: { alignItems: 'center', gap: spacing.ms },
  coin: { width: COIN_STAGE, height: COIN_STAGE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  stage: { width: COIN_STAGE, height: COIN_STAGE, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 3 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  line: { fontSize: typography.sizes.text, lineHeight: 22 },
  cycle: { gap: 5, marginTop: 4 },
  cycleDay: { width: 8, height: 8, borderRadius: radii.pill },
  done: { width: 32, height: 32, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  under: { paddingStart: COIN_STAGE + spacing.ms },
});
