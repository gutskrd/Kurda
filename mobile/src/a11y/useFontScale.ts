import { useWindowDimensions } from 'react-native';
import { clampFontScale, type FontScaleOptions } from './dynamicType';

/**
 * The live, clamped OS font scale; `useWindowDimensions` re-renders when the system text size changes.
 *
 *   const scale = useFontScale({ max: 1.3 });
 *   <Text style={{ fontSize: scaledFontSize(16, scale) }} allowFontScaling={false}>…</Text>
 */
export function useFontScale(opts?: FontScaleOptions): number {
  const { fontScale } = useWindowDimensions();
  return clampFontScale(fontScale, opts);
}

/** Past this the phone's letters are large: a row of words side by side gives each a line of its own. */
const LARGE_TEXT = 1.3;

/** Whether the phone is set to large letters, for a row that lays itself out another way then. */
export function useLargeText(): boolean {
  return useFontScale() > LARGE_TEXT;
}
