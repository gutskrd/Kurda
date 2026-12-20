import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { packZer, zerPackForProduct, type RedeemAnswer } from '@kurda/shared';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useCountUp } from '../theme/animate';
import { ConfettiBurst, GlowRing, useCelebration } from '../theme/CelebrationParts';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography, wash } from '../theme/tokens';

/**
 * The moments a purchase lands with, played once with the app's celebration (the art springs in inside its ring and
 * flecks, felt and heard as it lands; a fade under Reduce Motion): a pack's coin with the purse counting up to its new
 * balance, and Hevalo+'s crown with its welcome. Each is read out once, as a whole, when it arrives.
 */

const ART = 40;
const STAGE = 56;

type ZerAnswer = Extract<RedeemAnswer, { kind: 'zer' }>;

/** Says a moment's words once to VoiceOver, which does not read a polite live region by itself; TalkBack does. */
function useAnnounce(words: string): void {
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility?.(words);
  }, [words]);
}

/** The art in the middle of the moment: it springs in with the ring and the flecks, or fades in under Reduce Motion. */
function Stage({ icon, colour }: { icon: 'coin' | 'crown'; colour: string }): React.JSX.Element {
  const { colors } = useTheme();
  const moment = useCelebration();
  const scale = moment.plan.travel ? moment.art.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) : 1;
  const opacity = moment.art.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  return (
    <View style={[styles.stage, { backgroundColor: wash(colors.gold) }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {moment.plan.travel ? <GlowRing progress={moment.ring} colour={colors.gold} size={STAGE + 16} /> : null}
      {moment.plan.travel ? <ConfettiBurst progress={moment.burst} count={10} seed={11} colours={[colors.gold, colors.primary]} reach={48} /> : null}
      <Animated.View style={{ opacity, transform: [{ scale }] }}>
        <Icon name={icon} size={ART} color={icon === 'crown' ? colour : undefined} />
      </Animated.View>
    </View>
  );
}

/** A pack landed: how much, and the purse counting up from what it held to what it holds now. */
export function ZerLanded({ productId, answer, onDone }: { productId: string; answer: ZerAnswer; onDone: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const n = (v: number) => formatNumber(v, locale);
  const pack = zerPackForProduct(productId);
  const zer = pack ? packZer(pack) : answer.zer;
  // a repeat of a purchase counted before adds nothing, so the purse stands still
  const from = answer.duplicate ? answer.balance : Math.max(0, answer.balance - answer.zer);
  const purse = useCountUp(answer.balance, { from, delayMs: 350 });
  const words = t('checkout.zerLanded', { zer: n(zer) });
  const balance = t('shop.balance', { zer: n(answer.balance) });
  useAnnounce(`${words} ${balance}`);
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.gold }]} testID="zer-landed">
      <View style={[styles.top, { flexDirection: dir.row }]}>
        <Stage icon="coin" colour={colors.gold} />
        <View style={styles.words} accessible accessibilityLabel={`${words} ${balance}`} accessibilityLiveRegion="polite">
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]}>{words}</Text>
          <Text style={[styles.purse, dir.text, { color: colors.textSecondary }]} testID="zer-landed-purse">
            {t('shop.balance', { zer: n(purse) })}
          </Text>
        </View>
      </View>
      <ClayButton label={t('common.done')} variant="outline" onPress={onDone} testID="zer-landed-done" />
    </View>
  );
}

/**
 * Whether the phone could still be asked to allow notifications: it never has been, or Android may ask again. False
 * until known, and once asked. The notifications module loads only here, so the screens that show a checkout note
 * never carry it.
 */
function usePushAsk(enabled: boolean): { open: boolean; ask: (names: { all: string; messages: string }) => void } {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void import('../push/device')
      .then(({ readPermission }) => readPermission())
      .then((p) => {
        if (live) setOpen(p.status === 'undetermined' || (p.status === 'denied' && p.canAsk));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [enabled]);
  const ask = (names: { all: string; messages: string }) => {
    setOpen(false);
    void import('../push/device').then(({ requestPermission }) => requestPermission(names)).catch(() => undefined);
  };
  return { open: enabled && open, ask };
}

/**
 * Hevalo+ began: the crown and the welcome, at the top of the page that sold it. After a free week starts, a phone not
 * yet allowed to show notifications is offered them, so the reminder before the week ends reaches the lock screen too.
 */
export function PlusWelcome({ onDone, freeWeek = false }: { onDone: () => void; freeWeek?: boolean }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const push = usePushAsk(freeWeek);
  const gold = scheme === 'dark' ? colors.gold : colors.goldText;
  const words = t('checkout.plusLanded');
  useAnnounce(words);
  return (
    <View style={[styles.card, styles.center, { backgroundColor: colors.surface, borderColor: colors.gold }]} testID="plus-welcome">
      <Stage icon="crown" colour={gold} />
      <Text style={[dir.text, styles.welcome, { color: colors.textPrimary }]} accessibilityRole="header" accessibilityLiveRegion="polite">
        {words}
      </Text>
      {push.open ? (
        <>
          <Text style={[dir.text, styles.remind, { color: colors.textSecondary }]}>{t('plus.remindPush.text')}</Text>
          {/* One way on, through the phone's own prompt, which keeps yes and no; the same as after a lesson. */}
          <ClayButton
            label={t('common.continue')}
            tone="primary"
            onPress={() => {
              push.ask({ all: t('notifications.title'), messages: t('notifications.pref.messages') });
              onDone();
            }}
            testID="plus-welcome-push"
          />
        </>
      ) : (
        <ClayButton label={t('common.done')} tone="primary" onPress={onDone} testID="plus-welcome-done" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.xl, borderWidth: 1.5, padding: spacing.md, gap: spacing.md },
  center: { alignItems: 'center' },
  top: { alignItems: 'center', gap: spacing.md },
  stage: { width: STAGE, height: STAGE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 2 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, lineHeight: 23 },
  purse: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  welcome: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 24, textAlign: 'center' },
  remind: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
});
