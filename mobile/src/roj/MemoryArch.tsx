import { memo, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { RojMemory } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { RojStill } from './RojPicture';

/**
 * A memory's window: an arch, as in the stone houses, with its first picture behind it. Every memory on a profile, and
 * the empty one that makes a new one, stands in the same arch.
 */

/** An arch's height for its width, its frame, and how far down the picture its opening looks. */
const TALL = 1.28;
const EDGE = 3;
const LOOK = 0.16;

/** The arch's outline inside a box `w` by `h`, `inset` from its edges: round over the top, small corners at the foot. */
export function archPath(w: number, h: number, inset: number): string {
  const [l, r, b] = [inset, w - inset, h - inset];
  const top = (r - l) / 2;
  const foot = Math.max(0, 10 - inset);
  return `M${l} ${inset + top}A${top} ${top} 0 0 1 ${r} ${inset + top}V${b - foot}Q${r} ${b} ${r - foot} ${b}H${l + foot}Q${l} ${b} ${l} ${b - foot}Z`;
}

export const archHeight = (width: number): number => Math.round(width * TALL);

export const MemoryArch = memo(function MemoryArch({ cover, width, chosen = false }: { cover: RojMemory['cover'] | 'new'; width: number; chosen?: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const id = useId();
  const height = archHeight(width);
  const inner = EDGE + 2;
  const w = width - inner * 2;
  return (
    <View style={{ width, height }} {...decorative()} testID={`arch-${id}`}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Path d={archPath(width, height, EDGE / 2)} fill="none" stroke={chosen ? colors.accent : colors.sun} strokeWidth={EDGE} />
      </Svg>
      <View
        style={[
          styles.opening,
          { left: inner, top: inner, width: w, height: height - inner * 2, borderTopLeftRadius: w / 2, borderTopRightRadius: w / 2, backgroundColor: colors.controlTrack },
        ]}
      >
        {cover === 'new' ? (
          <Icon name="plus" size={Math.round(width * 0.36)} color={colors.textPrimary} />
        ) : cover ? (
          <View style={{ position: 'absolute', left: 0, top: -Math.round(w * LOOK) }}>
            <RojStill item={cover} width={w} />
          </View>
        ) : (
          <Icon name="image" size={Math.round(width * 0.36)} color={colors.textSecondary} />
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  opening: { position: 'absolute', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderBottomLeftRadius: 6, borderBottomRightRadius: 6 },
});
