import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LIGHT, type Palette } from '../theme/palette';
import { PaletteScope } from '../theme/ThemeProvider';
import { HOLLOW, PAPER_SOFT, PIECE, PIECE_LIP, type PieceTone } from './pieceTones';

export { HOLLOW, PAPER_SOFT, PIECE, type PieceTone } from './pieceTones';

/** A flat face on its deeper edge. `style` places it among its neighbours, `faceStyle` lays out what is on it. */
export function Piece({ tone = 'cream', radius = 14, lip = PIECE_LIP, style, faceStyle, children }: {
  tone?: PieceTone;
  radius?: number;
  lip?: number;
  style?: StyleProp<ViewStyle>;
  faceStyle?: StyleProp<ViewStyle>;
  children?: ReactNode;
}): React.JSX.Element {
  const { face, lip: edge } = PIECE[tone];
  return (
    <View style={[{ backgroundColor: edge, borderRadius: radius, paddingBottom: lip }, style]}>
      {/* It fills only a piece whose size is set: on a phone, one free to grow would take all the room the page has left. */}
      <View style={[style ? styles.face : null, { backgroundColor: face, borderRadius: radius }, faceStyle]}>{children}</View>
    </View>
  );
}

const ON_PAPER: Palette = {
  ...LIGHT,
  textPrimary: PIECE.cream.ink,
  textSecondary: PAPER_SOFT,
  primary: PIECE.cream.ink,
  background: PIECE.cream.face,
  surface: '#fffaf0',
  panel: '#fffaf0',
  controlTrack: HOLLOW,
};
const PAPER_PALETTES = { light: ON_PAPER, dark: ON_PAPER };

/** Writes its children as on the pieces' cream paper, by day and by night. */
export function OnPaper({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <PaletteScope palettes={PAPER_PALETTES} scheme="light" ground={PIECE.cream.face}>
      {children}
    </PaletteScope>
  );
}

const styles = StyleSheet.create({
  face: { flexGrow: 1 },
});
