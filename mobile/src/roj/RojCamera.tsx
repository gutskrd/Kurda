import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { CameraView, type CameraType } from 'expo-camera';
import { ROJ_H, ROJ_W } from '@kurda/shared';
import { RubiruCamera, TOGETHER, type RubiruHandle, type RubiruShot } from '../../modules/hevalo-rubiru';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useScreenReader } from '../a11y/useScreenReader';
import { CameraOff, FLASHES, LibraryButton, PICTURE_SIZE, SHOT, Shutter } from '../camera/CameraParts';
import { useCameraAccess } from '../camera/useCameraAccess';
import type { PickedPicture } from '../composer/picked';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { springTo, timing } from '../theme/animate';
import { Icon, type IconName } from '../theme/Icon';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { COVER, smallFrame } from './RojShots';
import { SMALL, smallAt, type Stage } from './stage';

/**
 * The camera for a day. A Rûbirû is two photos: what you see, and you. A phone that can run both cameras shows both and
 * takes both at the same moment; another takes them right after each other, your face after a count from three that
 * starts by itself. A photo is one picture from either side, and words need no camera at all. What the camera sees stays
 * on the phone until the day is shared.
 */

export type RojWay = 'rubiru' | 'photo' | 'words';

const WAYS: readonly { way: RojWay; icon: IconName; label: TranslationKey }[] = [
  { way: 'rubiru', icon: 'rubiru', label: 'roj.make.rubiru' },
  { way: 'photo', icon: 'camera', label: 'roj.make.photo' },
  { way: 'words', icon: 'text-t', label: 'roj.make.words' },
];

/** The count before your own face is taken. */
const COUNT_FROM = 3;
const COUNT_MS = 900;
const FLASH_MS = 200;

/** Where your face stands in a new Rûbirû, until it is dragged to another corner. */
const FACE_AT = smallAt();

/** The control over the picture, a little larger than a fingertip needs. */
const ROUND = 48;

