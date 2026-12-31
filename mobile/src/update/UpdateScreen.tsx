import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, BackHandler, Linking, Platform, StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AppUpdate } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { HevaloWindow } from '../characters/HevaloWindow';
import { APP_VERSION, storeUrl } from '../feedback/appInfo';
import { useI18n } from '../i18n/I18nContext';
import { checkStatus } from '../maintenance/maintenance';
import { useCurrentRoute } from '../navigation/currentRoute';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { BottomSheet } from '../theme/BottomSheet';
import { SHEET_RANK, useSheetTurn } from '../theme/sheetTurns';
import { display } from '../theme/fonts';
import { ClayButton, GradientBackground } from '../theme/glass';
import { heldDim } from '../theme/MotionParts';
import { duration } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { useNewest } from '../theme/useNewest';
import { mayOffer, snoozeOffer, useAppUpdate } from './appUpdate';

/** A newer version is asked about on coming back to the app at most this often; a required one every time. */
const FOREGROUND_CHECK_MS = 6 * 3_600_000;
/** The screens an offer never covers: the person is in the middle of learning. */
const LESSON_ROUTES: ReadonlySet<string> = new Set(['Lesson', 'Practice', 'JumpTest', 'NextLesson']);
/** Where "Update" goes while the store address is not known yet (an iPhone build before its App Store listing). */
const FALLBACK_URL = 'https://hevalo.app';
const WINDOW = 180;
const OFFER_WINDOW = 120;

function openStore(): void {
  void Linking.openURL(storeUrl(Platform.OS) ?? FALLBACK_URL).catch(() => undefined);
}

/**
 * Asking people to update the app (update/appUpdate.ts), mounted once at the root beside the offline screen. An app
 * too old to be used gets the update screen over everything; one with a newer version in the store is offered it once
 * a launch, never over a lesson, until "Not now", which rests it for a week. Asks `GET /status` at launch and on
 * coming back to the app: every time while an update is required, so the screen goes once the person has updated or
 * the requirement is lifted, otherwise every few hours.
 */
export function UpdateHost(): React.JSX.Element | null {
  const { client } = useAuth();
  const update = useAppUpdate();
  const route = useCurrentRoute();
  const [offer, setOffer] = useState<AppUpdate | null>(null);
  const asked = useRef(0);
  const launched = useRef(false);
  const required = update?.required === true;
  const requiredRef = useRef(required);
  useNewest(requiredRef, required);

  useEffect(() => {
    const ask = (): void => {
      asked.current = Date.now();
      void checkStatus(client);
    };
    ask();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && (requiredRef.current || Date.now() - asked.current >= FOREGROUND_CHECK_MS)) ask();
    });
    return () => sub?.remove();
  }, [client]);

  // The launch's answer decides the offer; later answers only bring the update screen up or down.
  useEffect(() => {
    if (launched.current || !update) return;
    launched.current = true;
    if (update.required) return;
    let live = true;
    void mayOffer(update.latest).then((ok) => {
      if (live && ok) setOffer(update);
    });
    return () => {
      live = false;
    };
  }, [update]);

  const later = useCallback(() => {
    if (offer) void snoozeOffer(offer.latest);
    setOffer(null);
  }, [offer]);

  const offering = !required && offer !== null && !(update && !update.latest) && !(route.name && LESSON_ROUTES.has(route.name));
  const turn = useSheetTurn(SHEET_RANK.update, offering);

  if (required) return <RequiredUpdate update={update} />;
  if (!offer || !turn) return null;
  return (
    <UpdateOffer
      update={offer}
      onUpdate={() => {
        setOffer(null);
        openStore();
      }}
      onLater={later}
    />
  );
}

/** "Your version 1.0 · Newest 1.2", or only the first while the newest is not set. */
function useVersionLine(latest: string | null): string {
  const { t } = useI18n();
  return latest ? t('update.versions', { current: APP_VERSION, latest }) : t('update.yourVersion', { current: APP_VERSION });
}

/** The update screen: the one way on is the store. Drawn over the whole app, the offline screen excepted. */
export function RequiredUpdate({ update }: { update: AppUpdate }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const versions = useVersionLine(update.latest);

  // A gentle fade in; nothing at all for somebody who has asked for less motion.
  const enter = useAnimated(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) {
      enter.setValue(1);
      return;
    }
    timing(enter, 1, duration.slow).start();
  }, [enter, reduceMotion]);

  // The screens underneath stay put: Android's back must not navigate them unseen.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal testID="update-required">
      <GradientBackground>
        <Animated.View style={[styles.screen, { opacity: enter, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
          <ScrollView contentContainerStyle={styles.body}>
            <HevaloWindow size={WINDOW} flip={dir.rtl} pop={!reduceMotion} />
            <Text style={[styles.title, dir.text, styles.center, { color: colors.textPrimary }]} accessibilityRole="header">
              {t('update.required.title')}
            </Text>
            <Text style={[styles.text, dir.text, styles.center, { color: colors.textPrimary }]}>{t('update.required.body')}</Text>
            <View style={[styles.pill, { backgroundColor: colors.controlTrack }]}>
              <Text style={[styles.pillText, dir.text, { color: colors.textSecondary }]}>{versions}</Text>
            </View>
          </ScrollView>
          <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
            <ClayButton label={t('update.now')} tone="primary" size="large" icon="download" onPress={openStore} testID="update-now" />
          </View>
        </Animated.View>
      </GradientBackground>
    </View>
  );
}

/** A newer Hevalo in the store, offered in a sheet; swiping it away is "Not now". */
export function UpdateOffer({ update, onUpdate, onLater }: { update: AppUpdate; onUpdate: () => void; onLater: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const versions = useVersionLine(update.latest);
  return (
    <BottomSheet visible onClose={onLater} contentStyle={styles.sheet} testID="update-offer">
      <HevaloWindow size={OFFER_WINDOW} flip={dir.rtl} reaction="cheer" />
      <Text style={[styles.title, dir.text, styles.center, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('update.offer.title')}
      </Text>
      <Text style={[styles.text, dir.text, styles.center, { color: colors.textPrimary }]}>{t('update.offer.body')}</Text>
      <Text style={[styles.note, dir.text, styles.center, { color: colors.textSecondary }]}>{versions}</Text>
      <View style={styles.actions}>
        <ClayButton label={t('update.now')} tone="primary" size="large" icon="download" onPress={onUpdate} testID="update-offer-now" />
        <Pressable onPress={onLater} accessibilityRole="button" style={({ pressed }) => [styles.later, pressed && heldDim]} testID="update-offer-later">
          <Text style={[styles.laterText, { color: colors.textSecondary }]}>{t('update.notNow')}</Text>
        </Pressable>
      </View>
    </BottomSheet>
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
  title: { ...display(typography.sizes.title), marginTop: spacing.sm },
  text: { fontSize: typography.sizes.text, lineHeight: 26 },
  note: { fontSize: typography.sizes.text, lineHeight: 22 },
  center: { textAlign: 'center' },
  pill: { paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  pillText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  // The way on keeps the foot of the screen, under the thumb.
  bar: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, width: '100%', maxWidth: layout.column, alignSelf: 'center' },
  sheet: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm },
  actions: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm },
  later: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.md },
  laterText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
