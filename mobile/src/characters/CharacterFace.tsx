import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { characterSvg, type SpeakerId } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useTheme } from '../theme/ThemeProvider';
import { radii } from '../theme/tokens';

/** A character's still head in a round disc, beside what they say. `id` keeps two on one page apart. */
export function CharacterFace({ who, size, id }: { who: SpeakerId; size: number; id: string }): React.JSX.Element {
  const { colors } = useTheme();
  const xml = useMemo(() => characterSvg(who, { crop: 'head', width: size, idPrefix: `${id}-${who}`, title: '' }), [who, size, id]);
  return (
    <View style={[styles.face, { width: size, height: size, backgroundColor: colors.surface }]} testID={`face-${who}`} {...decorative()}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}

const styles = StyleSheet.create({ face: { borderRadius: radii.pill, overflow: 'hidden' } });
