import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { gameGroundTones, type CoverName, type GameGroundTones } from '@kurda/shared';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { usePageSize } from '../theme/pageWidth';
import { DARK, LIGHT, type Palette } from '../theme/palette';
import { PaletteScope, useTheme } from '../theme/ThemeProvider';

/**
 * The page a game is played on: its cover's own colour, softened, from the very top, with the cover's paler disc behind
 * what the game is about, so playing goes on in the world the game's first page opened. What lies on it is written in an
 * ink that reads there, and a card on it is solid; what the player holds at the foot (GamePage) is in the app's own
 * colours.
 */
export function GameGround({ children, ...of }: ({ game: CoverName; colour?: undefined } | { game?: undefined; colour: `#${string}` }) & { children: ReactNode }): React.JSX.Element {
  const { scheme } = useTheme();
  // A round without a cover of its own names its page's colour itself.
  const from = of.game ?? of.colour;
  const tones = useMemo(() => gameGroundTones(from, scheme), [from, scheme]);
  const awake = useScreenAwake();
  const { width, height } = usePageSize();
  const palettes = useMemo(() => {
    const palette = onGround(tones);
    return { light: palette, dark: palette };
  }, [tones]);
  const disc = Math.min(width * 1.12, height * 0.72);
  return (
    <View style={[styles.fill, { backgroundColor: tones.base }]}>
      {awake ? <StatusBar style={tones.dark ? 'light' : 'dark'} animated /> : null}
      <View
        pointerEvents="none"
        style={[styles.disc, { width: disc, height: disc, borderRadius: disc / 2, left: (width - disc) / 2, top: height * 0.36 - disc / 2, backgroundColor: tones.disc }]}
      />
      <PaletteScope palettes={palettes} scheme={scheme} ground={tones.base}>
        {children}
      </PaletteScope>
    </View>
  );
}

/** The app's palette as it is written on a game's colour. */
function onGround({ ink, inkSoft, alarm, dark }: GameGroundTones): Palette {
  return {
    ...(dark ? DARK : LIGHT),
    textPrimary: ink,
    textSecondary: inkSoft,
    primary: ink,
    danger: alarm,
    controlTrack: dark ? 'rgba(243,248,250,0.16)' : 'rgba(27,40,49,0.14)',
  };
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  disc: { position: 'absolute' },
});