export function RojCamera({
  stage,
  foot,
  way,
  onWay,
  onShots,
  onLibrary,
  onClose,
  done = false,
}: {
  /** The frame the picture is taken in, the same one it is dressed in after. */
  stage: Stage;
  /** Kept free at the screen's foot, for the phone's own bar. */
  foot: number;
  way: Exclude<RojWay, 'words'>;
  onWay: (way: RojWay) => void;
  onShots: (view: PickedPicture, face: PickedPicture | null) => void;
  onLibrary: () => void;
  onClose: () => void;
  /** Its photos are taken and coming up over it: the last picture stays, and the controls are gone. */
  done?: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const reader = useScreenReader();
  const awake = useScreenAwake();
  const camera = useRef<CameraView>(null);
  const pair = useRef<RubiruHandle>(null);
  const [pairReady, setPairReady] = useState(false);
  /** The two cameras would not run together after all. */
  const [apart, setApart] = useState(false);
  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState(0);
  const [readySide, setReadySide] = useState<CameraType | null>(null);
  const [broken, setBroken] = useState(false);
  /** The view of a Rûbirû, taken; the camera is on you now. */
  const [view, setView] = useState<PickedPicture | null>(null);
  const [count, setCount] = useState(COUNT_FROM);
  const shooting = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // Without the picture check there are still words, which no picture service sees.
  const access = useCameraAccess({ onNoCheck: () => onWay('words') });
  const live = access.state === 'on' && !broken;
  const side: CameraType = way === 'rubiru' ? (view ? 'front' : 'back') : facing;
  /** Both cameras in one view, where the phone can. */
  const Pair = live && way === 'rubiru' && TOGETHER && !apart ? RubiruCamera : null;
  const both = Pair !== null;
  const ready = live && (both ? pairReady : readySide === side);
  const flashNow = FLASHES[flash]!;

  const light = useRef(new Animated.Value(0)).current;
  const tuck = useRef(new Animated.Value(0)).current;

  const shootBoth = useCallback(async () => {
    if (!ready || !pair.current || shooting.current) return;
    shooting.current = true;
    // With the flash on, the screen turns white and lights the face as the flash lights the view.
    const bright = flashNow.mode === 'on';
    if (bright) light.setValue(1);
    try {
      const taken = await pair.current.takeAsync({ bright });
      if (!alive.current) return;
      if (!reduce) light.setValue(1);
      timing(light, 0, FLASH_MS).start();
      onShots(pictureOf(taken.view), pictureOf(taken.face));
    } catch {
      light.setValue(0);
      haptic('error');
    } finally {
      shooting.current = false;
    }
  }, [ready, flashNow.mode, light, reduce, onShots]);

  const shoot = useCallback(async () => {
    if (!ready || !camera.current || shooting.current) return;
    shooting.current = true;
    try {
      const taken = await camera.current.takePictureAsync(SHOT);
      if (!alive.current) return;
      if (!taken?.uri) throw new Error('no photo');
      if (!reduce) {
        light.setValue(1);
        timing(light, 0, FLASH_MS).start();
      }
      const shot = pictureOf(taken);
      if (way === 'photo') onShots(shot, null);
      else if (view) onShots(view, shot);
      else {
        // The view tucks itself into the corner where it will stay, and the camera turns to you.
        tuck.setValue(reduce ? 1 : 0);
        setCount(COUNT_FROM);
        setReadySide(null);
        setView(shot);
        if (!reduce) springTo(tuck, 1, 'release', 120).start();
        AccessibilityInfo.announceForAccessibility?.(t('roj.make.face'));
      }
    } catch {
      // No photo came back: the shutter works again, and the buzz says nothing was taken.
      haptic('error');
    } finally {
      shooting.current = false;
    }
  }, [ready, way, view, onShots, reduce, light, tuck, t]);

  // Three, two, one; with a screen reader the shutter is pressed instead, so nobody is taken unawares.
  const counting = view !== null && ready && awake && !reader;
  useEffect(() => {
    if (!counting) return undefined;
    if (count > 0) haptic('tap');
    const timer = setTimeout(() => (count > 0 ? setCount((n) => n - 1) : void shoot()), count > 0 ? COUNT_MS : 0);
    return () => clearTimeout(timer);
  }, [counting, count, shoot]);

  const again = (): void => {
    setView(null);
    setReadySide(null);
  };

  const { borderWidth: edge, ...shape } = smallFrame(stage.scale);
  const small = { left: FACE_AT.x * stage.scale, top: FACE_AT.y * stage.scale, ...shape };
  // Grown until its height covers the frame, the small picture shows exactly what the camera just showed.
  const from = { x: (ROJ_W / 2 - (FACE_AT.x + SMALL.width / 2)) * stage.scale, y: (ROJ_H / 2 - (FACE_AT.y + SMALL.height / 2)) * stage.scale };
  const moving = (a: number, b: number): Animated.AnimatedInterpolation<number> => tuck.interpolate({ inputRange: [0, 1], outputRange: [a, b] });

  return (
    <>
      <View style={[styles.stage, { left: stage.left, top: stage.top, width: stage.width, height: stage.height }]} testID="roj-camera">
        {Pair ? (
          <Pair
            ref={pair}
            style={StyleSheet.absoluteFill}
            small={{ x: small.left, y: small.top, width: small.width, height: small.height, radius: small.borderRadius, edge }}
            flash={flashNow.mode === 'on' || flashNow.mode === 'auto' ? flashNow.mode : 'off'}
            onReady={() => setPairReady(true)}
            onBroken={() => setApart(true)}
          />
        ) : live ? (
          <CameraView
            // Each side is a camera of its own, so it is known when that side is ready.
            key={side}
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing={side}
            mirror
            // The screen itself lights a face.
            flash={side === 'back' ? flashNow.mode : flashNow.mode === 'on' ? 'screen' : 'off'}
            pictureSize={PICTURE_SIZE}
            onCameraReady={() => setReadySide(side)}
            onMountError={() => setBroken(true)}
          />
        ) : null}
        {!live && (broken || access.state === 'off') ? <CameraOff dark broken={broken} mayAsk={access.mayAsk} onAsk={access.ask} onLibrary={onLibrary} testID="roj-camera" /> : null}

        {live && way === 'rubiru' && !both && !view ? (
          // Where your face will be.
          <View style={[styles.smallPlace, small]} pointerEvents="none" accessible accessibilityLabel={t('roj.make.rubiruHint')} testID="roj-face-place">
            <Icon name="person" size={small.width * 0.42} color={ON_MEDIA.ink} />
          </View>
        ) : null}
        {view ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.smallShot,
              small,
              { borderWidth: edge, transform: [{ translateX: moving(from.x, 0) }, { translateY: moving(from.y, 0) }, { scale: moving(COVER, 1) }] },
            ]}
          >
            <Image source={{ uri: view.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} />
          </Animated.View>
        ) : null}

        {view && live && !done ? (
          <View style={styles.middle} pointerEvents="none">
            <Text style={styles.now}>{t('roj.make.face')}</Text>
            {counting && count > 0 ? <Count key={count} n={count} reduce={reduce} /> : null}
          </View>
        ) : null}

        <View style={[styles.bar, { flexDirection: dir.row }, done && styles.gone]} pointerEvents={done ? 'none' : 'box-none'}>
          {view ? (
            <MediaGlassButton icon="undo" label={t('roj.make.again')} onPress={again} size={ROUND} testID="roj-camera-again" />
          ) : (
            <MediaGlassButton icon="close" label={t('common.close')} onPress={onClose} size={ROUND} testID="roj-camera-close" />
          )}
          {live ? (
            <MediaGlassButton icon={flashNow.icon} label={t(flashNow.label)} onPress={() => setFlash((f) => (f + 1) % FLASHES.length)} size={ROUND} testID="roj-camera-flash" />
          ) : null}
        </View>

        {live && !done ? (
          <View style={[styles.controls, { flexDirection: dir.row }]} pointerEvents="box-none">
            <View style={styles.beside}>{view ? null : <LibraryButton onPress={onLibrary} testID="roj-camera-library" />}</View>
            <Shutter ready={ready} onPress={() => void (both ? shootBoth() : shoot())} testID="roj-camera-shutter" />
            <View style={styles.beside}>
              {way === 'photo' ? (
                <MediaGlassButton
                  icon="camera-flip"
                  label={t('postCamera.flip')}
                  onPress={() => {
                    haptic('select');
                    setFacing((f) => (f === 'back' ? 'front' : 'back'));
                  }}
                  size={52}
                  testID="roj-camera-flip"
                />
              ) : null}
            </View>
          </View>
        ) : null}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light, { opacity: light }]} />
      </View>

      <View style={[styles.panel, { top: stage.top + stage.height, paddingBottom: foot }]}>
        {done ? null : view ? (
          <Pressable
            onPress={() => onShots(view, null)}
            accessibilityRole="button"
            testID="roj-camera-without"
            style={({ pressed }) => [styles.without, { flexDirection: dir.row }, pressed && { opacity: pressedDim }]}
          >
            <Icon name="image" size={24} color={ON_MEDIA.ink} />
            <Text style={styles.withoutText}>{t('roj.make.noFace')}</Text>
          </Pressable>
        ) : (
          <RojWays way={way} onWay={onWay} width={stage.width} />
        )}
      </View>
    </>
  );
}

