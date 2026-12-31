import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Alert } from '../../theme/Alert';
import { Text } from '../../theme/Text';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useAuth } from '../../auth/AuthContext';
import { isGoogleConfigured, signInWithGoogle } from '../../auth/google';
import { useLastWayIn } from '../../auth/lastWayIn';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { currentMaintenance } from '../../maintenance/maintenance';
import { GoogleMark } from '../../theme/BrandMark';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { usePressSink } from '../../theme/animate';
import { CLAY_LIP } from '../../theme/glass';
import { heldDim } from '../../theme/MotionParts';
import { Pressable } from '../../theme/Pressable';
import { useTheme } from '../../theme/ThemeProvider';
import { blend } from '../../theme/tileTones';
import { fitted, fontScaleCap, radii, spacing, typography } from '../../theme/tokens';
import { useDirection } from '../../reports/direction';
import { SKY_GREEN } from '../../welcome/SkyParts';

/**
 * Apple and Google sign-in, shared by the sign-in choice (welcome/Finale), LoginScreen and ClaimAccountScreen so they never drift apart.
 * Signed in as a guest, the same sign-in claims the guest's account (api/src/auth/oauth.ts), keeping their progress.
 */

/** Whether this phone and build offer either at all, known at the first draw; Apple's own answer comes a moment later. */
export const offersProvider = (): boolean => Platform.OS === 'ios' || isGoogleConfigured;

/** The name shared with Apple as one line, given name then family name; null when none was shared. */
function appleFullName(name: AppleAuthentication.AppleAuthenticationFullName | null): string | null {
  const joined = [name?.givenName, name?.familyName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  return joined || null;
}

/**
 * Whether Apple's button may show (iOS 13 and later, per App Store rules), and the two sign-ins. The native sheet
 * and the server exchange fail separately, and each alert's title says which; the message is always in the
 * reader's language, never the SDK's English.
 */
export function useSocialSignIn(): { appleAvailable: boolean; onApple: () => Promise<void>; onGoogle: () => Promise<void> } {
  const { oauthSignIn } = useAuth();
  const { t } = useI18n();
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void AppleAuthentication.isAvailableAsync().then((ok) => active && setAppleAvailable(ok));
    return () => {
      active = false;
    };
  }, []);

  const onApple = async () => {
    let cred: AppleAuthentication.AppleAuthenticationCredential;
    try {
      cred = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return; // Cancelled by the user, not an error.
      Alert.alert(t('welcome.appleFailed'), t('common.tryAgain'));
      return;
    }
    if (!cred.identityToken) {
      Alert.alert(t('welcome.appleFailed'), t('welcome.appleNoToken'));
      return;
    }
    try {
      // The one-time authorization code lets the server revoke the Apple token if the account is deleted; Apple shares
      // the name on the first sign-in only.
      const err = await oauthSignIn('apple', cred.identityToken, {
        authorizationCode: cred.authorizationCode,
        fullName: appleFullName(cred.fullName),
      });
      // Maintenance is shown by the screen over the app, not by an alert.
      if (err && !currentMaintenance()) Alert.alert(t('welcome.couldNotSignIn'), err);
    } catch {
      // Never let a failure after the Apple sheet pass silently.
      Alert.alert(t('welcome.signInError'), t('welcome.tryAgainOrEmail'));
    }
  };

  const onGoogle = async () => {
    // The native sheet and the backend exchange are separate failure domains.
    const res = await signInWithGoogle();
    if (res.kind === 'cancelled') return; // Cancelled by the user, not an error.
    // The button is hidden in builds without Google client ids; this is a safeguard.
    if (res.kind === 'not-configured') return;
    if (res.kind === 'error') {
      // Our own message, under a title that says the Google sheet failed.
      Alert.alert(t('welcome.googleFailed'), res.messageKey === 'welcome.googleFailed' ? t('common.tryAgain') : t(res.messageKey));
      return;
    }
    try {
      const err = await oauthSignIn('google', res.idToken);
      if (err && !currentMaintenance()) Alert.alert(t('welcome.couldNotSignIn'), err);
    } catch {
      Alert.alert(t('welcome.signInError'), t('welcome.tryAgainOrEmail'));
    }
  };

  return { appleAvailable, onApple, onGoogle };
}

/**
 * Apple's own button, black on light and white on dark unless `white` asks for white on both (a page with a picture
 * of its own behind it), the height of the buttons beside it and, when white, standing on a `lip` as they do.
 */
