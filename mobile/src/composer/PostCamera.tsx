import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Image, Linking, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CameraView, useCameraPermissions, type CameraType, type FlashMode } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import { postWaySvg } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { springTo, timing } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { duration } from '../theme/motion';
import { MediaGlassButton } from '../theme/MediaGlass';
import { Pressable, ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import type { PickedPicture } from './useComposerPictures';

/**
 * The camera for a post, over the composer: take a photo and it becomes an instant print that slides up into the
 * post, from where it is checked, kept and uploaded like a picture from the library. The phone's question is asked
 * the first time it opens, with no screen of ours before it; once refused, it says where the camera is turned on
 * and offers the photos already on the phone, so it is never a dead end. Nothing it sees is kept but the photo taken.
 */

/** The camera's own dark, whatever the phone's scheme: controls over it are white. */
const OVER_CAMERA = { ink: '#FFFFFF', veil: 'rgba(0,0,0,0.45)', ground: '#000000', shade: 'rgba(0,0,0,0.55)' } as const;
/** A photo's JPEG quality: the server re-encodes it smaller still, so more would only slow the upload. */
const SHOT_QUALITY = 0.7;
/**
 * On Android the camera's largest picture can run past the server's 5 MB; this size or the nearest under it keeps a
 * photo well clear while staying larger than the server keeps. iOS takes its usual photo, which is already small enough.
 */
const ANDROID_PICTURE_SIZE = '2048x1536';
/** The flash's settings in the order a tap moves through them. */
const FLASHES: readonly { mode: FlashMode; icon: IconName; label: TranslationKey }[] = [
  { mode: 'off', icon: 'flash-off', label: 'postCamera.flashOff' },
  { mode: 'auto', icon: 'flash-auto', label: 'postCamera.flashAuto' },
  { mode: 'on', icon: 'flash-on', label: 'postCamera.flashOn' },
];

/** The shutter: a white ring round a disc that squishes under the thumb. */
const SHUTTER = 78;
const SHUTTER_DISC = 62;
const SQUISH = 0.84;
/** The print a photo becomes: its share of the screen's width, its white border, the deeper foot and its tilt. */
const PRINT_SHARE = 0.68;
const PRINT_EDGE = 10;
const PRINT_FOOT = 40;
const PRINT_TILT = '-4deg';
/** How long the camera's white flash lasts, and how long the print rests before it slides into the post. */
const FLASH_MS = 220;
const PRINT_REST_MS = 260;

interface Shot {
  uri: string;
  width: number;
  height: number;
}

export function PostCamera({
  onPicture,
  onDone,
  onClose,
  onLibrary,
}: {
  /** A photo taken, handed over at once so its checks and upload start while the print is still showing. */
  onPicture: (picture: PickedPicture) => void;
  /** The print has slid into the post: the camera can go. */
  onDone: () => void;
  /** The ✕, with no photo taken. */
  onClose: () => void;
  /** The photos already on the phone instead. */
  onLibrary: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState(0);
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [shot, setShot] = useState<Shot | null>(null);
  const shooting = useRef(false);
  const asked = useRef(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  // The composer's callbacks change as it draws; the print's moment must reach the latest ones.
  const latest = useRef({ onPicture, onDone, onClose });
  latest.current = { onPicture, onDone, onClose };

  // Whether the person has agreed to pictures being checked (legal/pictureCheck.ts); asked once, before the phone's own
  // camera question, and without a yes the camera closes.
  const [checked, setChecked] = useState(pictureCheckAllowed);
  const checking = useRef(false);
  useEffect(() => {
    if (checked || checking.current) return;
    checking.current = true;
    void allowsPictureCheck(t).then((allowed) => {
      if (!alive.current) return;
      if (allowed) setChecked(true);
      else latest.current.onClose();
    });
  }, [checked, t]);

  // Asked as the camera first opens: the tap that opened it is the reason, so nothing of ours but the picture check,
  // asked once ever, stands before the question.
  useEffect(() => {
    if (!checked || !permission || permission.granted || permission.status !== 'undetermined' || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    void requestPermission();
  }, [checked, permission, requestPermission]);

  // Back from the phone's settings, the camera may be on now.
  useEffect(() => {
    if (permission?.granted !== false) return undefined;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => sub.remove();
  }, [permission?.granted, getPermission]);

  const squish = useRef(new Animated.Value(0)).current;
  const press = (to: number): void => {
    if (reduce) return;
    squish.stopAnimation();
    springTo(squish, to, to === 1 ? 'chrome' : 'bouncy').start();
  };

  const shoot = useCallback(async () => {
    if (!checked || !camera.current || shooting.current) return;
    shooting.current = true;
    try {
      const taken = await camera.current.takePictureAsync({ quality: SHOT_QUALITY, exif: false });
      if (!alive.current) return;
      if (!taken?.uri) throw new Error('no photo');
      setShot({ uri: taken.uri, width: taken.width, height: taken.height });
      latest.current.onPicture({ uri: taken.uri, contentType: 'image/jpeg', width: taken.width, height: taken.height });
    } catch {
      // No photo came back: the shutter works again, and the buzz says nothing was taken.
      shooting.current = false;
      haptic('error');
    }
  }, [checked]);

  // The print's moment: a flash, the frame shrinking into a white-bordered print, a rest, and up into the post.
  const flashLight = useRef(new Animated.Value(0)).current;
  const shrink = useRef(new Animated.Value(0)).current;
  const away = useRef(new Animated.Value(0)).current;
  const print = useEffectEvent(() => {
    AccessibilityInfo.announceForAccessibility?.(t('postCamera.added'));
    let stopped = false;
    const leave = Animated.sequence([Animated.delay(PRINT_REST_MS), timing(away, 1, reduce ? duration.base : duration.slow)]);
    const finish = (): void =>
      leave.start(({ finished }) => {
        if (finished && !stopped) latest.current.onDone();
      });
    if (reduce) {
      // Nothing moves: the print is simply there, and the camera fades from round it.
      shrink.setValue(1);
      haptic('tap');
      finish();
    } else {
      flashLight.setValue(1);
      const land = Animated.parallel([timing(flashLight, 0, FLASH_MS), springTo(shrink, 1, 'release')]);
      land.start(() => {
        if (stopped) return;
        haptic('tap');
        finish();
      });
    }
    return () => {
      stopped = true;
      flashLight.stopAnimation();
      shrink.stopAnimation();
      away.stopAnimation();
      leave.stop();
    };
  });
  // Once per photo.
  useEffect(() => (shot ? print() : undefined), [shot]);

  const live = permission?.granted === true && !broken;
  const refused = !!permission && !permission.granted && permission.status !== 'undetermined';
  const front = facing === 'front';
  const flashNow = FLASHES[flash]!;
  const thumb = useMemo(() => postWaySvg({ way: 'photos', dark: true, size: 40 }), []);
  const offArt = useMemo(() => postWaySvg({ way: 'camera', dark: colors.scheme === 'dark', size: 120 }), [colors.scheme]);

  // The print's size: most of the screen's width, never taller than about two thirds of the screen.
  const aspect = shot && shot.width > 0 && shot.height > 0 ? shot.height / shot.width : 4 / 3;
  const printWidth = Math.min(width * PRINT_SHARE, (height * 0.62 - PRINT_EDGE - PRINT_FOOT) / aspect + 2 * PRINT_EDGE);
  const photoWidth = printWidth - 2 * PRINT_EDGE;
  // At first the photo fills the screen's width, as the frame it was; then it settles into the print.
  const startScale = width / photoWidth;

  return (
    <ReachReset>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: live ? OVER_CAMERA.ground : colors.background, opacity: away.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
        ]}
        accessibilityViewIsModal
        testID="post-camera"
      >
        {live ? <StatusBar style="light" /> : null}
        {live ? (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing={facing}
            flash={front ? 'off' : flashNow.mode}
            pictureSize={Platform.OS === 'android' ? ANDROID_PICTURE_SIZE : undefined}
            onCameraReady={() => setReady(true)}
            onMountError={() => setBroken(true)}
          />
        ) : null}

        <View style={[styles.bar, { flexDirection: dir.row, paddingTop: insets.top + spacing.sm }]}>
          <Round icon="close" label={t('common.close')} onPress={onClose} live={live} testID="post-camera-close" />
          {live && !front && !shot ? (
            <Round icon={flashNow.icon} label={t(flashNow.label)} onPress={() => setFlash((f) => (f + 1) % FLASHES.length)} live testID="post-camera-flash" />
          ) : null}
        </View>

        {live && !shot ? (
          <View style={[styles.controls, { flexDirection: dir.row, paddingBottom: insets.bottom + spacing.lg }]}>
            <Pressable
              onPress={onLibrary}
              accessibilityRole="button"
              accessibilityLabel={t('postCamera.library')}
              testID="post-camera-library"
              style={({ pressed }) => [styles.library, { borderColor: OVER_CAMERA.ink, backgroundColor: OVER_CAMERA.veil }, pressed && heldDim]}
            >
              <SvgXml xml={thumb} width={40} height={40} />
            </Pressable>
            <Pressable
              onPress={() => void shoot()}
              onPressIn={() => press(1)}
              onPressOut={() => press(0)}
              disabled={!ready}
              accessibilityRole="button"
              accessibilityLabel={t('postCamera.take')}
              accessibilityState={{ disabled: !ready }}
              testID="post-camera-shutter"
              style={({ pressed }) => [styles.shutter, { borderColor: OVER_CAMERA.ink }, !ready && styles.waiting, reduce && pressed && heldDim]}
            >
              <Animated.View
                style={[
                  styles.disc,
                  { backgroundColor: OVER_CAMERA.ink, transform: [{ scale: squish.interpolate({ inputRange: [0, 1], outputRange: [1, SQUISH] }) }] },
                ]}
              />
            </Pressable>
            <Round
              icon="camera-flip"
              label={t('postCamera.flip')}
              onPress={() => {
                haptic('select');
                setFacing((f) => (f === 'back' ? 'front' : 'back'));
              }}
              live
              testID="post-camera-flip"
            />
          </View>
        ) : null}

        {shot ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: OVER_CAMERA.shade, opacity: shrink }]} />
            <View style={styles.printPlace}>
              <Animated.View
                testID="post-camera-print"
                style={[
                  styles.print,
                  {
                    width: printWidth,
                    backgroundColor: OVER_CAMERA.ink,
                    shadowColor: OVER_CAMERA.ground,
                    transform: [
                      { translateY: reduce ? 0 : away.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.6] }) },
                      { scale: shrink.interpolate({ inputRange: [0, 1], outputRange: [startScale, 1] }) },
                      { rotate: shrink.interpolate({ inputRange: [0, 1], outputRange: ['0deg', PRINT_TILT] }) },
                    ],
                  },
                ]}
              >
                <Image source={{ uri: shot.uri }} style={{ width: photoWidth, height: photoWidth * aspect }} resizeMode="cover" />
              </Animated.View>
            </View>
            <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: OVER_CAMERA.ink, opacity: flashLight }]} />
          </View>
        ) : null}

        {!live && (broken || refused) ? (
          <View style={styles.closed}>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
              <SvgXml xml={offArt} width={120} height={120} />
            </View>
            <Text style={[styles.closedText, { color: colors.textPrimary }]}>{t(broken ? 'scanner.unavailable' : 'postCamera.off')}</Text>
            <View style={styles.closedActions}>
              {broken ? null : permission?.canAskAgain ? (
                // Where the phone will still ask, its own question comes again; where it will not, its settings open.
                <ClayButton label={t('common.continue')} tone="primary" size="large" onPress={() => void requestPermission()} testID="post-camera-again" />
              ) : (
                <ClayButton
                  label={t('notifications.device.openSettings')}
                  tone="primary"
                  size="large"
                  onPress={() => void Linking.openSettings()}
                  testID="post-camera-settings"
                />
              )}
              <ClayButton
                label={t('postCamera.library')}
                tone={broken ? 'primary' : 'neutral'}
                variant={broken ? 'solid' : 'outline'}
                size="large"
                icon="image"
                onPress={onLibrary}
                testID="post-camera-photos"
              />
            </View>
          </View>
        ) : null}
      </Animated.View>
    </ReachReset>
  );
}

/** A round control over the camera, or on the page while the camera is off. */
function Round({
  icon,
  label,
  onPress,
  live,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  live: boolean;
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  // Over the live picture it is glass; without one it stands on the page as any control does.
  if (live) return <MediaGlassButton icon={icon} label={label} onPress={onPress} testID={testID} />;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      reach="open"
      testID={testID}
      style={({ pressed }) => [styles.round, { backgroundColor: colors.controlTrack }, pressed && heldDim]}
    >
      <Icon name={icon} size={22} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: layout.gutter },
  round: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.gutter + spacing.md,
  },
  library: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  shutter: { width: SHUTTER, height: SHUTTER, borderRadius: radii.pill, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  disc: { width: SHUTTER_DISC, height: SHUTTER_DISC, borderRadius: radii.pill },
  waiting: { opacity: 0.5 },
  printPlace: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  print: {
    paddingTop: PRINT_EDGE,
    paddingHorizontal: PRINT_EDGE,
    paddingBottom: PRINT_FOOT,
    borderRadius: radii.xs,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  closed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: layout.gutter + spacing.md },
  closedText: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', maxWidth: layout.column },
  closedActions: { alignSelf: 'stretch', gap: spacing.sm, maxWidth: layout.column },
});
