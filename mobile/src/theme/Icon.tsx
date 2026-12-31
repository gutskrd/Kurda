import { useEffect, useMemo } from 'react';
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path, SvgXml } from 'react-native-svg';
import { HEVALO_GLYPHS, coinSvg, facesForward, gemSvg, waterDropSvg, type HevaloGlyph } from '@kurda/shared';
import { useFontScale } from '../a11y/useFontScale';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useDirection } from '../reports/direction';
import { timing } from './animate';
import { PULSE_MS } from './motion';
import { useTheme } from './ThemeProvider';
import { ICON_PATHS, ICON_VIEWBOX, type IconName as FamilyIconName } from './icon-paths';
import { useAnimated } from './useAnimated';

/**
 * A glyph from the icon family, or one Hevalo draws in its weight where the family has none (shared `HEVALO_GLYPHS`),
 * or one of the pictures drawn in their own colours: the garden's gem and its water.
 */
export type IconName = FamilyIconName | HevaloGlyph | ColourPicture;

type ColourPicture = 'gem' | 'water';

/** The pictures drawn in their own colours, whatever tint is asked for; the currencies are the same as the website's. */
const PICTURES: Record<'coin' | ColourPicture, (opts: { size: number }) => string> = { coin: coinSvg, gem: gemSvg, water: waterDropSvg };

const pathsOf = (name: FamilyIconName | HevaloGlyph): readonly string[] => (name in HEVALO_GLYPHS ? HEVALO_GLYPHS[name as HevaloGlyph] : ICON_PATHS[name as FamilyIconName]);

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  tone?: 'primary' | 'secondary' | 'onPrimary';
  /** A hairline round a filled glyph, where its colour alone is faint on the page (a saved bookmark by day). */
  edge?: string;
  /** `bold` beside bold words, as on a button: the line thickened by half, the family's bold stroke. */
  weight?: 'regular' | 'bold';
  /** Beside words that grow with the phone's text size: it grows with them, up to `GROWS_TO`. */
  grows?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** How far an icon beside words follows them: past this it would push the words out of their row. */
const GROWS_TO = 1.6;

/**
 * The app's icons, from the same family at the same weight as the website's, drawn flat in one tint. The path data
 * is generated, not written: see `icon-paths.ts` and the script named in its header.
 */
export function Icon({ grows, ...props }: IconProps): React.JSX.Element {
  if (grows) return <GrowingIcon {...props} />;
  return facesForward(props.name) ? <ForwardGlyph {...props} /> : <Glyph {...props} />;
}

function GrowingIcon({ size = 24, ...rest }: Omit<IconProps, 'grows'>): React.JSX.Element {
  const scale = useFontScale({ min: 1, max: GROWS_TO });
  return <Icon {...rest} size={Math.round(size * scale)} />;
}

/** A glyph that flies the way the reader reads: mirrored in a right-to-left language. */
function ForwardGlyph({ style, ...rest }: IconProps): React.JSX.Element {
  const { flip } = useDirection();
  return <Glyph {...rest} style={flip ? [style, flip] : style} />;
}

function Glyph({
  name,
  size = 24,
  color,
  tone,
  edge,
  weight = 'regular',
  style,
}: IconProps): React.JSX.Element {
  const { colors } = useTheme();
  // The currencies and the water are pictures in their own colours, not tinted glyphs.
  if (name === 'coin' || name === 'gem' || name === 'water') return <PictureIcon name={name} size={size} style={style} />;
  const bold = weight === 'bold';
  const fill =
    color ??
    (tone === 'onPrimary'
      ? colors.textOnPrimary
      : tone === 'secondary'
        ? colors.textSecondary
        : tone === 'primary'
          ? colors.primary
          : colors.textPrimary);

  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox={`0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}`}>
        {pathsOf(name as FamilyIconName | HevaloGlyph).map((d) => (
          <Path key={d} d={d} fill={fill} stroke={edge ?? (bold ? fill : undefined)} strokeWidth={edge ? 10 : bold ? 8 : undefined} strokeLinejoin={bold ? 'round' : undefined} />
        ))}
      </Svg>
    </View>
  );
}

/** A picture in its own colours (shared `coinSvg`, `gemSvg`, `waterDropSvg`), the same as the website's. */
function PictureIcon({ name, size, style }: { name: keyof typeof PICTURES; size: number; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const xml = useMemo(() => PICTURES[name]({ size }), [name, size]);
  return (
    <View style={[{ width: size, height: size }, style]}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}

/** An {@link Icon} that gently breathes, a slow opacity pulse that never fully fades, for hero glyphs on onboarding and sign-in. Static under Reduce Motion. */
export function BreathingIcon({
  breaths = 3,
  ...props
}: {
  name: IconName;
  size?: number;
  color?: string;
  tone?: 'primary' | 'secondary' | 'onPrimary';
  style?: StyleProp<ViewStyle>;
  /** How many breaths before it stills: three by default, one for a glyph beside text to be read. */
  breaths?: number;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const opacity = useAnimated(1);

  // Only while its screen is in front.
  const alive = useMotionAlive();
  useEffect(() => {
    if (!alive) return;
    // A few breaths and then still, since a hero pulsing forever pulls the eye from the form below.
    const loop = Animated.loop(
      Animated.sequence([
        timing(opacity, 0.4, PULSE_MS.breath, { easing: Easing.inOut(Easing.sin) }),
        timing(opacity, 1, PULSE_MS.breath, { easing: Easing.inOut(Easing.sin) }),
      ]),
      { iterations: breaths },
    );
    loop.start();
    return () => {
      loop.stop();
      opacity.setValue(1);
    };
  }, [alive, opacity, breaths]);

  return (
    <Animated.View style={{ opacity: reduce ? 1 : opacity }}>
      <Icon {...props} />
    </Animated.View>
  );
}
