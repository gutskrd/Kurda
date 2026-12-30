import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ROJ_NOW, type MessageMark } from '@kurda/shared';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { LightButton, ROUND, Shutter } from '../camera/CameraParts';
import { LensPicture } from '../camera/LensPicture';
import { useCameraAccess } from '../camera/useCameraAccess';
import { useLens } from '../camera/useLens';
import type { PickedPicture } from '../composer/picked';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useHardwareBack } from '../navigation/hardwareBack';
import { useDirection } from '../reports/direction';
import { springTo, timing } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { duration, pressedDim } from '../theme/motion';
import { Pressable, ReachReset } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { usePageSize } from '../theme/pageWidth';
import { radii, spacing, typography } from '../theme/tokens';
import { FaceBadge, FaceRound } from './FaceRound';

/**
 * Taking the face for a reaction, over what it answers: one large round that shows you as your friends will see you,
 * with the emoji to copy at its foot. The shutter, the round itself and the volume buttons all take it, and nothing
 * leaves the phone before it is sent. Whoever would rather not be seen sends the emoji without a picture.
 */

const FLASH_MS = 200;

export function RojFaceCamera({
  mark,
  who,
  solid = false,
  onSend,
  onWithout,
  onClose,
}: {
  mark: MessageMark;
  /** who will see the face, in words */
  who: string;
  /** Nothing shows through: a day's picture is fine behind the round, a page of words and buttons is not. */
  solid?: boolean;
  onSend: (face: PickedPicture) => void;
  /** The emoji alone. */
  onWithout: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const screen = usePageSize();
  const reduce = useReducedMotion();
  const [light, setLight] = useState(true);
  const [face, setFace] = useState<PickedPicture | null>(null);
  /** Pictures may not be checked, so none can be sent. */
  const [noCheck, setNoCheck] = useState(false);
  const shooting = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useHardwareBack(onClose);

  const access = useCameraAccess({ onNoCheck: () => setNoCheck(true) });
  const lens = useLens({ live: access.state === 'on', side: 'front', light, onButton: () => void shoot() });
  const { ready, take } = lens;
  const off = noCheck || lens.broken || access.state === 'off';
  const live = access.state === 'on' && !off;
  const side = Math.round(Math.min(screen.width - 2 * spacing.xl, screen.height * 0.42, LARGEST));

  const flash = useRef(new Animated.Value(0)).current;
  const shoot = useCallback(async () => {
    if (!ready || shooting.current || face) return;
    shooting.current = true;
    haptic('tap');
    // A face in the dark is lit by the screen itself, white from edge to edge.
    if (light && lens.dark) flash.setValue(1);
    try {
      const shot = (await take())?.front;
      if (!alive.current) return;
      if (!shot) throw new Error('no photo');
      flash.setValue(reduce ? 0 : 1);
      timing(flash, 0, FLASH_MS).start();
      setFace({ uri: shot.uri, contentType: 'image/jpeg', width: shot.width, height: shot.height });
    } catch {
      flash.setValue(0);
      haptic('error');
    } finally {
      shooting.current = false;
    }
  }, [ready, face, light, lens.dark, flash, take, reduce]);

  const line = t(mark === ROJ_NOW ? 'roj.make.face' : 'roj.face.pose');
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility?.(mark === ROJ_NOW ? line : `${line} ${mark}`);
  }, [line, mark]);

  const rise = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return undefined;
    const run = springTo(rise, 1, 'chrome');
    run.start();
    return () => run.stop();
  }, [rise, reduce]);

  return (
    <ReachReset>
      <View style={[StyleSheet.absoluteFill, solid ? styles.solid : styles.veil]} accessibilityViewIsModal onAccessibilityEscape={onClose} testID="roj-face-camera">
        <View style={[styles.close, { top: insets.top + CLOSE_TOP }, dir.row === 'row-reverse' ? { left: spacing.ms } : { right: spacing.ms }]}>
          <MediaGlassButton icon="close" label={t('common.close')} onPress={onClose} testID="roj-face-close" />
        </View>

        <View style={[styles.column, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, spacing.md) }]} pointerEvents="box-none">
          {off && mark === ROJ_NOW ? null : <Text style={styles.line}>{off ? mark : line}</Text>}
          <Animated.View style={{ width: side, height: side, opacity: rise, transform: [{ scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>
            {off || !live ? (
              <FaceRound mark={mark} face={null} size={side} />
            ) : (
              <>
                <Pressable
                  onPressIn={() => void shoot()}
                  pressDelay={0}
                  haptic={false}
                  disabled={!ready || face !== null}
                  testID="roj-face-round"
                  style={[styles.round, { width: side, height: side, borderRadius: side / 2 }]}
                  {...decorative()}
                >
                  <LensPicture lens={lens} side="front" />
                </Pressable>
                {face ? (
                  <View style={StyleSheet.absoluteFill} pointerEvents="none">
                    <FaceRound mark={mark} face={face.uri} size={side} />
                  </View>
                ) : (
                  <View style={StyleSheet.absoluteFill} pointerEvents="none">
                    <FaceBadge mark={mark} size={side} />
                  </View>
                )}
              </>
            )}
          </Animated.View>

          {live ? (
            <>
              <Text style={styles.who}>{who}</Text>
              <View style={[styles.controls, { flexDirection: dir.row }]}>
                <View style={styles.beside}>
                  {face ? (
                    <MediaGlassButton icon="undo" label={t('roj.make.again')} onPress={() => setFace(null)} size={ROUND} testID="roj-face-again" />
                  ) : (
                    <LightButton on={light} onChange={setLight} testID="roj-face-light" />
                  )}
                </View>
                {face ? <Send onPress={() => onSend(face)} label={t('chat.send')} /> : <Shutter ready={ready} onShoot={() => void shoot()} testID="roj-face-shutter" />}
                <View style={styles.beside} />
              </View>
            </>
          ) : off && !noCheck && !lens.broken ? (
            <ClayButton
              label={t(access.mayAsk ? 'common.continue' : 'notifications.device.openSettings')}
              icon="camera"
              tone="primary"
              size="large"
              onPress={access.mayAsk ? access.ask : () => void Linking.openSettings()}
              testID="roj-face-allow"
            />
          ) : off && mark === ROJ_NOW ? (
            <Text style={styles.who}>{t('scanner.unavailable')}</Text>
          ) : null}

          {mark === ROJ_NOW || face ? (
            <View style={styles.without} />
          ) : (
            <Pressable
              onPress={onWithout}
              accessibilityRole="button"
              accessibilityLabel={`${mark} ${t('roj.face.without')}`}
              testID="roj-face-without"
              style={({ pressed }) => [styles.without, styles.pill, { flexDirection: dir.row }, pressed && { opacity: pressedDim }]}
            >
              <Text allowFontScaling={false} style={styles.emoji}>
                {mark}
              </Text>
              <Text style={styles.withoutText}>{t('roj.face.without')}</Text>
            </Pressable>
          )}
        </View>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.light, { opacity: flash }]} />
      </View>
    </ReachReset>
  );
}

