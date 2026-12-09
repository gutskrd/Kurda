import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { offersJump, wallLightInk, type RoadPlan } from '@kurda/shared';
import LOGO from '../../../assets/logo-mark.png';
import { Text } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import { useAuth } from '../../auth/AuthContext';
import { isGoogleConfigured } from '../../auth/google';
import { useLastWayIn, type WayIn } from '../../auth/lastWayIn';
import { useI18n } from '../../i18n/I18nContext';
import { AgreeLine } from '../../legal/links';
import { BackButton } from '../../navigation/BackButton';
import { useDirection } from '../../reports/direction';
import { display } from '../../theme/fonts';
import { heldDim } from '../../theme/MotionParts';
import { ClayButton } from '../../theme/glass';
import { useTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { AppleButton, GoogleButton, MethodButton, Tagged, useSocialSignIn } from './SocialSignIn';

/**
 * The sign-in choice, a page of its own over the wall with the afternoon light on it (auth/WallLight.tsx): the light
 * above, and at the foot the logo, the ways in, a few small links and the terms. With a road just built, learning
 * leads: one button starts the first lesson as a guest (`onFirstLesson`), and the account can be made now or later.
 * Without one (a later launch), the ways to an account lead and trying first is a small link. Apple, Google and email
 * always stand together at the same size, as the stores ask; Apple's button shows only where the OS supports it (iOS
 * 13+), Google's only in builds with its client ids (docs/auth/google-signin.md), and the way used last on this phone
 * wears a small tag. `beforeProvider` runs just before Apple or Google is asked; `onLightRoom` hears, in window points,
 * where the page's words begin, so the light keeps above them.
 */
export function AccountChoice({
  road,
  onEmail,
  onSignIn,
  onGuest,
  onFirstLesson,
  starting = false,
  startError = null,
  onChildCode,
  beforeProvider,
  onBack,
  onLightRoom,
}: {
  road: RoadPlan | null;
  onEmail: () => void;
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
  /** Back to the step before, where there is one: the road's last question, to change it. */
  onBack?: (() => void) | null;
  onLightRoom?: (top: number) => void;
}): React.JSX.Element {
  const { scheme } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { appleAvailable, onApple, onGoogle } = useSocialSignIn();
  const ink = wallLightInk(scheme === 'dark');
  const last = useLastWayIn();
  const tagFor = (way: WayIn): string | null => (last === way ? t('welcome.lastUsed') : null);
  const tagInk = { back: ink.tag, ink: ink.tagInk };
  const lesson = road && onFirstLesson ? { level: road.level, start: onFirstLesson } : null;

  // Where the words begin, measured on the window, so the picture behind the whole page can keep its light above them.
  const words = useRef<View>(null);
  const [laid, setLaid] = useState(0);
  useEffect(() => {
    words.current?.measureInWindow((_x, y) => {
      if (Number.isFinite(y) && y > 0) onLightRoom?.(y);
    });
  }, [laid, onLightRoom]);

  const link = (label: string, onPress: () => void, main: boolean, testID: string): React.JSX.Element => (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && heldDim} accessibilityRole="button" reachSize={LINK_LINE} testID={testID}>
      <Text style={[styles.linkText, main && styles.linkMain, { color: main ? ink.ink : ink.soft }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={styles.page}>
      {onBack ? (
        <View style={[styles.top, { flexDirection: dir.row }]}>
          <BackButton onPress={onBack} testID="step-back" />
        </View>
      ) : null}
      {/* The wall and its light, left clear. */}
      <View style={styles.room} />

      <View ref={words} onLayout={() => setLaid((n) => n + 1)} style={styles.words}>
        <View style={[styles.brand, { flexDirection: dir.row }]}>
          <Image source={LOGO} style={styles.logo} accessibilityIgnoresInvertColors />
          <Text style={[styles.name, { color: ink.ink }]} accessibilityRole="header">
            Hevalo
          </Text>
        </View>

        {lesson ? (
          <>
            <Text style={[styles.line, { color: ink.soft }]}>{t('register.road.title')}</Text>
            <ClayButton
              // Someone who knows some Kurdish starts on the road, offered the test to skip ahead, rather than lesson one.
              label={offersJump(lesson.level) ? t('guide.guest.start') : t('welcome.firstLesson')}
              tone="primary"
              size="large"
              busy={starting}
              onPress={lesson.start}
              testID="welcome-first-lesson"
            />
            {startError ? (
              <Text style={[styles.error, { color: ink.ink }]} accessibilityLiveRegion="polite">
                {startError}
              </Text>
            ) : null}
          </>
        ) : null}

        <View style={styles.methods}>
          {appleAvailable ? (
            <Tagged tag={tagFor('apple')} colors={tagInk}>
              <AppleButton
                white
                lip={ink.whiteLip}
                onPress={() => {
                  beforeProvider();
                  void onApple();
                }}
              />
            </Tagged>
          ) : null}
          {/* Only in builds with Google client ids: a button that leads nowhere reads as an unfinished app. */}
          {isGoogleConfigured ? (
            <Tagged tag={tagFor('google')} colors={tagInk}>
              <GoogleButton
                lip={ink.whiteLip}
                onPress={() => {
                  beforeProvider();
                  void onGoogle();
                }}
              />
            </Tagged>
          ) : null}
          <Tagged tag={tagFor('email')} colors={tagInk}>
            <MethodButton label={t('welcome.email')} onPress={onEmail} background={ink.button} foreground={ink.buttonInk} lip={ink.buttonLip} />
          </Tagged>
        </View>

        <View style={[styles.links, { flexDirection: dir.row }]}>
          {link(t('welcome.haveAccount'), onSignIn, true, 'welcome-sign-in')}
        </View>
        <View style={[styles.links, { flexDirection: dir.row }]}>
          {/* Small beside the ways in: for someone not ready to choose, and a child's own phone. */}
          {lesson ? null : link(t('welcome.tryFirst'), onGuest, false, 'welcome-guest')}
          {link(t('child.code.entry'), onChildCode, false, 'welcome-child-code')}
        </View>

        {/* Terms and privacy: guest sessions, Apple and Google make accounts too. */}
        <AgreeLine style={[styles.agree, { color: ink.soft }]} linkStyle={{ color: ink.ink }} />
        {__DEV__ ? <ApiCheck ink={ink.soft} /> : null}
      </View>
    </View>
  );
}

/** Development only: which API this build talks to and whether it answers, so a silent sign-in has an obvious cause. */
function ApiCheck({ ink }: { ink: string }): React.JSX.Element {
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
      <Text style={[styles.diagText, { color: ink }]} numberOfLines={1}>
        API: {baseUrl.replace(/^https?:\/\//, '')}
      </Text>
      <Text style={[styles.diagText, { color: conn === 'ok' ? colors.success : conn === 'fail' ? colors.danger : ink }]}>
        {conn === 'checking' ? 'checking connection…' : conn === 'ok' ? 'reachable ✓' : 'unreachable ✗'}
      </Text>
    </View>
  );
}

/** A link is one line of the body size tall; its reach takes it to a fingertip. */
const LINK_LINE = { height: 24 };
/** The logo beside the name, as tall as the name's capitals and a little more. */
const LOGO_SIZE = 36;

const styles = StyleSheet.create({
  page: { flex: 1 },
  // Up in the corner reading starts from, where a page's way back always is.
  top: { position: 'absolute', top: -spacing.md, left: -spacing.xs, right: -spacing.xs, zIndex: 1 },
  room: { flex: 1, minHeight: spacing.xxl },
  words: { gap: spacing.sm },
  brand: { alignItems: 'center', justifyContent: 'center', gap: spacing.ms, marginBottom: spacing.xs },
  logo: { width: LOGO_SIZE, height: LOGO_SIZE, borderRadius: radii.sm + 1 },
  name: { ...display(typography.sizes.title) },
  line: { fontSize: typography.sizes.text, textAlign: 'center', marginBottom: spacing.sm },
  error: { fontSize: typography.sizes.text, lineHeight: 21, textAlign: 'center' },
  methods: { gap: spacing.ms, marginTop: spacing.sm, marginBottom: spacing.xs },
  links: { flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.lg, rowGap: spacing.xs },
  linkText: { fontSize: typography.sizes.text, lineHeight: LINK_LINE.height, fontWeight: typography.weights.medium, textAlign: 'center' },
  linkMain: { fontWeight: typography.weights.semibold },
  agree: { marginTop: spacing.sm, paddingHorizontal: spacing.md },
  diag: { marginTop: spacing.md, alignItems: 'center', gap: 2 },
  diagText: { fontSize: typography.sizes.text },
});
