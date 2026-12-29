import { StyleSheet, View, type ViewStyle } from 'react-native';
import { GlassView } from 'expo-glass-effect';
import { ANDROID_LENS, AndroidGlass } from '../../modules/hevalo-glass';
import { BENDING_GLASS, SYSTEM_GLASS } from './LiquidGlass';
import type { ColorScheme } from './appearance';

/**
 * The round piece of glass the round menu lies on (theme/Wheel.tsx): the post goes on showing through it, blurred. The
 * phone's own glass turns light or dark with what lies beneath it, so a coat of one colour lies over it, thin enough to
 * see through and thick enough that the words on it can be read over any photo (WheelPlate.test.ts). A phone that
 * cannot blur has the coat alone, thicker.
 */
export const PLATE: Readonly<Record<ColorScheme, Plate>> = {
  light: { coat: '250,251,252', hides: 0.56, shade: 0.22, rim: 'rgba(255,255,255,0.95)', far: 'rgba(255,255,255,0.55)' },
  dark: { coat: '34,41,45', hides: 0.62, shade: 0.38, rim: 'rgba(255,255,255,0.36)', far: 'rgba(255,255,255,0.14)' },
};
interface Plate {
  coat: string;
  /** How much of the glass under it the coat hides. */
  hides: number;
  /** How far the page round the plate steps back. */
  shade: number;
  /** The light on its edge, from above and all round. */
  rim: string;
  far: string;
}
/** The coat where there is no glass under it. */
export const ALONE = 0.93;
/** What the page steps back into. */
export const SHADE = '#0A1216';

export function WheelPlate({ radius, scheme, leaving }: { radius: number; scheme: ColorScheme; leaving: boolean }): React.JSX.Element {
  const { coat, hides, rim, far } = PLATE[scheme];
  const round: ViewStyle = { borderRadius: radius };
  const edge: ViewStyle = { borderWidth: 1, borderTopColor: rim, borderLeftColor: far, borderRightColor: far, borderBottomColor: far };
  // It bends, tints and lights its edge by itself.
  if (ANDROID_LENS && AndroidGlass) return <AndroidGlass radius={radius} dark={scheme === 'dark'} veil={hides} pointerEvents="none" style={[StyleSheet.absoluteFill, round]} />;
  return (
    <>
      {SYSTEM_GLASS ? (
        <GlassView glassEffectStyle={leaving ? LET_GO : 'regular'} colorScheme={scheme} pointerEvents="none" style={[StyleSheet.absoluteFill, round]} />
      ) : null}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, round, { backgroundColor: `rgba(${coat},${BENDING_GLASS ? hides : ALONE})` }, BENDING_GLASS && !SYSTEM_GLASS ? BLUR : null, SYSTEM_GLASS ? null : edge]}
      />
    </>
  );
}

/** The system's glass cannot be faded: it is let go of, as the system lets go of its own. */
const LET_GO = { style: 'none', animate: true, animationDuration: 0.16 } as const;
/** What a browser does in the glass's place. */
const BLUR = { backdropFilter: 'blur(16px) saturate(1.7)' } as ViewStyle;