/** Send, in the shutter's place and as large, so the thumb is there already. */
function Send({ label, onPress }: { label: string; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const come = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) return undefined;
    const run = timing(come, 1, duration.base);
    run.start();
    return () => run.stop();
  }, [come, reduce]);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} testID="roj-face-send" style={({ pressed }) => pressed && { opacity: pressedDim }}>
      <Animated.View style={[styles.send, { backgroundColor: colors.accent, transform: [{ scale: come.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }]}>
        <Icon name="check" size={38} color={colors.textOnAccent} />
      </Animated.View>
    </Pressable>
  );
}

const LARGEST = 340;
const SEND = 78;
/** Over the day's own ✕, under its bars. */
const CLOSE_TOP = spacing.sm + 3 + spacing.sm;

const styles = StyleSheet.create({
  veil: { backgroundColor: 'rgba(11,16,19,0.88)' },
  solid: { backgroundColor: '#0B1013' },
  close: { position: 'absolute', zIndex: 1 },
  column: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: spacing.lg },
  line: { color: ON_MEDIA.ink, fontSize: typography.sizes.title, fontWeight: typography.weights.bold, textAlign: 'center' },
  round: { overflow: 'hidden', borderWidth: 4, borderColor: ON_MEDIA.ink, backgroundColor: '#17242B' },
  // Narrower than the page, so the sentence breaks in its middle and leaves no word alone.
  who: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, textAlign: 'center', maxWidth: 280 },
  controls: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'space-evenly' },
  beside: { width: ROUND, alignItems: 'center' },
  send: { width: SEND, height: SEND, borderRadius: radii.pill, borderWidth: 4, borderColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center' },
  without: { minHeight: 52 },
  pill: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: radii.pill, borderWidth: 2, borderColor: ON_MEDIA.rim, paddingHorizontal: spacing.ml, minWidth: MIN_TOUCH_TARGET },
  emoji: { fontSize: typography.sizes.title },
  withoutText: { color: ON_MEDIA.ink, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  light: { backgroundColor: '#FFFFFF' },
});
