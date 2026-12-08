import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { offersJump, type RoadPlan } from '@kurda/shared';
import { Text } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import { useAuth } from '../../auth/AuthContext';
import { isGoogleConfigured } from '../../auth/google';
import { useI18n } from '../../i18n/I18nContext';
import { AgreeLine } from '../../legal/links';
import { RoadCard } from '../../road/RoadCard';
import { heldDim } from '../../theme/MotionParts';
import { ClayButton } from '../../theme/glass';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing, typography } from '../../theme/tokens';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { AppleButton, GoogleButton, MethodButton, ProviderNote, useSocialSignIn } from './SocialSignIn';

/**
 * The sign-in choice, as a step of the first-run flow. With a road just built (pressing it goes back to change it),
 * learning leads: one button starts the first lesson as a guest (`onFirstLesson`), with the existing account under it,
 * and making the account now comes after. Without one (a later launch), the ways to an account lead and trying as a guest is a
 * quieter link. Apple, Google and email always stand together at the same size, as the stores ask; Apple's button
 * shows only where the OS supports it (iOS 13+), and Google's only in builds with its client ids
 * (docs/auth/google-signin.md). `beforeProvider` runs just before Apple or Google is asked.
 */
export function AccountChoice({
  road,
  onEmail,
  onEditRoad,
  onSignIn,
  onGuest,
  onFirstLesson,
  starting = false,
  startError = null,
  onChildCode,
  beforeProvider,
}: {
  road: RoadPlan | null;
  onEmail: () => void;
  onEditRoad: () => void;
  onSignIn: () => void;
  onGuest: () => void;
  /** Starts the first lesson as a guest, where a road was built. */
  onFirstLesson?: () => void;
  /** The guest session is being started. */
  starting?: boolean;
  /** Why the first lesson could not start, said under its button. */
  startError?: string | null;
  onChildCode: () => void;
  beforeProvider: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { appleAvailable, onApple, onGoogle } = useSocialSignIn();

  const link = (label: string, onPress: () => void, tone: 'primary' | 'quiet', testID: string): React.JSX.Element => (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.link, pressed && heldDim]} accessibilityRole="button" testID={testID}>
      <Text style={[styles.linkText, { color: tone === 'primary' ? colors.primary : colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );

  const methods = (
    <View style={styles.methods}>
      {appleAvailable ? (
        <AppleButton
          onPress={() => {
            beforeProvider();
            void onApple();
          }}
        />
      ) : null}
      {/* Only in builds with Google client ids: a button that leads nowhere reads as an unfinished app. */}
      {isGoogleConfigured ? (
        <GoogleButton
          onPress={() => {
            beforeProvider();
            void onGoogle();
          }}
        />
      ) : null}
      <MethodButton icon="mail-fill" label={t('welcome.email')} onPress={onEmail} background={colors.primary} foreground={colors.textOnPrimary} />
      {appleAvailable || isGoogleConfigured ? <ProviderNote /> : null}
    </View>
  );

  if (road && onFirstLesson) {
    return (
      <View style={styles.choice}>
        <RoadCard road={{ name: road.name, title: road.title, for: road.for }} goal={road.goal} onEdit={onEditRoad} testID="welcome-road" />
        <ClayButton
          // Someone who knows some Kurdish starts on the road, offered the test to skip ahead, rather than lesson one.
          label={offersJump(road.level) ? t('guide.guest.start') : t('welcome.firstLesson')}
          tone="primary"
          size="large"
          busy={starting}
          onPress={onFirstLesson}
          style={styles.lead}
          testID="welcome-first-lesson"
        />
        {startError ? (
          <Text style={[styles.error, { color: colors.danger }]} accessibilityLiveRegion="polite">
            {startError}
          </Text>
        ) : null}
        {link(t('welcome.haveAccount'), onSignIn, 'primary', 'welcome-sign-in')}
        {/* Making the account now stays a full choice, only second to trying the lesson first. */}
        <Text style={[styles.or, { color: colors.textSecondary }]} accessibilityRole="header">
          {t('welcome.orAccount')}
        </Text>
        {methods}
        {link(t('child.code.entry'), onChildCode, 'quiet', 'welcome-child-code')}
        {/* Terms and privacy: guest sessions, Apple and Google make accounts too. */}
        <AgreeLine style={styles.agree} />
        {__DEV__ ? <ApiCheck /> : null}
      </View>
    );
  }

  return (
    <View style={styles.choice}>
      {road ? (
        <RoadCard road={{ name: road.name, title: road.title, for: road.for }} goal={road.goal} onEdit={onEditRoad} testID="welcome-road" />
      ) : null}
      {methods}

      {link(t('welcome.haveAccount'), onSignIn, 'primary', 'welcome-sign-in')}
      {/* Deliberately quieter than signing in: they are for someone not ready to choose, and a child's own phone. */}
      {link(t('welcome.guest'), onGuest, 'quiet', 'welcome-guest')}
      {link(t('child.code.entry'), onChildCode, 'quiet', 'welcome-child-code')}

      {/* Terms and privacy: Apple, Google and guest sessions make accounts too. */}
      <AgreeLine style={styles.agree} />
      {__DEV__ ? <ApiCheck /> : null}
    </View>
  );
}

/** Development only: which API this build talks to and whether it answers, so a silent sign-in has an obvious cause. */
function ApiCheck(): React.JSX.Element {
  const { colors } = useTheme();
  const { baseUrl } = useAuth();
  const [conn, setConn] = useState<'checking' | 'ok' | 'fail'>('checking');
  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    fetch(`${baseUrl}/health`, { signal: ctrl.signal })
      .then((r) => active && setConn(r.ok ? 'ok' : 'fail'))
      .catch(() => active && setConn('fail'))
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [baseUrl]);
  return (
    <View style={styles.diag}>
      <Text style={[styles.diagText, { color: colors.textSecondary }]} numberOfLines={1}>
        API: {baseUrl.replace(/^https?:\/\//, '')}
      </Text>
      <Text style={[styles.diagText, { color: conn === 'ok' ? colors.success : conn === 'fail' ? colors.danger : colors.textSecondary }]}>
        {conn === 'checking' ? 'checking connection…' : conn === 'ok' ? 'reachable ✓' : 'unreachable ✗'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  choice: { gap: spacing.sm },
  methods: { gap: spacing.md, marginTop: spacing.sm, marginBottom: spacing.xs },
  lead: { marginTop: spacing.sm },
  error: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  or: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center', marginTop: spacing.md },
  link: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  // Centred on every line: the German label wraps at 320 points.
  linkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, textAlign: 'center' },
  agree: { marginTop: spacing.md, paddingHorizontal: spacing.md },
  diag: { marginTop: spacing.xl, alignItems: 'center', gap: 2 },
  diagText: { fontSize: typography.sizes.text },
});
