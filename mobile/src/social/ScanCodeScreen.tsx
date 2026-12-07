import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useNavigation } from '@react-navigation/native';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { friendCodeUserId } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { SITE_ORIGIN } from '../feed/api';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useScreenTopInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { usePageWidth } from '../theme/pageWidth';
import { Pressable, ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';

/**
 * The camera, reading a friend code (shared friend-code.ts) to open that person's profile, where the request is sent as
 * from anywhere else. It reads QR codes only and opens nothing but a profile on Hevalo's own site; anything else, or your
 * own code, is said in a calm line over the camera. Nothing it sees is kept or sent.
 */

/** How long a note stays over the camera before the same code can be read again. */
const NOTE_MS = 2500;
/** The frame drawn round where a code is read best. */
const FRAME_MAX = 260;
/** The camera's own dark, whatever the phone's scheme: words over it are white. */
const OVER_CAMERA = { ink: '#FFFFFF', veil: 'rgba(0,0,0,0.45)', ground: '#000000' } as const;

type Note = 'notOurs' | 'yours';

export function ScanCodeScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const topInset = useScreenTopInset();
  const width = usePageWidth();
  const { height } = useWindowDimensions();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [broken, setBroken] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  // Once a code opens a profile nothing else is read, however many frames still hold it.
  const opened = useRef(false);
  const asked = useRef(false);
  // The code a note is about, so the same code held still does not say it again and again.
  const last = useRef<string | null>(null);

  // Asked at once: the tap on "Scan a code" is the reason, so no screen of ours stands before the system's question.
  useEffect(() => {
    if (!permission || permission.granted || permission.status !== 'undetermined' || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    void requestPermission();
  }, [permission, requestPermission]);

  // Back from the phone's settings, the camera may be on now.
  useEffect(() => {
    if (permission?.granted !== false) return undefined;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => sub.remove();
  }, [permission?.granted, getPermission]);

  useEffect(() => {
    if (!note) return undefined;
    const id = setTimeout(() => {
      setNote(null);
      last.current = null;
    }, NOTE_MS);
    return () => clearTimeout(id);
  }, [note]);

  const read = useCallback(
    ({ data }: BarcodeScanningResult) => {
      if (opened.current || data === last.current) return;
      last.current = data;
      const person = friendCodeUserId(data, [SITE_ORIGIN]);
      if (!person || person === user?.id) {
        setNote(person ? 'yours' : 'notOurs');
        return;
      }
      opened.current = true;
      haptic('correct');
      // The profile takes the scanner's place, so back from it returns to wherever the scan began.
      navigation.replace('UserProfile', { userId: person });
    },
    [navigation, user?.id],
  );

  const live = permission?.granted === true && !broken;
  const frame = Math.min(FRAME_MAX, width - 2 * spacing.xxl);
  const ink = live ? OVER_CAMERA.ink : colors.textPrimary;

  return (
    <ReachReset>
      <View style={[styles.screen, { backgroundColor: live ? OVER_CAMERA.ground : colors.background }]} testID="scan-code">
        {/* Light at the top over the camera, as the camera page does. */}
        {live ? <StatusBar style="light" /> : null}
        {live ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={read}
            onMountError={() => setBroken(true)}
          />
        ) : null}

        <View style={[styles.top, { flexDirection: dir.row, paddingTop: topInset }]}>
          <Pressable
            onPress={onExit}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            reach="open"
            testID="scan-code-close"
            style={({ pressed }) => [styles.close, { backgroundColor: live ? OVER_CAMERA.veil : colors.controlTrack }, pressed && heldDim]}
          >
            <Icon name="close" size={22} color={live ? OVER_CAMERA.ink : colors.textSecondary} />
          </Pressable>
          <Text style={[styles.title, { color: ink }]} accessibilityRole="header" numberOfLines={1}>
            {t('scanner.title')}
          </Text>
          {/* The same width as the ✕, so the title sits in the middle. */}
          <View style={styles.close} />
        </View>

        {live ? (
          <View style={styles.middle} pointerEvents="box-none">
            <View style={[styles.frame, { width: frame, height: frame, borderColor: OVER_CAMERA.ink }]} />
            <View style={[styles.say, { minHeight: Math.min(120, height / 6) }]}>
              {note ? (
                <Text style={[styles.note, { color: colors.textPrimary, backgroundColor: colors.background }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
                  {t(note === 'yours' ? 'scanner.yours' : 'scanner.notOurs')}
                </Text>
              ) : (
                <Text style={[styles.hint, { color: OVER_CAMERA.ink, backgroundColor: OVER_CAMERA.veil }]}>{t('scanner.hint')}</Text>
              )}
            </View>
          </View>
        ) : broken ? (
          <Closed text={t('scanner.unavailable')} />
        ) : permission && !permission.granted && permission.status !== 'undetermined' ? (
          <Closed
            text={t('scanner.cameraOff')}
            // Where the phone will still ask, its own question comes again; where it will not, its settings open.
            action={
              permission.canAskAgain
                ? { label: t('common.continue'), onPress: () => void requestPermission() }
                : { label: t('notifications.device.openSettings'), onPress: () => void Linking.openSettings() }
            }
          />
        ) : null}
      </View>
    </ReachReset>
  );
}

/** Why the camera is not showing, and the one way on there is. */
function Closed({ text, action }: { text: string; action?: { label: string; onPress: () => void } }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.closed}>
      <Icon name="scan" size={48} color={colors.textSecondary} />
      <Text style={[styles.closedText, { color: colors.textPrimary }]}>{text}</Text>
      {action ? <ClayButton label={action.label} tone="primary" size="large" onPress={action.onPress} testID="scan-code-action" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: layout.gutter, gap: spacing.sm },
  close: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: layout.gutter },
  frame: { borderWidth: 3, borderRadius: radii.xl },
  say: { alignItems: 'center', justifyContent: 'flex-start' },
  hint: {
    fontSize: typography.sizes.text,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  note: {
    fontSize: typography.sizes.text,
    fontWeight: typography.weights.semibold,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  closed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: layout.gutter + spacing.md },
  closedText: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', maxWidth: layout.column },
});
