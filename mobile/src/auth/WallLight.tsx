import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { wallLightSvg, wallLightWall } from '@kurda/shared';
import { useTheme } from '../theme/ThemeProvider';

/**
 * The sign-in page's picture behind the whole page (shared art/wall-light.ts): the wall, and the afternoon light on it
 * kept above `wordsAt`, where the page's words begin in points from its top. Until that is known only the wall shows.
 */
export function WallLight({ wordsAt }: { wordsAt: number | null }): React.JSX.Element {
  const { scheme } = useTheme();
  const dark = scheme === 'dark';
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const xml = useMemo(() => {
    if (!size || wordsAt === null || size.width <= 0 || size.height <= 0) return null;
    // Rounded, so a layout that moves by a fraction does not redraw the picture.
    const lightIn = Math.round((wordsAt / size.height) * 100) / 100;
    return wallLightSvg({ width: size.width, height: size.height, dark, lightIn, idPrefix: 'signin' });
  }, [size, wordsAt, dark]);
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: wallLightWall(dark) }]}
      onLayout={(e) => setSize({ width: Math.round(e.nativeEvent.layout.width), height: Math.round(e.nativeEvent.layout.height) })}
      testID="wall-light"
    >
      {xml ? <SvgXml xml={xml} width="100%" height="100%" /> : null}
    </View>
  );
}