const pictureOf = ({ uri, width, height }: RubiruShot): PickedPicture => ({ uri, contentType: 'image/jpeg', width, height });

/** What a day can be made of: a picture and a word each, the chosen one lit. */
export function RojWays({ way, onWay, width }: { way: RojWay; onWay: (way: RojWay) => void; width: number }): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.ways, { flexDirection: dir.row, width: Math.min(width - 2 * spacing.ms, layout.column) }]} accessibilityRole="tablist">
      {WAYS.map((w) => {
        const on = w.way === way;
        return (
          <Pressable
            key={w.way}
            onPress={() => {
              if (on) return;
              haptic('select');
              onWay(w.way);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t(w.label)}
            testID={`roj-way-${w.way}`}
            style={({ pressed }) => [styles.way, on && styles.wayOn, pressed && { opacity: pressedDim }]}
          >
            <Icon name={w.icon} size={28} color={on ? '#17242B' : ON_MEDIA.ink} />
            <Text style={[styles.wayText, { color: on ? '#17242B' : ON_MEDIA.ink }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {t(w.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One number of the count, landing and fading as the next one comes. */
function Count({ n, reduce }: { n: number; reduce: boolean }): React.JSX.Element {
  const beat = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return undefined;
    const run = Animated.timing(beat, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [beat, reduce]);
  return (
    <Animated.View style={{ opacity: beat, transform: [{ scale: beat.interpolate({ inputRange: [0, 1], outputRange: [1.5, 1] }) }] }} testID="roj-count">
      <Text allowFontScaling={false} style={styles.count}>
        {n}
      </Text>
    </Animated.View>
  );
}

const COUNT_SIZE = 132;
const SHADE = { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 14, textShadowOffset: { width: 0, height: 0 } } as const;

const styles = StyleSheet.create({
  stage: { position: 'absolute', overflow: 'hidden', borderRadius: radii.xl, backgroundColor: '#17242B' },
  smallPlace: { position: 'absolute', borderWidth: 2, borderStyle: 'dashed', borderColor: ON_MEDIA.ink, backgroundColor: 'rgba(0,0,0,0.22)', alignItems: 'center', justifyContent: 'center' },
  smallShot: { position: 'absolute', overflow: 'hidden', borderColor: '#FFFFFF', backgroundColor: '#17242B' },
  middle: { position: 'absolute', left: 0, right: 0, top: '46%', alignItems: 'center', gap: spacing.sm },
  now: { color: ON_MEDIA.ink, fontSize: typography.sizes.title, fontWeight: typography.weights.bold, ...SHADE },
  count: { color: ON_MEDIA.ink, fontSize: COUNT_SIZE, lineHeight: COUNT_SIZE * 1.16, fontWeight: typography.weights.bold, ...SHADE },
  bar: { position: 'absolute', left: spacing.ms, right: spacing.ms, top: spacing.ms, justifyContent: 'space-between' },
  controls: { position: 'absolute', left: 0, right: 0, bottom: spacing.ml, alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg },
  beside: { width: 52, alignItems: 'center' },
  light: { backgroundColor: '#FFFFFF' },
  gone: { opacity: 0 },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  ways: { gap: spacing.sm },
  way: { flex: 1, minHeight: 64, borderRadius: radii.lg, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm },
  wayOn: { backgroundColor: ON_MEDIA.ink },
  wayText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  without: { minHeight: 56, borderRadius: radii.pill, borderWidth: 2, borderColor: ON_MEDIA.rim, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg },
  withoutText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
