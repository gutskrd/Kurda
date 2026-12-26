import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { useCelebrationHold } from '../badges/BadgeCelebrationHost';
import { HevaloWindow } from '../characters/HevaloWindow';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { useHardwareBack } from '../navigation/hardwareBack';
import { useScreenBottomInset, useScreenTopInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { readPermission, requestPermission } from './device';
import { minorStatus, readOfferRecord, saveOfferShown, shouldOfferReminders } from './permission';

/** How tall Hevalo's window stands on the screen. */
const WINDOW = 200;

/** How long the phone has to show its prompt before a second press continues without the answer; a sooner press is the same press twice. */
export const ANSWER_WAIT_MS = 1500;

/** Android's back stays on the screen; the one way on is the button, through the system prompt. */
const stay = (): void => undefined;

/**
 * Whether a lesson's results are followed by the screen below (`shouldOfferReminders` in permission.ts): never
 * asked, an adult, not shown too recently. Null while unknown, and false unless `enabled` (practice has no such
 * screen). Worked out as the results open; a way on pressed before that skips the screen without counting it, and
 * anything unreadable is a reason not to ask.
 */
export function useReminderOffer(enabled: boolean, store: DeviceStore = deviceStore): boolean | null {
  const { client, user } = useAuth();
  const [due, setDue] = useState<boolean | null>(enabled ? null : false);
  // The account fields the rule reads, separately, so it is recomputed only when one changes.
  const minor = user?.minor;
  const guest = user?.guest;
  const birthDateRequired = user?.birthDateRequired;

  useEffect(() => {
    if (!enabled) {
      setDue(false);
      return;
    }
    let active = true;
    setDue(null);
    void (async () => {
      let offer = false;
      try {
        const permission = await readPermission();
        // The cheap answer first: most of the time there is nothing to ask about.
        if (permission.status === 'undetermined') {
          const [record, isMinor] = await Promise.all([readOfferRecord(store), minorStatus({ minor, guest, birthDateRequired }, client)]);
          offer = shouldOfferReminders({ permission, record, minor: isMinor, now: Date.now() });
        }
      } catch {
        offer = false;
      }
      if (active) setDue(offer);
    })();
    return () => {
      active = false;
    };
  }, [enabled, client, minor, guest, birthDateRequired, store]);

  return due;
}

/**
 * The screen before the system notification prompt, last of the moments after a lesson: Hevalo, what he would
 * send (only what the server sends an adult: a streak reminder, a letter, a badge), and one "Continue" button
 * that raises the prompt. Platform guidelines for a pre-prompt screen allow no other way out, so there is no "Not
 * now" or ✕ and Android's back stays. Whatever the answer, the lesson continues; after `ANSWER_WAIT_MS` a second
 * press continues without it. Counted as shown when seen (permission.ts).
 */
export function ReminderOffer({ onDone, store = deviceStore }: { onDone: () => void; store?: DeviceStore }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const top = useScreenTopInset();
  const bottom = useScreenBottomInset(spacing.lg);
  const title = t('lesson.reminder.title');
  // The Android channels are named in the reader's language before the phone asks (device.ts).
  const allName = t('notifications.title');
  const messagesName = t('notifications.pref.messages');
  const onward = useRef(onDone);
  onward.current = onDone;
  const noted = useRef(false);
  const left = useRef(false);
  const askedAt = useRef<number | null>(null);

  // Once, as it is seen.
  const seen = useEffectEvent(() => {
    if (noted.current) return;
    noted.current = true;
    void saveOfferShown(store, Date.now()).catch(() => undefined);
    AccessibilityInfo.announceForAccessibility?.(title);
  });
  useEffect(() => seen(), []);

  useHardwareBack(stay);
  // A badge earned meanwhile waits its turn: its celebration has its own buttons, and this screen has one.
  useCelebrationHold(true);

  /** The lesson's way on, taken once however many things ask for it. */
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    onward.current();
  }, []);

  const ask = useCallback(() => {
    if (askedAt.current !== null) {
      // The phone was asked and nothing came back: the button still continues.
      if (Date.now() - askedAt.current >= ANSWER_WAIT_MS) leave();
      return;
    }
    askedAt.current = Date.now();
    // Either way the answer is the phone's to keep; here it only ends the wait.
    void requestPermission({ all: allName, messages: messagesName }).then(leave, leave);
  }, [allName, messagesName, leave]);

  const reading = { writingDirection: dir.rtl ? 'rtl' : 'ltr' } as const;
  return (
    <View style={[styles.screen, { paddingTop: top }]} testID="lesson-reminders">
      <ScrollView contentContainerStyle={styles.body}>
        {/* He is there already: nothing arrives on this screen but the reader. */}
        <HevaloWindow size={WINDOW} flip={dir.rtl} pop={false} />
        <Text style={[styles.title, reading, { color: colors.textPrimary }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[styles.text, reading, { color: colors.textPrimary }]}>{t('lesson.reminder.body')}</Text>
        <Text style={[styles.note, reading, { color: colors.textSecondary }]}>{t('lesson.reminder.note')}</Text>
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: bottom }]}>
        <ClayButton label={t('common.continue')} tone="primary" size="large" onPress={ask} testID="lesson-reminders-continue" />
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
  text: { fontSize: typography.sizes.text, lineHeight: 26, textAlign: 'center' },
  note: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center' },
  // The way on keeps the foot of the screen, where the lesson's own buttons were.
  bar: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
});
