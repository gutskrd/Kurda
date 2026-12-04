import { useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { oldStampLook, oldStampSvg, stampBox, type HueName } from '@kurda/shared';
import { useFontScale } from '../a11y/useFontScale';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useEnter } from '../theme/animate';
import { display } from '../theme/fonts';
import { ICON_PATHS, ICON_VIEWBOX, type IconName } from '../theme/icon-paths';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';

/**
 * An old postage stamp with an icon on its cover and its word printed under it: the shared old stamp (aged paper, faded
 * ink, a postmark across one corner) at a game stamp's size. It can land as if pressed onto the page, `after`
 * milliseconds in; under Reduce Motion it is simply there. Screen readers read its word and pass the picture by.
 */
export function IconStamp({
  icon,
  label,
  hue,
  width,
  tilt = 0,
  postmark,
  after = null,
}: {
  icon: IconName;
  label: string;
  hue: HueName;
  width: number;
  /** A slight turn in degrees, as a stamp stuck on by hand. */
  tilt?: number;
  /** Which upper corner the postmark falls on, so a row of stamps is not cancelled all alike. */
  postmark?: 'left' | 'right';
  /** When it lands, in milliseconds, or null to show it at once. */
  after?: number | null;
}): React.JSX.Element {
  const { scheme } = useTheme();
  const reduce = useReducedMotion();
  const look = oldStampLook(scheme);
  const textScale = useFontScale({ max: TEXT_MAX });
  const drawn = useMemo(
    () => oldStampSvg({ width, scheme, hue, glyph: ICON_PATHS[icon], glyphBox: ICON_VIEWBOX, textScale, seed: icon, postmark }),
    [width, scheme, hue, icon, textScale, postmark],
  );
  const box = stampBox(width, drawn.height, look.strength, look.reach);
  const land = useEnter(after !== null && !reduce, after ?? 0);
  const scale = land.interpolate({ inputRange: [0, 1], outputRange: [LIFT, 1] });
  return (
    <Animated.View style={{ width, height: drawn.height, opacity: land, transform: [{ rotate: `${tilt}deg` }, { scale }] }}>
      <View style={[styles.paper, { left: -box.inset, top: -box.inset }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SvgXml xml={drawn.svg} width={box.width} height={box.height} />
      </View>
      <View style={[styles.words, { marginTop: drawn.pad + drawn.art, paddingHorizontal: Math.round(drawn.pad / 2) }]}>
        <Text style={[styles.word, wordOn(width), { color: look.ink }]} numberOfLines={2} maxFontSizeMultiplier={TEXT_MAX}>
          {label}
        </Text>
      </View>
    </Animated.View>
  );
}

/** How far the word grows with the reader's text size, as on a game's stamp. */
const TEXT_MAX = 1.3;

/** How much larger a stamp starts before it lands. */
const LIFT = 1.18;

/** The word a little smaller on a narrow stamp, as a game's name is. */
const wordOn = (width: number) => display(Math.round(Math.min(typography.sizes.text, Math.max(15, width * 0.14))));

const styles = StyleSheet.create({
  paper: { position: 'absolute' },
  // The word is centred in what the cover leaves, so a short one does not sit against the picture.
  words: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 6 },
  word: { textAlign: 'center' },
});