export function AppleButton({ onPress, white = false, lip }: { onPress: () => void; white?: boolean; lip?: string }): React.JSX.Element {
  const { scheme, colors } = useTheme();
  const isWhite = white || scheme === 'dark';
  return (
    <View style={styles.stand}>
      {/* A black button needs no lip: black under black would only make it taller. */}
      {isWhite ? <View style={[styles.lip, { backgroundColor: lip ?? colors.neutralLip }]} /> : null}
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={isWhite ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
        cornerRadius={radii.lg}
        style={styles.appleButton}
        onPress={onPress}
      />
    </View>
  );
}

/** A small tag on a button's top corner, such as the way in used last time; read after the button by a screen reader. */
export function Tagged({ tag, children }: { tag: string | null; children: ReactNode }): React.JSX.Element {
  const dir = useDirection();
  return (
    <View>
      {children}
      {tag ? (
        <View pointerEvents="none" style={[styles.tag, dir.rtl ? styles.tagLeft : styles.tagRight]}>
          <Text style={styles.tagText} maxFontSizeMultiplier={fontScaleCap.fixedBox}>{tag}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * The other ways in, under a question for an email address: whoever came with Apple or Google finds the same button
 * here, and the one used last on this phone is marked. Somebody new makes an account by it, so the page names the terms.
 */
export function OtherWaysIn(): React.JSX.Element | null {
  const { appleAvailable, onApple, onGoogle } = useSocialSignIn();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const last = useLastWayIn();
  if (!appleAvailable && !isGoogleConfigured) return null;
  return (
    <View style={styles.ways} testID="other-ways">
      <View style={[styles.or, { flexDirection: dir.row }]}>
        <View style={[styles.rule, { backgroundColor: colors.separator }]} />
        <Text style={[styles.orText, { color: colors.textSecondary }]}>{t('auth.or')}</Text>
        <View style={[styles.rule, { backgroundColor: colors.separator }]} />
      </View>
      {appleAvailable ? (
        <Tagged tag={last === 'apple' ? t('welcome.lastUsed') : null}>
          <AppleButton onPress={() => void onApple()} />
        </Tagged>
      ) : null}
      {isGoogleConfigured ? (
        <Tagged tag={last === 'google' ? t('welcome.lastUsed') : null}>
          <GoogleButton onPress={() => void onGoogle()} />
        </Tagged>
      ) : null}
    </View>
  );
}

/** What Apple or Google hands Hevalo and who sees it, under their buttons: the name becomes the profile's display name. */
export function ProviderNote(): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  return <Text style={[styles.note, { color: colors.textSecondary }]}>{t('welcome.providerShares')}</Text>;
}

/** Continue with Google, on Google's own surface, standing on `lip` where the page gives one. */
export function GoogleButton({ onPress, lip }: { onPress: () => void; lip?: string }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <MethodButton mark={<GoogleMark size={18} />} label={t('welcome.google')} onPress={onPress} background={GOOGLE_SURFACE} foreground={GOOGLE_INK} lip={lip} />
  );
}

// Google's own colours, the only untinted ones here: another company's mark is not ours to recolour, even in dark mode.
const GOOGLE_SURFACE = '#FFFFFF';
const GOOGLE_INK = '#1F1F1F';

/**
 * One sign-in method button: the words alone, or led by `mark`, another company's logo in its own colours. It stands on
 * a lip, a step darker than its face unless `lip` says otherwise, and sinks into it under the finger with a light
 * haptic, as every chunky button does.
 */
export function MethodButton({
  mark,
  label,
  onPress,
  background,
  foreground,
  lip,
}: {
  label: string;
  onPress: () => void;
  background: string;
  foreground: string;
  lip?: string;
  mark?: React.JSX.Element;
}) {
  // The mark leads on the side the language starts from, like a ClayButton's icon.
  const dir = useDirection();
  const press = usePressSink(CLAY_LIP);
  const reduce = useReducedMotion();
  return (
    <Pressable
      onPress={() => {
        haptic('tap');
        onPress();
      }}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="button"
      reachSize={METHOD_SIZE}
      style={({ pressed }) => [styles.stand, pressed && reduce && heldDim]}
    >
      <View style={[styles.lip, { backgroundColor: lip ?? blend('#000000', background, LIP_SHADE) }]} />
      <Animated.View style={[styles.method, { flexDirection: dir.row, backgroundColor: background, transform: [{ translateY: press.sink }] }]}>
        {mark}
        <Text style={[styles.methodText, { color: foreground }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/** How much darker a lip is than its face, where the page gives none. */
const LIP_SHADE = 0.16;
/** Every method button is the height iOS gives a full-width main button, as Apple's is. */
const METHOD_SIZE = { height: 50 } as const;
/** A tag on a button's corner is small: it marks the button, it is not one. */
const TAG_FIT = 0.72;
const TAG_INK = '#0A2A17';

const styles = StyleSheet.create({
  ways: { alignSelf: 'stretch', gap: spacing.md, marginBottom: spacing.sm },
  or: { alignItems: 'center', gap: spacing.ms },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  orText: { fontSize: typography.sizes.text },
  // The button stands on its lip: room under the face, and the lip the face's shape, set that far down.
  stand: { paddingBottom: CLAY_LIP },
  lip: { position: 'absolute', left: 0, right: 0, top: CLAY_LIP, bottom: 0, borderRadius: radii.lg },
  // Apple's native button has no intrinsic height; match the method buttons beside it.
  appleButton: { height: METHOD_SIZE.height, width: '100%' },
  method: {
    minHeight: METHOD_SIZE.height,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.ml,
    borderRadius: radii.lg,
  },
  methodText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, flexShrink: 1, textAlign: 'center' },
  note: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center' },
  // The sky's green, on which every page with these buttons stands.
  tag: { backgroundColor: SKY_GREEN, position: 'absolute', top: -spacing.ms + 2, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill },
  tagRight: { right: spacing.ms },
  tagLeft: { left: spacing.ms },
  tagText: { color: TAG_INK, fontSize: fitted(typography.sizes.text, TAG_FIT), fontWeight: typography.weights.semibold },
});
