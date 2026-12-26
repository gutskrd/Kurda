import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useAuth } from '../../auth/AuthContext';
import { GuestBenefits } from '../../auth/AccountGate';
import { markSaveOffered, saveOfferDue } from '../../auth/saveOffer';
import { localDay } from '../../garden/visits';
import { useCelebrationHold } from '../../badges/BadgeCelebrationHost';
import { HevaloWindow } from '../../characters/HevaloWindow';
import { useI18n } from '../../i18n/I18nContext';
import { formatNumber } from '../../i18n/format';
import { deviceStore, type DeviceStore } from '../../keyboard/deviceStore';
import { useHardwareBack } from '../../navigation/hardwareBack';
import { useScreenBottomInset, useScreenTopInset } from '../../navigation/tabBarLayout';
import { useDirection } from '../../reports/direction';
import { ScrollView } from '../../theme/Scroll';
import { display } from '../../theme/fonts';
import { ClayButton, GlassCard } from '../../theme/glass';
import { heldDim } from '../../theme/MotionParts';
import { Pressable } from '../../theme/Pressable';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { layout, spacing, typography } from '../../theme/tokens';

/** How tall Hevalo's window stands on the screen, as on the other screens after a lesson. */
const WINDOW = 180;

/**
 * Whether a lesson's results are followed by the offer below: only for a guest, only where the lesson can open the
 * account form (`enabled`), and only on the learning days auth/saveOffer.ts allows. Null while the phone is asked; a
 * way on pressed before then skips the offer without counting it.
 */
export function useSaveOffer(enabled: boolean, store: DeviceStore = deviceStore): boolean | null {
  const { user, isGuest } = useAuth();
  const guestId = enabled && isGuest ? (user?.id ?? null) : null;
  const [due, setDue] = useState<boolean | null>(guestId ? null : false);
  useEffect(() => {
    if (!guestId) {
      setDue(false);
      return;
    }
    let live = true;
    setDue(null);
    void saveOfferDue(guestId, localDay(), store).then((answer) => {
      if (live) setDue(answer);
    });
    return () => {
      live = false;
    };
  }, [guestId, store]);
  return due;
}

/**
 * A guest's lesson ends here on the days it is due, after its own celebration: Hevalo at his window, what is at stake
 * (a streak of two days or more by name), what an account keeps (the guest's profile lists the same), "Save my
 * progress", which opens the account form over the lesson and keeps everything learned so far (ClaimAccountScreen),
 * and a quiet "Not now" that goes on as the lesson would have. Android's back is "Not now". Nothing moves on by
 * itself, and nothing asks for money.
 */
export function SaveProgressOffer({
  streak = 0,
  onSave,
  onNotNow,
  store = deviceStore,
}: {
  /** The guest's streak in days, as this lesson left it. */
  streak?: number;
  onSave: () => void;
  onNotNow: () => void;
  store?: DeviceStore;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const { user } = useAuth();
  const dir = useDirection();
  const top = useScreenTopInset();
  const bottom = useScreenBottomInset(spacing.lg);
  const title = t('lesson.save.title');
  const onward = useRef(onNotNow);
  onward.current = onNotNow;
  const noted = useRef(false);
  const left = useRef(false);

  // Once, as it is seen.
  const seen = useEffectEvent(() => {
    if (noted.current) return;
    noted.current = true;
    if (user) void markSaveOffered(user.id, localDay(), store);
    AccessibilityInfo.announceForAccessibility?.(title);
  });
  useEffect(() => seen(), []);

  /** The lesson's way on, taken once however many things ask for it. */
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    onward.current();
  }, []);

  useHardwareBack(leave);
  // A badge earned meanwhile waits its turn rather than covering the offer.
  useCelebrationHold(true);

  const reading = { writingDirection: dir.rtl ? 'rtl' : 'ltr' } as const;
  return (
    <View style={[styles.screen, { paddingTop: top }]} testID="lesson-save">
      <ScrollView contentContainerStyle={styles.body}>
        {/* He is there already from the results, and glad. */}
        <HevaloWindow size={WINDOW} flip={dir.rtl} pop={false} reaction="cheer" />
        <Text style={[styles.title, reading, { color: colors.textPrimary }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[styles.text, reading, { color: colors.textSecondary }]}>
          {streak >= 2 ? t('lesson.save.bodyStreak', { count: formatNumber(streak, locale) }) : t('lesson.save.body')}
        </Text>
        <GlassCard style={styles.card}>
          <GuestBenefits />
        </GlassCard>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: bottom }]}>
        <ClayButton label={t('lesson.save.action')} tone="primary" size="large" onPress={onSave} testID="lesson-save-account" />
        <Pressable onPress={leave} accessibilityRole="button" style={({ pressed }) => [styles.notNow, pressed && heldDim]} testID="lesson-save-not-now">
          <Text style={[styles.notNowText, { color: colors.textSecondary }]}>{t('guest.gate.notNow')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: layout.gutter + spacing.sm,
    paddingVertical: spacing.lg,
    maxWidth: layout.column,
    width: '100%',
    alignSelf: 'center',
  },
  title: { ...display(typography.sizes.title), textAlign: 'center', marginTop: spacing.sm },
  text: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center' },
  card: { alignSelf: 'stretch', marginTop: spacing.sm },
  // The ways on keep the foot of the screen, where the lesson's own buttons were.
  bar: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.xs },
  notNow: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  notNowText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, textAlign: 'center' },
});
