import { useId, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { SvgXml, Text as SvgText } from 'react-native-svg';
import { ROAD_SEAL_FIELD, roadInitial, roadSealInk, roadSealSvg } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';

/** The seal's own square, in the drawing's units, that the letter is set in. */
const BOX = 120;

/**
 * The learner's wax seal (shared `roadSealSvg`) with the first letter of the name they gave their road raised in its
 * field, lit from above like the beads around it, as the website draws it (web road/RoadSeal.tsx). With no name the
 * field is left smooth, for the invitation to build a road.
 */
export function RoadSeal({ name, size = 56 }: { name: string; size?: number }): React.JSX.Element {
  const { scheme } = useTheme();
  const { locale } = useI18n();
  const dark = scheme === 'dark';
  const id = `rs${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const wax = useMemo(() => roadSealSvg({ size, dark, idPrefix: id }), [size, dark, id]);
  const ink = roadSealInk(dark);
  const letter = roadInitial(name, locale);
  const fontSize = ROAD_SEAL_FIELD.r * BOX * 1.3;
  const x = ROAD_SEAL_FIELD.cx * BOX;
  // Native text has no central baseline, so the letter's baseline is set a little over a third of its size below the middle.
  const y = ROAD_SEAL_FIELD.cy * BOX + fontSize * 0.36;
  const text = (dx: number, dy: number, fill: string): React.JSX.Element => (
    <SvgText x={x + dx} y={y + dy} fill={fill} fontSize={fontSize} fontWeight="800" fontFamily={typography.fontFamily} textAnchor="middle">
      {letter}
    </SvgText>
  );
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <SvgXml xml={wax} width={size} height={size} />
      {letter !== '' && (
        <Svg viewBox={`0 0 ${BOX} ${BOX}`} width={size} height={size} style={StyleSheet.absoluteFill}>
          {text(1.4, 1.8, ink.shade)}
          {text(-0.9, -1.1, ink.light)}
          {text(0, 0, ink.face)}
        </Svg>
      )}
    </View>
  );
}
