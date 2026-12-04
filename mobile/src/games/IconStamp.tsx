import { useMemo } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { HUES, stampBox, stampLook, stampShapeFor, stampSize, stampSvg, type HueName } from '@kurda/shared';
import { useFontScale } from '../a11y/useFontScale';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useEnter } from '../theme/animate';
import { display } from '../theme/fonts';
import { Icon, type IconName } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';

/**
 * A postage stamp like a game's (GameStamp), with a painted icon in place of a cover: the same paper, glow and size,
 * the cover a flat plane in one of Hevalo's drawing hues with the icon cut out of it in that hue's palest step, and
 * the word printed under it. It can land as if pressed onto the page, `after` milliseconds in; under Reduce Motion it
 * is simply there. Screen readers read its word and pass the picture by.
 */
export function IconStamp({
  icon,
  label,
  hue,
  width,
  tilt = 0,
  after = null,
}: {
  icon: IconName;
  label: string;
  hue: HueName;
  width: number;
  /** A slight turn in degrees, as a stamp stuck on by hand. */
  tilt?: number;
  /** When it lands, in milliseconds, or null to show it at once. */
  after?: number | null;
}): React.JSX.Element {
  const { scheme } = useTheme();
  const reduce = useReducedMotion();
  const look = stampLook(scheme, hue);
  // A cover is a drawing, so it keeps its colour in both themes, as the game covers do.
  const paint = HUES.light[hue];
  const textScale = useFontScale({ max: TEXT_MAX });
  const { height, pad, art } = stampSize(width, false, textScale);
  const box = stampBox(width, height, look.strength, look.reach);
  const paper = useMemo(
    () => stampSvg({ width, height, paper: look.paper, glow: look.glow, strength: look.strength, reach: look.reach, ...stampShapeFor(width) }),
    [width, height, look.paper, look.glow, look.strength, look.reach],
  );
  const land = useEnter(after !== null && !reduce, after ?? 0);
  const scale = land.interpolate({ inputRange: [0, 1], outputRange: [LIFT, 1] });
  return (
    <Animated.View style={{ width, height, opacity: land, transform: [{ rotate: `${tilt}deg` }, { scale }] }}>
      <View style={[styles.paper, { left: -box.inset, top: -box.inset }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SvgXml xml={paper} width={box.width} height={box.height} />
      </View>
      <View style={[styles.face, { paddingTop: pad, paddingHorizontal: pad }]}>
        <View
          style={[styles.cover, { width: art, height: art, borderRadius: Math.round(art * COVER_ROUND), backgroundColor: paint.base }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {/* The one highlight a painted form gets: a broad pale plane across the top corner. */}
          <View style={[styles.light, { width: art * 1.2, height: art * 1.2, borderRadius: art * 0.6, left: -art * 0.42, top: -art * 0.62, backgroundColor: paint.tint }]} />
          <Icon name={icon} size={Math.round(art * 0.54)} color={paint.tint} />
        </View>
        <View style={[styles.words, { marginHorizontal: -Math.round(pad / 2) }]}>
          <Text style={[styles.word, wordOn(width), { color: look.ink }]} numberOfLines={2} maxFontSizeMultiplier={TEXT_MAX}>
            {label}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
}

/** How far the word grows with the reader's text size, as on a game's stamp. */
const TEXT_MAX = 1.3;

/** The cover's corners, as round as a game cover's (GameArt). */
const COVER_ROUND = 0.22;

/** How much larger a stamp starts before it lands. */
const LIFT = 1.18;

/** The word a little smaller on a narrow stamp, as a game's name is. */
const wordOn = (width: number) => display(Math.round(Math.min(typography.sizes.text, Math.max(15, width * 0.14))));

const styles = StyleSheet.create({
  paper: { position: 'absolute' },
  face: { flex: 1, alignItems: 'center' },
  cover: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  light: { position: 'absolute', opacity: 0.16 },
  words: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', paddingBottom: 6 },
  word: { textAlign: 'center' },
});
