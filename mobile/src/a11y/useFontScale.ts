import { useWindowDimensions } from 'react-native';
import { LARGE_TEXT, clampFontScale, type FontScaleOptions } from './dynamicType';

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

/** Whether the phone is set to large letters, for a row that lays itself out another way then. */
export function useLargeText(): boolean {
  return useFontScale() > LARGE_TEXT;
}
