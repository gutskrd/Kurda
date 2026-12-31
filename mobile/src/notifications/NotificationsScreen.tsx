import { useCallback, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { PressableScale } from '../theme/MotionParts';
import { Toggle } from '../theme/Toggle';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';
import { isMaintenance } from '../api/errors';
import { useIntents } from '../api/optimistic';
import { haptic } from '../feedback/haptics';
import { SendErrorNotice } from '../reports/SendError';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { SettingsRow, SettingsSection, SettingsSwitch } from '../settings/list';
import { GradientBackground } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { DevicePushControl } from '../push/DevicePushControl';
import { useDirection } from '../reports/direction';
import {
  CATEGORY_ICON,
  CATEGORY_LABEL,
  NOTIFICATION_CATEGORIES,
  formatMinute,
  quietEnabled,
  stepMinute,
  type NotificationCategory,
  type NotificationPrefs,
} from './prefs.js';

const DEFAULT_QUIET = { start: 22 * 60, end: 7 * 60 };

/** Quiet hours as one setting: the server takes both ends together, or neither. */
interface Quiet {
  start: number | null;
  end: number | null;
}

/**
 * This phone's notification permission, the per-category switches, and quiet hours. News and offers are for known
 * adults alone, and anyone else is told the night their age keeps quiet.
 */
export function NotificationsScreen({ onExit }: { onExit: () => void }) {
  const { client, user, isGuest } = useAuth();
  const { t, locale } = useI18n();
  /*
   * Anyone not known to be an adult sees the week's learned days on Home until they turn streak reminders on, so for
   * them the switch is named for both: the day count and its reminder.
   */
  const daily = !!user && !isGuest && user.knownAdult !== true;
  // the server refuses offers to anyone else
  const categories = NOTIFICATION_CATEGORIES.filter((cat) => cat !== 'marketing' || user?.knownAdult === true);
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    void client.get<NotificationPrefs>('/me/notification-prefs').then((res) => {
      if (res.ok) {
        setPrefs(res.data);
        setError(null);
      } else {
        setError(res.error);
      }
    });
  }, [client]);

  useFocusEffect(useCallback(() => load(), [load]));

  /*
   * A change is shown before it is sent, since a switch that waits for a round trip reads as one that did not
   * register. Each switch, and quiet hours as one, keeps its own request; a refusal puts back only that one and the
   * reason is said above the list, as on the website.
   */
  const [saveError, setSaveError] = useState<ApiError | null>(null);
  const refused = (error: ApiError): void => {
    // Hevalo being offline is shown by the screen over the app; the switch still goes back.
    if (isMaintenance(error)) return;
    haptic('error');
    setSaveError(error);
  };
  const put = async (patch: Partial<NotificationPrefs>) => {
    const res = await client.put<NotificationPrefs>('/me/notification-prefs', patch);
    if (res.ok) setPrefs(res.data);
    return res;
  };
  const switches = useIntents<NotificationCategory, boolean, NotificationPrefs>((cat, on) => put({ [cat]: on }), { failed: refused });
  const quietHours = useIntents<'quiet', Quiet, NotificationPrefs>((_key, q) => put({ quietStartMin: q.start, quietEndMin: q.end }), {
    failed: refused,
    same: (a, b) => a.start === b.start && a.end === b.end,
  });
  const setCategory = (cat: NotificationCategory, on: boolean): void => {
    if (!prefs) return;
    setSaveError(null);
    switches.want(cat, on, prefs[cat]);
  };
  const setQuiet = (next: Quiet): void => {
    if (!prefs) return;
    setSaveError(null);
    quietHours.want('quiet', next, { start: prefs.quietStartMin, end: prefs.quietEndMin });
  };
  // The settings as they are drawn: the server's, with each change still on its way laid over them.
  const quietShown = prefs ? quietHours.shown('quiet', { start: prefs.quietStartMin, end: prefs.quietEndMin }) : null;
  const shown: NotificationPrefs | null = prefs && quietShown && {
    ...prefs,
    ...Object.fromEntries(NOTIFICATION_CATEGORIES.map((cat) => [cat, switches.shown(cat, prefs[cat])])),
    quietStartMin: quietShown.start,
    quietEndMin: quietShown.end,
  };

  return (
    <GradientBackground>
      <View style={styles.screen}>
        {/* Named as the gear that opens it and the Settings row name it, since the list it came from is
           "Notifications". */}
        <ScreenHeader title={t('settings.notifications')} onBack={onExit} />
        <AsyncBoundary loading={!shown} error={!shown ? error : null} onRetry={load} skeleton={<PrefsSkeleton />}>
          {() => {
            if (!shown) return null;
            const quiet = quietEnabled(shown);
            const night = shown.night
              ? t('notifications.night', { from: formatMinute(shown.night.startMin, locale), to: formatMinute(shown.night.endMin, locale) })
              : null;
            const quietNote = [quiet ? t('notifications.quietHoursHelp') : null, night].filter(Boolean).join(' ');
            return (
        <ScrollView contentContainerStyle={styles.content}>
          <SendErrorNotice error={saveError} onDismiss={() => setSaveError(null)} style={styles.notice} />
          {/* Whether the phone lets anything through at all, before what to send. */}
          <DevicePushControl />
          <SettingsSection title={t('notifications.categories')} first>
            {categories.map((cat: NotificationCategory) => (
              <SettingsSwitch
                key={cat}
                icon={CATEGORY_ICON[cat]}
                title={cat === 'streak' && daily ? t('notifications.pref.dailyStreak') : t(CATEGORY_LABEL[cat])}
                subtitle={cat === 'streak' && daily ? t('notifications.pref.dailyStreakHint') : undefined}
                value={shown[cat]}
                onValueChange={(on) => setCategory(cat, on)}
              />
            ))}
          </SettingsSection>
          <SettingsSection title={t('notifications.quietHours')} footer={quietNote || undefined}>
            <SettingsSwitch
              icon="moon"
              title={t('notifications.enableQuietHours')}
              value={quiet}
              onValueChange={(on) => setQuiet(on ? DEFAULT_QUIET : { start: null, end: null })}
            />
            {quiet ? (
              <>
                <TimeRow
                  label={t('notifications.quietFrom')}
                  earlier={t('notifications.quietFromEarlier')}
                  later={t('notifications.quietFromLater')}
                  minute={shown.quietStartMin!}
                  onStep={(dir) => setQuiet({ start: stepMinute(shown.quietStartMin!, dir), end: shown.quietEndMin })}
                />
                <TimeRow
                  label={t('notifications.quietTo')}
                  earlier={t('notifications.quietToEarlier')}
                  later={t('notifications.quietToLater')}
                  minute={shown.quietEndMin!}
                  onStep={(dir) => setQuiet({ start: shown.quietStartMin, end: stepMinute(shown.quietEndMin!, dir) })}
                />
              </>
            ) : null}
          </SettingsSection>
        </ScrollView>
            );
          }}
        </AsyncBoundary>
      </View>
    </GradientBackground>
  );
}

