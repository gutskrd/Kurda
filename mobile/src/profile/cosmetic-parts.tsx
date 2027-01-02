import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { plusSealSvg, royalLoopPicture } from '@kurda/shared';
import { assetUrl } from '../api/env';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { RoyalLoop } from './RoyalLoop';
import { Picture } from '../theme/Picture';
import { radii } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import type { ProfileBackground, ProfileIcon } from './types';

/**
 * The equipped cosmetics, drawn as the browser draws them. Presentation only: ownership and whether a premium item may
 * be worn today are settled server-side. One file per app, written against the same shapes as the browser's, so the
 * popup and the full profile cannot drift.
 */

/**
 * An equipped background. `image` and `gif` go through `Image` (a GIF animates on its own on iOS, and on Android
 * through Expo's decoder). `video` is not drawn: it would need `expo-video`, a native module, and the server sends no
 * poster frame, so the screen's own gradient shows through instead of a black rectangle. The URL goes through
 * `assetUrl`, since shipped backgrounds arrive as site paths and admin-added ones as whole CDN addresses.
 */
export function CosmeticBackground({
  background,
  style,
}: {
  background: ProfileBackground;
  style?: object;
}): React.JSX.Element | null {
  const uri = assetUrl(background.url);
  const reduce = useReducedMotion();
  // The royal velvet also lives: its round lies over the still, both filling the place the still alone would.
  const living = useMemo(() => (background.type === 'image' && !reduce ? royalLoopPicture(uri) : null), [background.type, uri, reduce]);
  if (background.type === 'video' || !uri) return null;
  if (!living) return <Picture uri={uri} style={style} accessibilityElementsHidden />;
  return (
    <View style={style} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Picture uri={uri} style={StyleSheet.absoluteFill} />
      <RoyalLoop key={uri} picture={living} testID="royal-loop" />
    </View>
  );
}

/** The icon's size, and how far it reaches past the top and the right of the picture, as shares of the picture's size. */
const ICON = { size: 0.4, top: 0.07, right: 0.12 } as const;

/**
 * The equipped icon on the shoulder of the avatar, at its upper right as the shop and the website show it: a layer over
 * the avatar, never baked into the photo.
 * `room` is how much wider the box it lies in is than the picture on each side, where a frame stands round it.
 */
export function IconOverlay({ icon, size, room = 0 }: { icon: ProfileIcon; size: number; room?: number }): React.JSX.Element | null {
  const { t } = useI18n();
  const d = Math.round(size * ICON.size);
  // A site path for shipped icons, a CDN address for uploaded ones (as the background above).
  const uri = assetUrl(icon.url);
  if (!uri) return null;
  return (
    <Picture
      uri={uri}
      shown={d}
      accessibilityRole="image"
      accessibilityLabel={t('profile.premiumIcon')}
      style={{ position: 'absolute', right: Math.round(room - size * ICON.right), top: Math.round(room - size * ICON.top), width: d, height: d }}
      fit="contain"
    />
  );
}

/**
 * A Hevalo+ member's mark, right after the name as a verified mark sits: the gold seal with the crown (shared
 * `plusSealSvg`, as on the website), which a screen reader calls "Hevalo+ member".
 */
export function PremiumSeal({ size = SEAL }: { size?: number }): React.JSX.Element {
  const { t } = useI18n();
  const label = t('profile.premiumMember');
  const xml = useMemo(() => plusSealSvg({ size, title: label }), [size, label]);
  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel={label}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}

type Flags = typeof import('@kurda/shared/src/flags');

/**
 * Every country's flag art, evaluated the first time a screen draws a flag rather than when the app starts. It is in
 * the bundle either way, so it still shows offline; null once it has failed to load.
 */
let flags: Flags | null | undefined;
let loading: Promise<Flags | null> | undefined;
function loadFlags(): Promise<Flags | null> {
  loading ??= import('@kurda/shared/src/flags').then(
    (m) => (flags = m),
    () => (flags = null),
  );
  return loading;
}

/**
 * A country's small flag before its name, drawn by Hevalo (shared/src/flags.ts), so no outside service learns who
 * looked. It holds its place while the art loads, so the name beside it never shifts, and is left out for a code with
 * no flag. Decorative: the name beside it says it.
 */
export function Flag({ code }: { code: string }): React.JSX.Element | null {
  const { colors } = useTheme();
  const [art, setArt] = useState(flags);
  useEffect(() => {
    if (art !== undefined) return;
    let live = true;
    void loadFlags().then((m) => live && setArt(m));
    return () => {
      live = false;
    };
  }, [art]);
  const xml = useMemo(() => (art === undefined ? undefined : (art?.flagSvg(code) ?? null)), [art, code]);
  if (xml === null) return null;
  return (
    <View style={[styles.flag, { borderColor: colors.separator }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {xml ? <SvgXml xml={xml} width={FLAG_W} height={FLAG_H} preserveAspectRatio="xMidYMid slice" /> : null}
    </View>
  );
}

/** The member's seal: a little taller than a capital of the name beside it, as a verified mark is. */
const SEAL = 24;

/** A flag's size: 3:2, as tall as a capital letter. */
const FLAG_W = 21;
const FLAG_H = 14;

const styles = StyleSheet.create({
  // A hairline so a white band keeps its edge on a white page, as on the website.
  flag: { width: FLAG_W, height: FLAG_H, borderRadius: radii.none, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
