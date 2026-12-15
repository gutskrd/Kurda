import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { todaySceneSvg, treeSkyAt } from '@kurda/shared';
import { useDirection } from '../reports/direction';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';

/** The band's shape, a wide window onto the square drawing, and how far down the drawing it opens, as on the website. */
const BAND = 5 / 9;
const DROP = 0.16;
/**
 * Over the streak at a lesson's end the band tops a card and is cut from the drawing's foot up, so the house and the
 * three on the path stand clear of the medal, which covers only the near field. A tall screen shows the sun or moon
 * whole; a short one gives up that sky whole rather than a sliver of it. As on the website (learn/end.css).
 */
const FOOT_TALL = { band: 10 / 16, cut: 0.2 };
const FOOT_SHORT = { band: 1 / 2, cut: 0.18 };
const FOOT_SHORT_SCREEN = 760;

let scenes = 0;
/** An id prefix of this painting's own, so its gradients are never another drawing's. */
function useSceneId(): string {
  const id = useRef<string | null>(null);
  if (id.current === null) {
    scenes += 1;
    id.current = `tdb${scenes.toString(36)}`;
  }
  return id.current;
}

/**
 * The painting of the reader's hour (shared `todaySceneSvg`) as a band across the top of Home's day sheet, and with
 * `foot` over the streak kept at a lesson's end: the road's valley under the hour's sky, from the sun or moon down to
 * the house and the three on the path, in the screen's own light and at night always the dark one. The sun or moon
 * keeps to the line's start, clear of the sheet's close button. Still, so it never asks to be watched. Decorative.
 */
export function TodayScene({ hour, foot = false }: { hour: number; foot?: boolean }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const dir = useDirection();
  const id = useSceneId();
  const [width, setWidth] = useState(0);
  const { height: screen } = useWindowDimensions();
  const footing = screen > FOOT_SHORT_SCREEN ? FOOT_TALL : FOOT_SHORT;
  const footHeight = Math.round(width * footing.band);
  const sky = treeSkyAt(hour);
  const dark = scheme === 'dark' || sky === 'night';
  // A band not laid out yet has no width: it is painted once it has one.
  const land = useMemo(() => (width > 0 ? todaySceneSvg({ sky, dark, layer: 'land', life: false, size: width, idPrefix: `${id}l` }) : null), [sky, dark, width, id]);
  const light = useMemo(() => (width > 0 ? todaySceneSvg({ sky, dark, layer: 'light', life: false, size: width, idPrefix: `${id}s` }) : null), [sky, dark, width, id]);
  return (
    <View
      style={[styles.band, foot ? [styles.foot, { height: footHeight }] : styles.window, { backgroundColor: colors.surface }]}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      testID="today-scene"
    >
      {land && light ? (
        // Drawn with the sun on the right: turned for a left-to-right screen, left as drawn for a right-to-left one.
        <View style={[styles.layers, { top: foot ? footHeight - (1 - footing.cut) * width : -DROP * width, width, height: width }, dir.rtl ? null : styles.turned]}>
          <SvgXml xml={land} width={width} height={width} style={StyleSheet.absoluteFill} />
          <SvgXml xml={light} width={width} height={width} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { width: '100%', overflow: 'hidden', borderRadius: radii.lg },
  window: { aspectRatio: 1 / BAND },
  // The top of the streak's card: its corners above, square where the card goes on below.
  foot: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  layers: { position: 'absolute', left: 0 },
  turned: { transform: [{ scaleX: -1 }] },
});