/** The settings while they load: each kind's row with its switch, and quiet hours under them. */
function PrefsSkeleton(): React.JSX.Element {
  const dir = useDirection();
  const { t } = useI18n();
  const row = (i: number) => (
    <View key={i} style={[styles.row, { flexDirection: dir.row }]}>
      <SkeletonText size={typography.sizes.text} width={i % 2 ? '38%' : '52%'} raised style={styles.flex} />
      <SwitchSkeleton />
    </View>
  );
  return (
    <View style={styles.content} accessibilityLabel={t('common.loading')}>
      <SkeletonText size={typography.sizes.text} width={88} style={styles.sectionSkeleton} />
      {NOTIFICATION_CATEGORIES.map((_, i) => row(i))}
      <SkeletonText size={typography.sizes.text} width={96} style={styles.sectionSkeleton} />
      {row(NOTIFICATION_CATEGORIES.length)}
    </View>
  );
}

/**
 * A switch's place in grey at exactly the platform switch's size: one is drawn unseen underneath to take the room,
 * since each platform sizes it differently.
 */
function SwitchSkeleton(): React.JSX.Element {
  return (
    <View>
      <View style={styles.unseen} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Toggle value={false} disabled />
      </View>
      <Skeleton width="100%" height="100%" radius={radii.pill} raised style={StyleSheet.absoluteFill} />
    </View>
  );
}

/**
 * A time in quiet hours with a step either side, each named for what it does ("start half an hour earlier"), since "−"
 * and "+" read aloud say nothing; `stepMinute` moves by that half hour.
 */
function TimeRow({ label, earlier, later, minute, onStep }: { label: string; earlier: string; later: string; minute: number; onStep: (dir: 1 | -1) => void }) {
  const { colors } = useTheme();
  const { locale } = useI18n();
  return (
    <SettingsRow
      icon="clock"
      title={label}
      trailing={
        <View style={styles.stepper}>
          {/* Each step stands alone with the time between them, so it reaches a fingertip past every edge, inside its
             row. */}
          <PressableScale
            onPress={() => onStep(-1)}
            style={[styles.stepBtn, { backgroundColor: colors.controlTrack }]}
            reach="open"
            accessibilityRole="button"
            accessibilityLabel={earlier}
          >
            <Text style={[styles.stepText, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>−</Text>
          </PressableScale>
          <Text style={[styles.time, { color: colors.textPrimary }]}>{formatMinute(minute, locale)}</Text>
          <PressableScale
            onPress={() => onStep(1)}
            style={[styles.stepBtn, { backgroundColor: colors.controlTrack }]}
            reach="open"
            accessibilityRole="button"
            accessibilityLabel={later}
          >
            <Text style={[styles.stepText, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>+</Text>
          </PressableScale>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing.xl },
  notice: { marginHorizontal: layout.gutter, marginTop: spacing.md, marginBottom: 0 },
  sectionSkeleton: { marginTop: spacing.lg, marginBottom: spacing.sm, marginHorizontal: layout.gutter },
  flex: { flex: 1 },
  unseen: { opacity: 0 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: layout.gutter },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepBtn: { width: 36, height: 36, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // Wide enough for "10:00 PM", so the two rows' steps line up whatever the times.
  time: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, minWidth: 80, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
