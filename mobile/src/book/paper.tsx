import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { DARK, LIGHT, type Palette } from '../theme/palette';
import { PaletteScope, useTheme } from '../theme/ThemeProvider';
import type { SheetLook } from '../theme/turningTypes';
import { useWritingFaces } from '../writing/faces';

/** The book's paper: a warm white by day and a dim lamplit brown by night, and the app's palette as it is written on it. */
export const BOOK_PAPER: Readonly<Record<'light' | 'dark', Palette>> = {
  light: {
    ...LIGHT,
    background: '#FAF7F0',
    surface: '#F0EADD',
    surfaceRaised: '#FFFFFF',
    textPrimary: '#2B2419',
    textSecondary: '#665A45',
    controlTrack: 'rgba(66,52,28,0.10)',
  },
  dark: {
    ...DARK,
    background: '#1B1813',
    surface: '#27221A',
    surfaceRaised: '#322C22',
    textPrimary: '#F0E8D8',
    textSecondary: '#BDB19B',
    controlTrack: 'rgba(240,232,216,0.14)',
  },
};

/** How a leaf looks as it turns. */
export const BOOK_LEAF: Readonly<Record<'light' | 'dark', SheetLook>> = {
  light: { back: '#FCF9F1', sheen: '#FFFFFF', shade: 0.3 },
  dark: { back: '#2C2720', sheen: '#3B352B', shade: 0.42 },
};

/** A screen of the book: everything on it lies on its paper. */
export function BookPaper({ children }: { children: ReactNode }): React.JSX.Element {
  const { scheme } = useTheme();
  const awake = useScreenAwake();
  useWritingFaces();
  const paper = BOOK_PAPER[scheme].background;
  const palettes = useMemo(() => ({ light: BOOK_PAPER[scheme], dark: BOOK_PAPER[scheme] }), [scheme]);
  return (
    <View style={[styles.fill, { backgroundColor: paper }]}>
      {awake ? <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} animated /> : null}
      <PaletteScope palettes={palettes} scheme={scheme} ground={paper}>
        {children}
      </PaletteScope>
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
