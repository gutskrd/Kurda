import { useMemo, useRef } from 'react';
import { Animated, Linking, Platform, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { postWaySvg } from '@kurda/shared';
import type { LensSide } from '../../modules/hevalo-lens';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { springTo } from '../theme/animate';
import { ClayButton } from '../theme/glass';
import { MediaGlassButton, ON_MEDIA } from '../theme/MediaGlass';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import type { Lens } from './useLens';

/** What the app's cameras share: the shutter, the light, how near it looks, the photos on the phone and the page for a camera that is off. */

/** A photo's settings: the server re-encodes it smaller still, so a finer JPEG would only slow the upload. */
export const SHOT = { quality: 0.7, exif: false } as const;
/**
 * On Android the camera's largest picture can run past the server's 5 MB; this size or the nearest under it keeps a
 * photo well clear while staying larger than the server keeps. iOS takes its usual photo, which is already small enough.
 */
export const PICTURE_SIZE = Platform.OS === 'android' ? '2048x1536' : undefined;
/** The control over the picture, a little larger than a fingertip needs. */
export const ROUND = 48;

/** The light comes on by itself where it is dark; a tap keeps it off, and the next lets it back. */
export function LightButton({ on, onChange, testID }: { on: boolean; onChange: (on: boolean) => void; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <MediaGlassButton
      icon={on ? 'flash-auto' : 'flash-off'}
      label={t(on ? 'postCamera.flashAuto' : 'postCamera.flashOff')}
      onPress={() => {
        haptic('select');
        onChange(!on);
      }}
      size={ROUND}
      testID={testID}
    />
  );
}

/** The light of a video burns for as long as it is on, so it is off until it is wanted. */
export function TorchButton({ on, onChange, testID }: { on: boolean; onChange: (on: boolean) => void; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <MediaGlassButton
      icon={on ? 'flash-on' : 'flash-off'}
      label={t(on ? 'roj.film.lightOn' : 'postCamera.flashOff')}
      onPress={() => {
        haptic('select');
        onChange(!on);
      }}
      size={ROUND}
      testID={testID}
    />
  );
}

/** How near the camera looks. A tap goes on to the phone's next lens, round and round; fingers go anywhere between. */
export function NearButton({ lens, side, testID }: { lens: Lens; side: LensSide; testID: string }): React.JSX.Element | null {
  const { t, locale } = useI18n();
  const steps = lens.zooms[side]?.steps ?? [];
  if (steps.length < 2) return null;
  const now = lens.near[side];
  const figure = `${formatNumber(now, locale, { maximumFractionDigits: 1 })}×`;
  return (
    <MediaGlassButton
      figure={figure}
      label={t('postCamera.near', { n: figure })}
      onPress={() => {
        haptic('select');
        lens.zoom(side, steps.find((step) => step > now + 0.05) ?? steps[0]!);
      }}
      size={ROUND}
      testID={testID}
    />
  );
}

/** The shutter: a white ring round a disc that squishes under the thumb. */
const SHUTTER = 78;
const SHUTTER_DISC = 62;
const SQUISH = 0.84;

/**
 * The photo is of the moment the finger lands, not the one it lifts. A screen reader's press has no finger landing, so
 * it is answered as it comes.
 */
export function Shutter({ ready, onShoot, testID }: { ready: boolean; onShoot: () => void; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const squish = useAnimated(0);
  const landed = useRef(false);
  const press = (to: number): void => {
    if (reduce) return;
    squish.stopAnimation();
    springTo(squish, to, to === 1 ? 'chrome' : 'bouncy').start();
  };
  return (
    <Pressable
      onPress={() => {
        if (!landed.current) onShoot();
        landed.current = false;
      }}
      onPressIn={() => {
        landed.current = true;
        press(1);
        onShoot();
      }}
      onPressOut={() => press(0)}
      pressDelay={0}
      haptic={false}
      disabled={!ready}
      accessibilityRole="button"
      accessibilityLabel={t('postCamera.take')}
      accessibilityState={{ disabled: !ready }}
      testID={testID}
      style={({ pressed }) => [styles.shutter, !ready && styles.waiting, reduce && pressed && heldDim]}
    >
      <Animated.View style={[styles.disc, { transform: [{ scale: squish.interpolate({ inputRange: [0, 1], outputRange: [1, SQUISH] }) }] }]} />
    </Pressable>
  );
}

/** The photos already on the phone, as a little fan of prints. */
export function LibraryButton({ onPress, testID }: { onPress: () => void; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const thumb = useMemo(() => postWaySvg({ way: 'photos', dark: true, size: 40 }), []);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={t('postCamera.library')} testID={testID} style={({ pressed }) => [styles.library, pressed && heldDim]}>
      <SvgXml xml={thumb} width={40} height={40} />
    </Pressable>
  );
}

/**
 * In the camera's place until it is opened for the first time: a tap anywhere opens it, and only then does the phone ask.
 * `low`: in half a screen its words stand alone, clear of the photos under them.
 */
export function CameraRest({ onOpen, low, testID }: { onOpen: () => void; low?: boolean; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const art = useMemo(() => postWaySvg({ way: 'camera', dark: true, size: 120 }), []);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={t('postCamera.rest')}
      testID={`${testID}-rest`}
      style={({ pressed }) => [StyleSheet.absoluteFill, styles.off, low && styles.lowRest, pressed && heldDim]}
    >
      {low ? null : <SvgXml xml={art} width={120} height={120} />}
      <Text style={[styles.offText, { color: ON_MEDIA.ink }]}>{t('postCamera.rest')}</Text>
    </Pressable>
  );
}

/** In the camera's place while it is off or will not start: where to turn it on, and the photos on the phone instead. */
export function CameraOff({ broken, mayAsk, onAsk, onLibrary, dark, testID }: { broken: boolean; mayAsk: boolean; onAsk: () => void; onLibrary: () => void; /** on a dark screen whatever the app's theme */ dark?: boolean; testID: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const night = dark || colors.scheme === 'dark';
  const art = useMemo(() => postWaySvg({ way: 'camera', dark: night, size: 120 }), [night]);
  return (
    <View style={styles.off}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <SvgXml xml={art} width={120} height={120} />
      </View>
      <Text style={[styles.offText, { color: dark ? ON_MEDIA.ink : colors.textPrimary }]}>{t(broken ? 'scanner.unavailable' : 'postCamera.off')}</Text>
      <View style={styles.offActions}>
        {broken ? null : mayAsk ? (
          // Where the phone will still ask, its own question comes again; where it will not, its settings open.
          <ClayButton label={t('common.continue')} tone="primary" size="large" onPress={onAsk} testID={`${testID}-again`} />
        ) : (
          <ClayButton label={t('notifications.device.openSettings')} tone="primary" size="large" onPress={() => void Linking.openSettings()} testID={`${testID}-settings`} />
        )}
        <ClayButton
          label={t('postCamera.library')}
          tone={broken ? 'primary' : 'neutral'}
          variant={broken || dark ? 'solid' : 'outline'}
          size="large"
          icon="image"
          onPress={onLibrary}
          testID={`${testID}-photos`}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shutter: { width: SHUTTER, height: SHUTTER, borderRadius: radii.pill, borderWidth: 4, borderColor: ON_MEDIA.ink, alignItems: 'center', justifyContent: 'center' },
  disc: { width: SHUTTER_DISC, height: SHUTTER_DISC, borderRadius: radii.pill, backgroundColor: ON_MEDIA.ink },
  waiting: { opacity: 0.5 },
  library: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: ON_MEDIA.ink,
    backgroundColor: ON_MEDIA.veil,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  off: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingHorizontal: layout.gutter + spacing.md },
  lowRest: { paddingHorizontal: spacing.sm, paddingBottom: ROUND + spacing.ml },
  offText: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', maxWidth: layout.column },
  offActions: { alignSelf: 'stretch', gap: spacing.sm, maxWidth: layout.column },
});
